import { prepareInstitutionalDownload } from "@/lib/institutionalPdfDownload";
import { logActivity } from "@/lib/activityLogger";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { ArrowLeft, Download, Eye, FileText, Loader2, Pencil, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NotificationBell } from "@/components/NotificationBell";
import { SmartBottomNav } from "@/components/SmartBottomNav";
import { PDFViewer } from "@/components/PDFViewer";
import { useAdminStatus } from "@/hooks/useAdminStatus";
import { useDepartmentBySlug } from "@/hooks/useDepartmentBySlug";
import { supabase } from "@/integrations/supabase/client";
import { getThumbnailObjectUrl, uploadStandaloneThumbnail } from "@/lib/pdfThumbnails";
import { getAuthenticatedStorageSource, revokeStorageObjectUrl } from "@/lib/privateStoragePreview";


type SectionSlug = "books" | "journals";
type StandaloneCategory = "book" | "journal";

type StandaloneDocument = {
  id: string;
  department_id: string;
  category: StandaloneCategory;
  title: string;
  file_path: string;
  file_size: number;
  thumbnail_path: string | null;
  thumbnail_url?: string | null;
  created_at: string;
};

type UploadItem = {
  id: string;
  file: File;
  title: string;
  progress: number;
  status: "pending" | "uploading" | "thumbnail" | "success" | "error";
  error?: string;
};

const SECTION_COPY: Record<SectionSlug, { label: string; category: StandaloneCategory }> = {
  books: { label: "Books", category: "book" },
  journals: { label: "Journals", category: "journal" },
};

