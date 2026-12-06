import { OPS, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

export const READING_PAGE_COLORS = {
  background: "#F3F1E8",
  foreground: "#252820",
};

const checkedPages = new WeakMap<PDFPageProxy, Promise<boolean>>();
const textOperations = new Set<number>([
  OPS.beginText, OPS.endText, OPS.setCharSpacing, OPS.setWordSpacing,
  OPS.setHScale, OPS.setLeading, OPS.setTextRise, OPS.moveText, OPS.setLeadingMoveText,
  OPS.setTextMatrix, OPS.nextLine, OPS.showText, OPS.showSpacedText,
  OPS.nextLineShowText, OPS.nextLineSetSpacingShowText, OPS.dependency,
  OPS.beginMarkedContent, OPS.beginMarkedContentProps, OPS.endMarkedContent,
  OPS.markPoint, OPS.markPointProps, OPS.setLineWidth, OPS.setDash,
]);
const paintText = new Set<number>([
  OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText,
]);

const matches = (actual: ArrayLike<number> | undefined, expected: number[]) =>
  actual?.length === expected.length && expected.every((value, i) => Math.abs(actual[i] - value) < 0.001);

async function inspectPage(page: PDFPageProxy) {
  // PDF.js pageColors maps the whole canvas. Opt in only when its pixels can
  // safely be treated as black text on white, with no artwork to recolor.
  const [{ fnArray, argsArray }, annotations] = await Promise.all([
    page.getOperatorList(),
    page.getAnnotations({ intent: "display" }),
  ]);
  if (annotations.some((annotation) => annotation.subtype !== "Link" || annotation.hasAppearance)) return false;

  const [left, bottom, right, top] = page.view;
  const stack: { white: boolean; transformed: boolean }[] = [];
  let white = false;
  let transformed = false;
  let hasText = false;
  let backgroundPainted = false;

  for (let index = 0; index < fnArray.length; index++) {
    const op = fnArray[index];
    const args = argsArray[index];
    if (paintText.has(op)) {
      if (white) return false;
      hasText = true;
    }
    if (textOperations.has(op)) continue;

    switch (op) {
      case OPS.save:
        stack.push({ white, transformed });
        break;
      case OPS.restore: {
        const previous = stack.pop();
        if (!previous) return false;
        ({ white, transformed } = previous);
        break;
      }
      case OPS.setFillRGBColor:
        white = matches(args, [255, 255, 255]);
        if (!white && !matches(args, [0, 0, 0])) return false;
        break;
      case OPS.setTextRenderingMode:
        if (args?.[0] !== 0) return false;
        break;
      case OPS.setFont: {
        const fontName = args?.[0];
        if (typeof fontName !== "string" || !page.commonObjs.has(fontName)) return false;
        const font = page.commonObjs.get(fontName);
        if (font?.isType3Font !== false) return false;
        break;
      }
      case OPS.transform:
        if (!matches(args, [1, 0, 0, 1, 0, 0])) transformed = true;
        break;
      case OPS.constructPath: {
        const [ops, points] = args ?? [];
        const fullPage = matches(ops, [OPS.rectangle]) && matches(points, [left, bottom, right - left, top - bottom]);
        const fullPagePolygon = matches(ops, [OPS.moveTo, OPS.lineTo, OPS.lineTo, OPS.lineTo, OPS.closePath]) &&
          matches(points, [left, bottom, left, top, right, top, right, bottom]);
        if (backgroundPainted || hasText || !white || transformed || !(fullPage || fullPagePolygon) || fnArray[index + 1] !== OPS.fill) return false;
        backgroundPainted = true;
        index++;
        break;
      }
      default:
        return false;
    }
  }
  return hasText;
}

export function supportsReadingColors(page: PDFPageProxy) {
  let result = checkedPages.get(page);
  if (!result) {
    result = inspectPage(page).catch(() => false);
    checkedPages.set(page, result);
  }
  return result;
}

export function safeReadingLink(url: string | undefined) {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return ["https:", "http:", "mailto:", "tel:"].includes(parsed.protocol) ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

export function hasIvoryBackground(context: CanvasRenderingContext2D) {
  const { width, height } = context.canvas;
  const corners = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]];
  return corners.some(([x, y]) => {
    const [red, green, blue] = context.getImageData(x, y, 1, 1).data;
    return red === 243 && green === 241 && blue === 232;
  });
}
