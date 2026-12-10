import { toast } from "sonner";

const attribution = "Gotten from PDFNest";
const destination = "https://pdfnest.vercel.app";
const footerHeight = 22;

export async function addDownloadAttribution(blob: Blob): Promise<Blob> {
  const header = await blob.slice(0, 1024).text();
  if (!header.includes("%PDF-")) return blob;

  const { degrees, PDFArray, PDFDocument, PDFName, PDFSignature, PDFString, rgb, StandardFonts } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false });
  if (pdf.catalog.has(PDFName.of("Perms")) ||
    (pdf.catalog.has(PDFName.of("AcroForm")) && pdf.getForm().getFields().some((field) => field instanceof PDFSignature))) {
    throw new Error("Attribution could invalidate a PDF signature.");
  }

  const pages = pdf.getPages();
  if (!pages.length) return blob;
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const page of new Set([pages[0], pages[pages.length - 1]])) {
    const crop = page.getCropBox();
    const media = page.getMediaBox();
    const rotation = (page.getRotation().angle % 360 + 360) % 360;
    const right = crop.x + crop.width;
    const top = crop.y + crop.height;
    const canvasWidth = rotation % 180 === 0 ? crop.width : crop.height;

    // Coordinates relative to the displayed bottom-left corner.
    const point = (x: number, y: number): [number, number] => {
      switch (rotation) {
        case 90: return [right - y, crop.y + x];
        case 180: return [right - x, top - y];
        case 270: return [crop.x + y, top - x];
        default: return [crop.x + x, crop.y + y];
      }
    };
    const rectangle = (x1: number, y1: number, x2: number, y2: number) => {
      const [a, b] = point(x1, y1);
      const [c, d] = point(x2, y2);
      return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
    };

    // Extend the edge on the downloaded copy to avoid covering page content.
    const [leftEdge, bottomEdge, rightEdge, topEdge] = rectangle(0, -footerHeight, canvasWidth, 0);
    const left = Math.min(media.x, leftEdge);
    const bottom = Math.min(media.y, bottomEdge);
    page.setMediaBox(left, bottom, Math.max(media.x + media.width, rightEdge) - left, Math.max(media.y + media.height, topEdge) - bottom);
    const cropX = Math.min(crop.x, leftEdge);
    const cropY = Math.min(crop.y, bottomEdge);
    page.setCropBox(cropX, cropY, Math.max(right, rightEdge) - cropX, Math.max(top, topEdge) - cropY);
    page.drawRectangle({ x: leftEdge, y: bottomEdge, width: rightEdge - leftEdge, height: topEdge - bottomEdge, color: rgb(1, 1, 1) });

    const size = Math.min(9, (canvasWidth * 0.85) / font.widthOfTextAtSize(attribution, 1));
    const textWidth = font.widthOfTextAtSize(attribution, size);
    const textX = (canvasWidth - textWidth) / 2;
    const [x, y] = point(textX, -14);
    page.drawText(attribution, { x, y, size, font, rotate: degrees(rotation), color: rgb(0.13, 0.28, 0.47) });
    const link = pdf.context.register(pdf.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: rectangle(textX - 2, -17, textX + textWidth + 2, -5),
      Border: [0, 0, 0],
      A: { S: "URI", URI: PDFString.of(destination) },
    }));
    let annotations = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    if (!annotations) {
      annotations = pdf.context.obj([]);
      page.node.set(PDFName.of("Annots"), annotations);
    }
    annotations.push(link);
  }
  return new Blob([new Uint8Array(await pdf.save({ updateFieldAppearances: false }))], { type: "application/pdf" });
}

export async function prepareInstitutionalDownload(blob: Blob) {
  try {
    return await addDownloadAttribution(blob);
  } catch {
    toast.warning("Attribution could not be added safely. Downloading the original PDF.");
    return blob;
  }
}
