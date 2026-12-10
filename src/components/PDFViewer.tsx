import { lazy, Suspense } from "react";
import { OriginalDocumentViewer } from "@/components/OriginalDocumentViewer";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const PdfReadingViewer = lazy(() => import("./PdfReadingViewer"));

export interface PDFViewerProps {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string;
  pdfHeaders?: Record<string, string>;
  fileName: string;
  fileSize?: number;
  documentSource?: "institutional" | "personal";
  fileId?: string;
  courseCode?: string;
  onDelete?: () => void;
  canDelete?: boolean;
  isDeleting?: boolean;
}

export function PDFViewer(props: PDFViewerProps) {
  if (!props.isOpen) return null;
  const extension = /\.(docx?|pptx?|jpe?g|png|webp)$/i.exec(props.pdfUrl.split(/[?#]/, 1)[0])?.[1]?.toLowerCase();
  if (extension) return <OriginalDocumentViewer {...props} extension={extension} />;

  return (
    <Suspense fallback={(
      <Sheet open onOpenChange={(open) => { if (!open) props.onClose(); }}>
        <SheetContent side="bottom">
          <SheetTitle>Opening PDF</SheetTitle>
          <p role="status" className="text-sm text-muted-foreground">Loading the PDF reader…</p>
        </SheetContent>
      </Sheet>
    )}>
      <PdfReadingViewer {...props} />
    </Suspense>
  );
}
