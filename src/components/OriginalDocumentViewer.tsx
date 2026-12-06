import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DocumentReadingAttribution } from "@/components/DocumentReadingAttribution";
import { revokeStorageObjectUrl } from "@/lib/privateStoragePreview";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string;
  pdfHeaders?: Record<string, string>;
  fileName: string;
  extension: string;
  documentSource?: "institutional" | "personal";
}

export function OriginalDocumentViewer({ isOpen, onClose, pdfUrl, pdfHeaders, fileName, extension, documentSource }: Props) {
  const isImage = ["jpeg", "jpg", "png", "webp"].includes(extension);
  const [preview, setPreview] = useState<{ source: string; url: string } | null>(null);
  const [error, setError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const imageUrl = preview?.source === pdfUrl ? preview.url : undefined;

  useEffect(() => {
    if (!isOpen || !isImage || !pdfUrl) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setError(false);
    void (async () => {
      try {
        const response = await fetch(pdfUrl, { headers: pdfHeaders, signal: controller.signal });
        if (!response.ok) throw new Error("Preview unavailable");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setPreview({ source: pdfUrl, url: objectUrl });
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    })();
    return () => {
      controller.abort();
      revokeStorageObjectUrl(objectUrl);
      setPreview(null);
    };
  }, [isOpen, isImage, pdfUrl, pdfHeaders]);

  async function downloadOriginal() {
    setDownloading(true);
    setError(false);
    try {
      const response = await fetch(pdfUrl, { headers: pdfHeaders });
      if (!response.ok) throw new Error("Download unavailable");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName.toLowerCase().endsWith(`.${extension}`) ? fileName : `${fileName}.${extension}`;
      link.click();
      window.setTimeout(() => revokeStorageObjectUrl(url), 1000);
    } catch {
      setError(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="break-words">{fileName}</DialogTitle>
          <DialogDescription>{isImage ? "Original image colors are preserved." : "In-app reading colors are unavailable for this format. Download the original to open it."}</DialogDescription>
        </DialogHeader>
        {isImage && (imageUrl ? <img src={imageUrl} alt={fileName} className="max-h-[65dvh] w-full object-contain" onError={() => setError(true)} />
          : !error && <p role="status" className="text-sm text-muted-foreground">Loading image…</p>)}
        {error && <p role="alert" className="text-sm text-destructive">Could not open the original file.</p>}
        <DialogFooter className="gap-2 sm:justify-between sm:items-center">
          {documentSource === "institutional" && <DocumentReadingAttribution />}
          <Button onClick={() => void downloadOriginal()} disabled={downloading || !pdfUrl}>
            {downloading ? "Downloading…" : "Download original"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
