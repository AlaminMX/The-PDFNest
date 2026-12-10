import { logActivity } from "@/lib/activityLogger";
import { useState, useEffect, useRef, useCallback, type TouchEvent } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { 
  X, 
  Download, 
  ChevronLeft, 
  ChevronRight, 
  ZoomIn, 
  ZoomOut,
  ExternalLink,
  Loader2,
  RotateCw,
  Maximize,
  Minimize,
  PanelTop,
  Trash2
} from "lucide-react";
import { toast } from "sonner";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { getCachedPDF } from "@/lib/offlineStorage";
import { hasIvoryBackground, READING_PAGE_COLORS, safeReadingLink, supportsReadingColors } from "@/lib/pdfReadingTheme";
import { prepareInstitutionalDownload } from "@/lib/institutionalPdfDownload";
import { OriginalDocumentViewer } from "@/components/OriginalDocumentViewer";
import "./pdfReadingLayers.css";

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PDFViewerProps {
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

type ReadingLink = {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  url?: string;
  destination?: string | unknown[];
  label: string;
};

export function PDFViewer(props: PDFViewerProps) {
  const extension = /\.(docx?|pptx?|jpe?g|png|webp)$/i.exec(props.pdfUrl.split(/[?#]/, 1)[0])?.[1]?.toLowerCase();
  if (extension) return <OriginalDocumentViewer {...props} extension={extension} />;
  return <PdfReadingViewer {...props} />;
}

function PdfReadingViewer({ isOpen, onClose, pdfUrl, pdfHeaders, fileName, fileSize, fileId, courseCode, onDelete, canDelete, isDeleting, documentSource = "personal" }: PDFViewerProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialRenderDone, setInitialRenderDone] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [readingColors, setReadingColors] = useState(true);
  const [pageAppearance, setPageAppearance] = useState<{ page: number; mode: "ivory" | "original" } | null>(null);
  const [pageLinks, setPageLinks] = useState<ReadingLink[]>([]);
  const [viewportWidth, setViewportWidth] = useState(0);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<{ x: number; y: number; id: number; time: number } | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<pdfjs.RenderTask | null>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const textTaskRef = useRef<pdfjs.TextLayer | null>(null);
  const renderGeneration = useRef(0);

  const loggedOpen = useRef<string | null>(null);
  const cancelCurrentRender = useCallback(() => {
    renderGeneration.current++;
    renderTaskRef.current?.cancel();
    textTaskRef.current?.cancel();
    renderTaskRef.current = null;
    textTaskRef.current = null;
  }, []);

  // Load PDF document - check offline cache first, then network with range requests
  useEffect(() => {
    if (!isOpen) {
      loggedOpen.current = null;
      setPdfDoc(null);
      return;
    }
    if (!pdfUrl && !fileId) return;

    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjs.getDocument> | undefined;
    
    const loadPDF = async () => {
      setLoading(true);
      setError(null);
      setLoadingProgress(0);
      setCurrentPage(1);
      setReadingColors(true);
      setPageAppearance(null);
      setPageLinks([]);
      setPdfDoc(null);
      setInitialRenderDone(false);

      try {
        // Try offline cache first
        let source: any;
        if (fileId) {
          const cachedBlob = await getCachedPDF(fileId);
          if (cachedBlob) {
            const arrayBuffer = await cachedBlob.arrayBuffer();
            source = { data: new Uint8Array(arrayBuffer) };
          }
        }

        if (!source) {
          if (!pdfUrl) {
            setError("This PDF is not available offline. Save it for offline access while connected.");
            setLoading(false);
            return;
          }
          source = {
            url: pdfUrl,
            httpHeaders: pdfHeaders,
            rangeChunkSize: 32768,
            disableAutoFetch: true,
            disableStream: false,
          };
        }

        if (cancelled) return;
        loadingTask = pdfjs.getDocument({ ...source, isEvalSupported: false });

        loadingTask.onProgress = (progress) => {
          if (!cancelled && progress.total > 0) {
            const percent = Math.round((progress.loaded / progress.total) * 100);
            setLoadingProgress(percent);
          }
        };

        const pdf = await loadingTask.promise;
        
        if (cancelled) return;

        setPdfDoc(pdf);
        const openedDocument = fileId || pdfUrl;
        if (loggedOpen.current !== openedDocument) {
          loggedOpen.current = openedDocument;
          void logActivity("view_pdf", { title: fileName, fileId, courseCode });
        }
        setTotalPages(pdf.numPages);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.error("Error loading PDF:", err);
        setError("Failed to load PDF. The file may be corrupted or unavailable.");
        setLoading(false);
      }
    };

    loadPDF();

    return () => {
      cancelled = true;
      cancelCurrentRender();
      void loadingTask?.destroy().catch(console.error);
    };
  }, [isOpen, pdfUrl, pdfHeaders, fileId, fileName, courseCode, retryKey, cancelCurrentRender]);

  useEffect(() => {
    const container = containerRef.current;
    if (!isOpen || !container) return;
    const update = () => setViewportWidth(container.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [isOpen, pdfDoc, loading]);

  const renderPage = useCallback(async (pageNum: number) => {
    const canvas = canvasRef.current;
    const textContainer = textLayerRef.current;
    if (!pdfDoc || !canvas || !textContainer || viewportWidth <= 32) return;

    cancelCurrentRender();
    const generation = renderGeneration.current;
    const current = () => renderGeneration.current === generation;
    textContainer.replaceChildren();
    setPageLinks([]);
    setPageAppearance(null);
    setRendering(true);

    try {
      const page = await pdfDoc.getPage(pageNum);
      const ctx = canvas.getContext("2d");
      const useIvory = readingColors && !!ctx && "filter" in ctx && await supportsReadingColors(page);
      if (!current() || !ctx) return;

      const viewport = page.getViewport({ scale: 1 });
      const scaledViewport = page.getViewport({ scale: (viewportWidth - 32) / viewport.width * scale });
      const outputScale = initialRenderDone ? (window.devicePixelRatio || 1) : 1;
      canvas.width = Math.floor(scaledViewport.width * outputScale);
      canvas.height = Math.floor(scaledViewport.height * outputScale);
      canvas.style.width = `${scaledViewport.width}px`;
      canvas.style.height = `${scaledViewport.height}px`;

      const params = {
        canvasContext: ctx,
        viewport: scaledViewport,
        transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
      };
      let themed = useIvory;
      try {
        renderTaskRef.current = page.render({ ...params, pageColors: themed ? READING_PAGE_COLORS : undefined });
        await renderTaskRef.current.promise;
        if (current() && themed && !hasIvoryBackground(ctx)) {
          throw new Error("Reading colors were not applied by the browser.");
        }
      } catch (error) {
        if (!current() || !themed) throw error;
        themed = false;
        renderTaskRef.current = page.render(params);
        await renderTaskRef.current.promise;
      }
      if (!current()) return;

      renderTaskRef.current = null;
      setPageAppearance({ page: pageNum, mode: themed ? "ivory" : "original" });
      if (!initialRenderDone && outputScale !== (window.devicePixelRatio || 1)) {
        setInitialRenderDone(true);
        return;
      }

      textContainer.style.setProperty("--scale-factor", String(scaledViewport.scale));
      const textLayer = new pdfjs.TextLayer({
        textContentSource: page.streamTextContent(),
        container: textContainer,
        viewport: scaledViewport,
      });
      textTaskRef.current = textLayer;
      void textLayer.render().catch(() => {
        // The page canvas already contains the original visible text.
      });

      const annotations = await page.getAnnotations({ intent: "display" });
      if (!current()) return;
      setPageLinks(annotations.flatMap((annotation): ReadingLink[] => {
        if (annotation.subtype !== "Link" || !Array.isArray(annotation.rect) || annotation.rect.length !== 4) return [];
        const url = safeReadingLink(annotation.url);
        const destination = typeof annotation.dest === "string" || Array.isArray(annotation.dest) ? annotation.dest : undefined;
        if (!url && !destination) return [];
        const [x1, y1, x2, y2] = scaledViewport.convertToViewportRectangle(annotation.rect);
        return [{
          id: annotation.id,
          left: Math.min(x1, x2), top: Math.min(y1, y2),
          width: Math.abs(x2 - x1), height: Math.abs(y2 - y1),
          url, destination, label: annotation.contentsObj?.str || url || "Go to linked page",
        }];
      }));
    } catch (err) {
      if (current() && err instanceof Error && err.name !== "RenderingCancelledException") {
        console.error("Error rendering page:", err);
      }
    } finally {
      if (current()) setRendering(false);
    }
  }, [pdfDoc, scale, initialRenderDone, readingColors, viewportWidth, cancelCurrentRender]);

  // Preload adjacent pages
  const preloadPage = useCallback(async (pageNum: number) => {
    if (!pdfDoc || pageNum < 1 || pageNum > totalPages) return;
    try {
      await pdfDoc.getPage(pageNum);
    } catch {
      // ignore preload errors
    }
  }, [pdfDoc, totalPages]);

  // Render when page or scale changes, and preload adjacent
  useEffect(() => {
    if (isOpen && pdfDoc && currentPage > 0) {
      renderPage(currentPage);
      preloadPage(currentPage + 1);
      preloadPage(currentPage - 1);
    }
  }, [isOpen, pdfDoc, currentPage, renderPage, preloadPage]);

  const followDestination = async (destination: string | unknown[]) => {
    if (!pdfDoc) return;
    try {
      const explicit = typeof destination === "string" ? await pdfDoc.getDestination(destination) : destination;
      const target = explicit?.[0];
      const index = typeof target === "number" ? target : target && typeof target === "object" && "num" in target
        ? await pdfDoc.getPageIndex(target as Parameters<pdfjs.PDFDocumentProxy["getPageIndex"]>[0]) : -1;
      if (index >= 0 && index < pdfDoc.numPages) setCurrentPage(index + 1);
    } catch {
      toast.error("This document link is unavailable.");
    }
  };

  useEffect(() => {
    containerRef.current?.scrollTo({ top: 0, left: 0 });
  }, [currentPage]);

  const changePage = (direction: -1 | 1) => {
    setCurrentPage((page) => Math.max(1, Math.min(totalPages, page + direction)));
  };

  const startPageSwipe = (event: TouchEvent<HTMLDivElement>) => {
    const surface = event.currentTarget;
    const blocked = loading || !!error || totalPages < 2 || event.touches.length !== 1 ||
      surface.scrollWidth > surface.clientWidth + 1 ||
      (event.target instanceof Element && !!event.target.closest("a, button"));
    const touch = event.touches[0];
    swipeStart.current = blocked ? null : {
      x: touch.clientX, y: touch.clientY, id: touch.identifier, time: event.timeStamp,
    };
  };

  const endPageSwipe = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || event.touches.length || event.timeStamp - start.time > 700 || window.getSelection()?.type === "Range") return;
    const touch = Array.from(event.changedTouches).find((item) => item.identifier === start.id);
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      changePage(dx < 0 ? 1 : -1);
    }
  };

  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.25, 3));
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.25, 0.5));
  const handleFitToWidth = () => setScale(1);
  const handleFitToPage = () => {
    if (!canvasRef.current || !containerRef.current) return;
    const canvasHeight = Number.parseFloat(canvasRef.current.style.height || "0");
    const availableHeight = Math.max(containerRef.current.clientHeight - 32, 1);
    if (canvasHeight > 0) {
      setScale((prev) => Math.max(0.5, Math.min(3, prev * (availableHeight / canvasHeight))));
    }
  };
  const handleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await sheetRef.current?.requestFullscreen();
      }
    } catch {
      toast.error("Fullscreen is not supported on this device");
    }
  };

  const handleDownload = async () => {
    try {
      let blob = fileId ? await getCachedPDF(fileId).catch(() => null) : null;
      if (!blob) {
        if (!pdfUrl) throw new Error("Download unavailable");
        const response = await fetch(pdfUrl, { headers: pdfHeaders });
        if (!response.ok) throw new Error("Download unavailable");
        blob = await response.blob();
      }
      if (!blob.size) throw new Error("Empty download");
      if (documentSource === "institutional") blob = await prepareInstitutionalDownload(blob);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("Download started");
      void logActivity("download_pdf", { title: fileName, fileId, courseCode });
    } catch (err) {
      toast.error("Download failed");
    }
  };

  const handleOpenExternal = () => {
    if (pdfHeaders) {
      toast.error("This private file can only be opened in the secure viewer.");
      return;
    }
    window.open(pdfUrl, "_blank", "noopener,noreferrer");
  };

  const handleRetry = () => {
    setError(null);
    setLoading(true);
    setPdfDoc(null);
    // Bumping this is what actually re-runs the load effect below — without
    // it, resetting the state above alone leaves the viewer stuck spinning
    // forever since nothing re-fetches or re-parses the PDF.
    setRetryKey((k) => k + 1);
  };

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent 
        ref={sheetRef}
        side="bottom" 
        className="h-[95vh] rounded-t-3xl p-0 flex flex-col overflow-hidden fullscreen:h-screen fullscreen:max-h-none fullscreen:rounded-none"
      >
        <SheetTitle className="sr-only">{fileName || "PDF Document Viewer"}</SheetTitle>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border/50 sticky top-0 bg-background z-20">
          <div className="min-w-0 flex-1">
            <p className="font-medium text-sm truncate">{fileName}</p>
            {fileSize && (
              <p className="text-xs text-muted-foreground">
                {(fileSize / (1024 * 1024)).toFixed(1)} MB
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 md:gap-4 shrink-0">
            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 hidden sm:inline-flex" onClick={handleFitToWidth} title="Fit to width">
              <PanelTop className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 hidden sm:inline-flex" onClick={handleFullscreen} title="Fullscreen">
              {document.fullscreenElement ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </Button>
            {!pdfHeaders && (
              <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 hidden md:inline-flex" onClick={handleOpenExternal} title="Open in new tab">
                <ExternalLink className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" onClick={handleDownload} title="Download">
              <Download className="h-4 w-4" />
            </Button>
            {canDelete && onDelete && (
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={onDelete}
                disabled={isDeleting}
                title="Delete"
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </Button>
            )}
            <div className="w-px h-6 bg-border" aria-hidden />
            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" onClick={onClose} title="Close">
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <div
          ref={containerRef}
          className="min-h-0 flex-1 overflow-auto overscroll-x-contain bg-muted/30 flex flex-col py-4"
          style={{ touchAction: scale <= 1 ? "pan-y pinch-zoom" : undefined }}
          onTouchStart={startPageSwipe}
          onTouchEnd={endPageSwipe}
          onTouchCancel={() => { swipeStart.current = null; }}
        >
          {loading ? (
            <div className="mx-auto flex flex-col items-center justify-center flex-1 gap-4 px-4 w-full max-w-md">
              {/* Skeleton placeholder */}
              <div className="w-full max-w-sm aspect-[3/4] bg-muted rounded-lg animate-pulse" />
              <div className="w-full space-y-2">
                <Progress value={loadingProgress} className="h-2" />
                <p className="text-sm text-center text-muted-foreground">
                  Loading PDF... {loadingProgress}%
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center flex-1 gap-4 px-4 text-center">
              <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
                <X className="h-8 w-8 text-destructive" />
              </div>
              <div>
                <p className="font-medium mb-1">Failed to load PDF</p>
                <p className="text-sm text-muted-foreground mb-4">{error}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={handleRetry}>
                  <RotateCw className="h-4 w-4 mr-2" />
                  Retry
                </Button>
                {!pdfHeaders && (
                  <Button variant="secondary" onClick={handleOpenExternal}>
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Open in Browser
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative mx-auto w-max shrink-0">
              {rendering && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/50 z-10">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              )}
              <canvas ref={canvasRef} className="block shadow-lg" aria-hidden="true" />
              <div ref={textLayerRef} className="pdf-reading-text" />
              {pageLinks.map(({ id, left, top, width, height, url, destination, label }) => {
                const style = { left, top, width, height };
                const className = "absolute outline-offset-2 hover:bg-primary/10 focus-visible:outline focus-visible:outline-primary";
                return url
                  ? <a key={id} href={url} target="_blank" rel="noopener noreferrer" aria-label={label} className={className} style={style} />
                  : destination && <button key={id} type="button" aria-label={label} onClick={() => void followDestination(destination)} className={className} style={style} />;
              })}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        {!loading && !error && (
          <div className="border-t border-border/50 px-4 py-3 bg-background">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs"
                    aria-pressed={readingColors} onClick={() => setReadingColors(!readingColors)}>
                    {readingColors ? "Reading colors on" : "Reading colors off"}
                  </Button>
                  {readingColors && pageAppearance?.page === currentPage && pageAppearance.mode === "original" && (
                    <span className="text-xs text-muted-foreground" role="status">Original colors preserved on this page</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => changePage(-1)} aria-label="Previous page" disabled={currentPage <= 1}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm font-medium min-w-[80px] text-center" aria-live="polite">
                  {currentPage} / {totalPages}
                </span>
                <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => changePage(1)} aria-label="Next page" disabled={currentPage >= totalPages}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-9 px-2 text-xs" onClick={handleFitToPage}>
                  Fit page
                </Button>
                <Button variant="outline" size="icon" className="h-9 w-9" onClick={handleZoomOut} aria-label="Zoom out" disabled={scale <= 0.5}>
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <span className="text-xs font-medium min-w-[45px] text-center text-muted-foreground">
                  {Math.round(scale * 100)}%
                </span>
                <Button variant="outline" size="icon" className="h-9 w-9" onClick={handleZoomIn} aria-label="Zoom in" disabled={scale >= 3}>
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