const formatSize = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function StandaloneDocuments() {
  const navigate = useNavigate();
  const { deptSlug, section } = useParams<{ deptSlug: string; section: SectionSlug }>();
  const activeSection = section && SECTION_COPY[section] ? SECTION_COPY[section] : null;
  const { data: currentDept, isLoading: deptLoading } = useDepartmentBySlug(deptSlug);
  const { isAdmin } = useAdminStatus();
  const [documents, setDocuments] = useState<StandaloneDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadQueue, setUploadQueue] = useState<UploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [viewer, setViewer] = useState<{ url: string; headers: Record<string, string>; title: string; size: number; id: string; filePath: string; thumbnailPath: string | null } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StandaloneDocument | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [renameTarget, setRenameTarget] = useState<StandaloneDocument | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);

  const pageTitle = activeSection?.label || "Documents";

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter((d) => d.title.toLowerCase().includes(q));
  }, [documents, searchQuery]);

  const loadDocuments = useCallback(async () => {
    if (!currentDept?.id || !activeSection) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("standalone_documents" as any)
      .select("id, department_id, category, title, file_path, file_size, thumbnail_path, created_at")
      .eq("department_id", currentDept.id)
      .eq("category", activeSection.category)
      .order("created_at", { ascending: false });

    if (error) {
      toast.error("Failed to load documents");
      setDocuments([]);
    } else {
      const rows = (data || []) as unknown as StandaloneDocument[];
      const rowsWithThumbnails = await Promise.all(
        rows.map(async (document) => ({
          ...document,
          thumbnail_url: await getThumbnailObjectUrl(document.thumbnail_path),
        })),
      );
      setDocuments(rowsWithThumbnails);
    }
    setLoading(false);
  }, [activeSection, currentDept?.id]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    const thumbnailUrls = documents.map((document) => document.thumbnail_url);
    return () => thumbnailUrls.forEach(revokeStorageObjectUrl);
  }, [documents]);

  const addFiles = (files: File[]) => {
    const pdfs = files.filter((file) => {
      const ok = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!ok) toast.error(`${file.name} is not a PDF`);
      return ok;
    });

    setUploadQueue((current) => [
      ...current,
      ...pdfs.map((file) => ({
        id: crypto.randomUUID(),
        file,
        title: file.name.replace(/\.pdf$/i, ""),
        progress: 0,
        status: "pending" as const,
      })),
    ]);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (!isAdmin || isUploading) return;
    addFiles(Array.from(event.dataTransfer.files || []));
  };

  const updateQueueItem = (id: string, patch: Partial<UploadItem>) => {
    setUploadQueue((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const uploadOne = async (item: UploadItem) => {
    if (!currentDept || !activeSection) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      updateQueueItem(item.id, { status: "uploading", progress: 8 });
      timer = setInterval(() => {
        setUploadQueue((current) =>
          current.map((queued) =>
            queued.id === item.id && queued.progress < 82
              ? { ...queued, progress: queued.progress + Math.random() * 8 + 3 }
              : queued,
          ),
        );
      }, 350);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const storagePath = `standalone/${currentDept.id}/${activeSection.category}/${crypto.randomUUID()}.pdf`;
      const { error: uploadError } = await supabase.storage
        .from("school_pdfs")
        .upload(storagePath, item.file, { contentType: "application/pdf" });
      if (uploadError) throw uploadError;

      if (timer) clearInterval(timer);
      updateQueueItem(item.id, { progress: 88, status: "thumbnail" });

      const { data: inserted, error: insertError } = await supabase
        .from("standalone_documents" as any)
        .insert({
          department_id: currentDept.id,
          category: activeSection.category,
          title: item.title.trim() || item.file.name.replace(/\.pdf$/i, ""),
          file_path: storagePath,
          file_size: item.file.size,
          uploaded_by: user.id,
        })
        .select("id")
        .single();
      if (insertError) throw insertError;

      const documentId = (inserted as any).id as string;
      void logActivity("document_published", {
        title: item.title.trim() || item.file.name.replace(/\.pdf$/i, ""),
        fileId: documentId,
        destination: currentDept.name,
      });
      const thumbnailPath = await uploadStandaloneThumbnail(item.file, documentId);
      if (thumbnailPath) {
        await supabase
          .from("standalone_documents" as any)
          .update({ thumbnail_path: thumbnailPath })
          .eq("id", documentId);
      }

      updateQueueItem(item.id, { progress: 100, status: "success" });
    } catch (error) {
      if (timer) clearInterval(timer);
      updateQueueItem(item.id, {
        status: "error",
        error: error instanceof Error ? error.message : "Upload failed",
      });
    }
  };

  const uploadAll = async () => {
    const pending = uploadQueue.filter((item) => item.status === "pending" || item.status === "error");
    if (pending.length === 0) return;
    setIsUploading(true);
    let cursor = 0;
    const concurrency = Math.min(3, pending.length);
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (cursor < pending.length) {
          const next = pending[cursor++];
          await uploadOne(next);
        }
      }),
    );
    setIsUploading(false);
    toast.success("Upload batch finished");
    setUploadQueue((current) => current.filter((item) => item.status !== "success"));
    await loadDocuments();
  };

  const openDocument = async (document: StandaloneDocument) => {
    try {
      const source = await getAuthenticatedStorageSource("school_pdfs", document.file_path);
      setViewer({
        ...source,
        title: document.title,
        size: document.file_size,
        id: document.id,
        filePath: document.file_path,
        thumbnailPath: document.thumbnail_path,
      });
    } catch {
      toast.error("Could not open document");
    }
  };

  const downloadDocument = async (document: StandaloneDocument) => {
    setDownloadingId(document.id);
    try {
      const { data, error } = await supabase.storage.from("school_pdfs").download(document.file_path);
      if (error || !data) throw error || new Error("Could not prepare download");
      if (!data.size) throw new Error("Empty download");
      const url = URL.createObjectURL(await prepareInstitutionalDownload(data));
      const fileName = document.title.toLowerCase().endsWith(".pdf") ? document.title : `${document.title}.pdf`;
      const a = window.document.createElement("a");
      a.href = url;
      a.download = fileName;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Download started");
      void logActivity("download_pdf", { fileId: document.id, title: document.title });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloadingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const doc = pendingDelete;
    setDeletingId(doc.id);
    try {
      await supabase.storage.from("school_pdfs").remove([doc.file_path]).catch(() => null);
      if (doc.thumbnail_path) {
        await supabase.storage.from("pdf-thumbnails").remove([doc.thumbnail_path]).catch(() => null);
      }

      const { error } = await supabase.from("standalone_documents" as any).delete().eq("id", doc.id);
      if (error) throw error;
      setDocuments((current) => current.filter((d) => d.id !== doc.id));
      if (viewer?.id === doc.id) setViewer(null);
      toast.success("Document deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
      setPendingDelete(null);
    }
  };

  const openRename = (doc: StandaloneDocument) => {
    setRenameTarget(doc);
    setRenameValue(doc.title);
  };

  const submitRename = async () => {
    if (!renameTarget) return;
    const next = renameValue.trim();
    if (!next) {
      toast.error("Title cannot be empty");
      return;
    }
    if (next === renameTarget.title) {
      setRenameTarget(null);
      return;
    }
    setRenaming(true);
    try {
      const { error } = await supabase
        .from("standalone_documents" as any)
        .update({ title: next })
        .eq("id", renameTarget.id);
      if (error) throw error;
      setDocuments((current) => current.map((d) => (d.id === renameTarget.id ? { ...d, title: next } : d)));
      if (viewer?.id === renameTarget.id) setViewer({ ...viewer, title: next });
      toast.success("Renamed");
      setRenameTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rename failed");
    } finally {
      setRenaming(false);
    }
  };




  if (!activeSection) {
    navigate(deptSlug ? `/afit-pdfs/dept/${deptSlug}` : "/afit-pdfs", { replace: true });
    return null;
  }

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-8">
      <header className="border-b border-border/30 bg-background/80 backdrop-blur-md sticky top-0 z-10">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(`/afit-pdfs/dept/${deptSlug}`)} className="rounded-full h-9 w-9">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="text-lg font-semibold truncate max-w-[220px] md:max-w-none">{pageTitle}</h1>
              <p className="text-xs text-muted-foreground truncate max-w-[220px] md:max-w-none">
                {currentDept?.name || "Loading…"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        {isAdmin && !deptLoading && currentDept && (
          <section className="mb-6 rounded-2xl border border-border/50 bg-card p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Admin upload to {pageTitle}</h2>
                <p className="text-xs text-muted-foreground">Books and journals are stored separately for this stand-alone department.</p>
              </div>
              <Button onClick={uploadAll} disabled={isUploading || uploadQueue.length === 0} size="sm">
                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                Upload batch
              </Button>
            </div>

            <div
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${isDragging ? "border-primary bg-primary/10" : "border-border bg-muted/20"}`}
              onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
              onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
              onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
              onDrop={handleDrop}
            >
              <Input
                id="standalone-documents-upload"
                type="file"
                accept="application/pdf"
                multiple
                className="hidden"
                disabled={isUploading}
                onChange={(event) => addFiles(Array.from(event.target.files || []))}
              />
              <label htmlFor="standalone-documents-upload" className="cursor-pointer text-sm font-medium">
                Drag & drop PDFs here or click to browse files
              </label>
            </div>

            {uploadQueue.length > 0 && (
              <div className="mt-4 space-y-2">
                {uploadQueue.map((item) => (
                  <div key={item.id} className="rounded-lg border border-border/50 bg-background p-3">
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{item.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{Math.round(item.progress)}% · {item.status}</span>
                    </div>
                    <Progress value={item.progress} className="h-1.5" />
                    {item.error && <p className="mt-1 text-xs text-destructive">{item.error}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="mb-5 relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${pageTitle.toLowerCase()} by title…`}
            className="pl-9 pr-9"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="aspect-[3/4] animate-pulse rounded-2xl bg-muted/30" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <FileText className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <h2 className="font-semibold">No {pageTitle.toLowerCase()} yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">Admin-uploaded PDFs will appear here as thumbnail cards.</p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <Search className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <h2 className="font-semibold">No matches</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              No {pageTitle.toLowerCase()} match “{searchQuery}”. Try another keyword.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {filteredDocuments.map((document, index) => {
              const thumbnailUrl = document.thumbnail_url;
              return (
                <motion.article
                  key={document.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className="group overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
                >
                  <button onClick={() => openDocument(document)} className="block w-full text-left">
                    <div className="aspect-[4/5] bg-muted/30">
                      {thumbnailUrl ? (
                        <img src={thumbnailUrl} alt={`${document.title} preview`} loading="lazy" className="h-full w-full object-cover object-top" />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <FileText className="h-14 w-14 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <h2 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug">{document.title}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {format(new Date(document.created_at), "MMM d, yyyy")} · {formatSize(document.file_size)}
                      </p>
                    </div>
                  </button>
                  <div className="border-t border-border/40 p-3 flex items-center gap-2">
                    <Button className="flex-1" size="sm" variant="default" onClick={() => openDocument(document)}>
                      <Eye className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">View</span>
                    </Button>
                    <Button
                      className="flex-1"
                      size="sm"
                      variant="secondary"
                      onClick={() => downloadDocument(document)}
                      disabled={downloadingId === document.id}
                    >
                      {downloadingId === document.id ? (
                        <Loader2 className="h-4 w-4 animate-spin sm:mr-2" />
                      ) : (
                        <Download className="h-4 w-4 sm:mr-2" />
                      )}
                      <span className="hidden sm:inline">Download</span>
                    </Button>
                    {isAdmin && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 w-9 p-0 shrink-0"
                          onClick={() => openRename(document)}
                          aria-label="Rename document"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 w-9 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive shrink-0"
                          onClick={() => setPendingDelete(document)}
                          disabled={deletingId === document.id}
                          aria-label="Delete document"
                        >
                          {deletingId === document.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </Button>
                      </>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      <PDFViewer documentSource="institutional"
        isOpen={!!viewer}
        onClose={() => setViewer(null)}
        pdfUrl={viewer?.url || ""}
        pdfHeaders={viewer?.headers}
        fileName={viewer?.title || ""}
        fileSize={viewer?.size}
        fileId={viewer?.id}
        canDelete={isAdmin && !!viewer}
        isDeleting={!!viewer && deletingId === viewer.id}
        onDelete={() => {
          if (!viewer) return;
          const doc = documents.find((d) => d.id === viewer.id);
          if (doc) setPendingDelete(doc);
        }}
      />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this document?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this document? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!deletingId}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void confirmDelete(); }}
              disabled={!!deletingId}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingId ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!renameTarget} onOpenChange={(open) => !open && !renaming && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename {activeSection?.category === "journal" ? "journal" : "book"}</DialogTitle>
            <DialogDescription>
              Update the displayed title. The file and URL stay the same.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !renaming) {
                e.preventDefault();
                void submitRename();
              }
            }}
            placeholder="Document title"
            autoFocus
            disabled={renaming}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)} disabled={renaming}>
              Cancel
            </Button>
            <Button onClick={() => void submitRename()} disabled={renaming || !renameValue.trim()}>
              {renaming && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SmartBottomNav />
    </div>
  );
}
