import { PDFViewer } from "@/components/PDFViewer";

interface PDFPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string;
  fileName: string;
}

export function PDFPreviewModal(props: PDFPreviewModalProps) {
  return <PDFViewer {...props} />;
}
