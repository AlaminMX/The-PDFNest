import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { logActivity } from "@/lib/sessionLogger";
import { uploadManager, UploadItem } from "@/lib/uploadManager";
import { cachePDF, getCachedPDF, getAllCachedIds, removeCachedPDF, isOffline, saveFileListForOffline, getOfflineFileList, type OfflineFileMetadata } from "@/lib/offlineStorage";


export interface PDFFile {
  id: string;
  name: string;
  file_name: string;
  file_size: number;
  storage_path: string;
  category_id: string | null;
  created_at: string;
  is_favorite: boolean;
  thumbnail_url: string | null;
  url?: string;
  isOfflineAvailable?: boolean;
}

export interface UploadProgress {
  fileName: string;
  progress: number;
  status: "uploading" | "complete" | "error" | "cancelled";
}

const PAGE_SIZE = 30;

export function usePDFFiles(userId: string | undefined) {
  const [files, setFiles] = useState<PDFFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [isUsingOfflineFiles, setIsUsingOfflineFiles] = useState(false);
  const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
  const pageRef = useRef(0);
  const activeLoad = useRef<AbortController | null>(null);

  // Subscribe to upload manager
  useEffect(() => {
    if (userId) {
      uploadManager.setUserId(userId);
      uploadManager.setOnComplete(() => {
        // Reset and reload after upload completes
        resetAndLoad();
      });
    }
    const unsub = uploadManager.subscribe(setUploadItems);
    return unsub;
  }, [userId]);

  const loadFiles = useCallback(async (page: number, append = false) => {
    if (!userId) return;
    activeLoad.current?.abort();
    const controller = new AbortController();
    activeLoad.current = controller;
    const isCurrent = () => activeLoad.current === controller;
    const cachedIds = await getAllCachedIds();
    if (!isCurrent() || controller.signal.aborted) return;
    const savedMetadata = getOfflineFileList(userId);
    const offlineFiles = savedMetadata.filter((file) => cachedIds.has(file.id));
    const showOfflineFiles = () => {
      setIsUsingOfflineFiles(true);
      setFiles(offlineFiles.map((file) => ({ ...file, thumbnail_url: null, isOfflineAvailable: true })));
      setHasMore(false);
    };

    if (isOffline()) {
      showOfflineFiles();
      setLoading(false);
      return;
    }

    if (!append && offlineFiles.length) {
      setFiles((current) => current.length ? current : offlineFiles.map((file) => ({
        ...file, thumbnail_url: null, isOfflineAvailable: true,
      })));
      setHasMore(false);
      setLoading(false);
    }

    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    try {
      const from = page * PAGE_SIZE;
      const { data, error } = await supabase
        .from("pdf_files")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1)
        .abortSignal(controller.signal);

      if (!isCurrent()) return;
      if (error) throw error;

      const records = data ?? [];
      setIsUsingOfflineFiles(false);

      const metadata = records.map((file) => ({
        ...file, thumbnail_url: null, isOfflineAvailable: cachedIds.has(file.id),
      }));
      setFiles((previous) => {
        const byId = new Map((append ? previous : []).map((file) => [file.id, file]));
        for (const file of metadata) byId.set(file.id, file);
        return [...byId.values()];
      });
      const persisted = new Map((append ? savedMetadata : offlineFiles).map((file) => [file.id, file]));
      for (const file of records) persisted.set(file.id, file);
      saveFileListForOffline(userId, [...persisted.values()]);

      const paths = records.flatMap((file) => file.thumbnail_url ? [file.thumbnail_url] : []);
      const linkTimeout = new Promise<null>((resolve) => {
        if (controller.signal.aborted) resolve(null);
        else controller.signal.addEventListener("abort", () => resolve(null), { once: true });
      });
      const attachLinks = async (bucket: "pdfs" | "pdf-thumbnails", keys: string[]) => {
        if (!keys.length) return;
        const result = await Promise.race([
          supabase.storage.from(bucket).createSignedUrls(keys, 3600),
          linkTimeout,
        ]);
        if (!isCurrent() || !result?.data) return;
        const byPath = new Map(result.data.map((entry) => [entry.path, entry.signedUrl]));
        const batch = new Map(records.map((file) => [file.id, file]));
        setFiles((previous) => previous.map((file) => {
          const record = batch.get(file.id);
          if (!record) return file;
          return bucket === "pdfs" ? { ...file, url: byPath.get(record.storage_path) ?? file.url }
            : { ...file, thumbnail_url: byPath.get(record.thumbnail_url) ?? file.thumbnail_url };
        }));
      };
      await Promise.all([
        attachLinks("pdfs", records.map((file) => file.storage_path)),
        attachLinks("pdf-thumbnails", paths),
      ]);
      if (isCurrent()) setHasMore(records.length === PAGE_SIZE);
    } catch (error) {
      if (!isCurrent()) return;
      if (!append && (offlineFiles.length || isOffline())) showOfflineFiles();
      else {
        if (append) pageRef.current = Math.max(0, page - 1);
        toast.error("Could not load files. Check your connection and try again.");
      }
      console.error("Error loading files:", error);
    } finally {
      window.clearTimeout(timeout);
      if (isCurrent()) setLoading(false);
    }
  }, [userId]);

  const resetAndLoad = useCallback(async () => {
    pageRef.current = 0;
    setHasMore(true);
    await loadFiles(0, false);
  }, [loadFiles]);

  // Initial load
  useEffect(() => {
    if (!userId) return;
    void resetAndLoad();
    const reconnect = () => { void resetAndLoad(); };
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      activeLoad.current?.abort();
      activeLoad.current = null;
    };
  }, [userId, resetAndLoad]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading) return;
    pageRef.current += 1;
    setLoading(true);
    await loadFiles(pageRef.current, true);
  }, [hasMore, loading, loadFiles]);

  const uploadFile = async (file: File, categoryId: string | null) => {
    uploadManager.addFiles([file], categoryId);
  };

  const uploadFiles = async (fileList: File[], categoryId: string | null) => {
    uploadManager.addFiles(fileList, categoryId);
  };

  // Cache a PDF for offline access
  const cacheForOffline = useCallback(async (fileId: string, url: string, fileName: string): Promise<boolean> => {
    try {
      // Check if already cached
      const existing = await getCachedPDF(fileId);
      if (existing) {
        // Already cached - make sure UI reflects it
        setFiles((prev) =>
          prev.map((f) =>
            f.id === fileId ? { ...f, isOfflineAvailable: true } : f
          )
        );
        return true;
      }

      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      await cachePDF(fileId, blob, fileName);

      const verifyCached = await getCachedPDF(fileId);
      if (!verifyCached) {
        throw new Error("Verification failed: file not found in offline cache");
      }

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId ? { ...f, isOfflineAvailable: true } : f
        )
      );

      return true;
    } catch (err) {
      console.warn("Failed to cache PDF for offline:", err);
      toast.error("Failed to save PDF offline");
      return false;
    }
  }, []);

  const deleteFile = async (fileId: string, storagePath: string) => {
    if (!userId) return;

    try {
      const { data: fileData } = await supabase
        .from("pdf_files")
        .select("thumbnail_url, file_size")
        .eq("id", fileId)
        .single();

      const { error: storageError } = await supabase.storage
        .from("pdfs")
        .remove([storagePath]);

      if (storageError) throw storageError;

      if (fileData?.thumbnail_url) {
        await supabase.storage
          .from("pdf-thumbnails")
          .remove([fileData.thumbnail_url]);
      }

      const { error: dbError } = await supabase
        .from("pdf_files")
        .delete()
        .eq("id", fileId);

      if (dbError) throw dbError;

      await logActivity("delete_pdf", { fileName: storagePath });

      if (fileData?.file_size) {
        await supabase.rpc("update_user_storage", {
          p_user_id: userId,
          p_size_delta: -fileData.file_size,
        });
      }

      // Remove from offline cache
      await removeCachedPDF(fileId);

      // Remove from local state immediately
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      toast.success("File deleted");
    } catch (error: any) {
      toast.error("Failed to delete file");
      console.error("Error deleting file:", error);
    }
  };

  const updateFileCategory = async (fileId: string, categoryId: string | null) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from("pdf_files")
        .update({ category_id: categoryId === "uncategorized" ? null : categoryId })
        .eq("id", fileId);

      if (error) throw error;

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? { ...f, category_id: categoryId === "uncategorized" ? null : categoryId }
            : f
        )
      );
    } catch (error: any) {
      toast.error("Failed to update file category");
    }
  };

  const renameFile = async (fileId: string, newName: string) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from("pdf_files")
        .update({ name: newName })
        .eq("id", fileId);

      if (error) throw error;

      await logActivity("rename_pdf", { fileId, newName });

      setFiles((prev) =>
        prev.map((f) => (f.id === fileId ? { ...f, name: newName } : f))
      );
      toast.success("File renamed successfully");
    } catch (error: any) {
      toast.error("Failed to rename file");
    }
  };

  const toggleFavorite = async (fileId: string, currentState: boolean) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from("pdf_files")
        .update({ is_favorite: !currentState })
        .eq("id", fileId);

      if (error) throw error;

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId ? { ...f, is_favorite: !currentState } : f
        )
      );
      toast.success(currentState ? "Removed from favorites" : "Added to favorites");
    } catch (error: any) {
      toast.error("Failed to update favorite");
    }
  };

  // Convert legacy uploadProgress format for backward compat
  const uploadProgress = new Map<string, UploadProgress>();
  for (const item of uploadItems) {
    uploadProgress.set(item.id, {
      fileName: item.fileName,
      progress: item.progress,
      status:
        item.status === "success"
          ? "complete"
          : item.status === "failed"
          ? "error"
          : "uploading",
    });
  }

  const cancelUpload = (id: string) => {
    uploadManager.remove(id);
    toast.info("Upload removed from queue");
  };

  const retryUpload = (id: string) => {
    uploadManager.retry(id);
  };

  return {
    isUsingOfflineFiles,
    files,
    loading,
    hasMore,
    loadMore,
    uploadFile,
    uploadFiles,
    deleteFile,
    updateFileCategory,
    renameFile,
    toggleFavorite,
    uploadProgress,
    cancelUpload,
    retryUpload,
    refreshFiles: resetAndLoad,
    cacheForOffline,
  };
}
