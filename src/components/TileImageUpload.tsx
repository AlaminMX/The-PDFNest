import { useEffect, useRef, useState } from "react";
import { Edit3, ImagePlus, Loader2, RotateCcw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

import { getTileCrop, getTileImageSize, TILE_CROP_FRAGMENT, TILE_CROP_SIZES } from "@/lib/tileImageFraming";
import { verifyTileUploadBucketConfig } from "@/lib/tileUploadStorage";
import { ALLOWED_IMAGE_MIME_TYPES, normalizeImageMime, uploadTileImage } from "@/lib/uploadImage";

interface Props {
  /** Logical category, used as a folder prefix: tile-assets/<kind>/... */
  kind: "faculty" | "department";
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  onSaveCrop?: (url: string) => Promise<void>;
  label?: string;
  helpText?: string;
}

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB
const IMAGE_EXTENSION_TO_MIME: Record<string, (typeof ALLOWED_IMAGE_MIME_TYPES)[number]> = {
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};
const IMAGE_ACCEPT = `${ALLOWED_IMAGE_MIME_TYPES.join(",")},.jpeg,.jpg,.png,.webp`;

type PendingImage = {
  name: string;
  source: string;
  objectUrl?: string;
};

const loadImage = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This image format could not be loaded for editing in your browser."));
    image.src = source;
  });

export function TileImageUpload({
  kind,
  value,
  onChange,
  onSaveCrop,
  label = "Background image",
  helpText = "Crop a JPG, PNG, or WebP image. PDFNest saves it as a compressed WebP.",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [zoom, setZoom] = useState(100);
  const [positionX, setPositionX] = useState(50);
  const [positionY, setPositionY] = useState(50);

  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const frame = TILE_CROP_SIZES[kind];
  const crop = loadedImage
    ? getTileCrop(loadedImage.naturalWidth, loadedImage.naturalHeight, frame.width, frame.height, zoom, positionX, positionY)
    : null;

  useEffect(() => {
    if (!editorOpen || !pendingImage) return;
    let current = true;
    void loadImage(pendingImage.source)
      .then((image) => { if (current) setLoadedImage(image); })
      .catch((error: Error) => { if (current) toast.error(error.message); });
    return () => { current = false; };
  }, [editorOpen, pendingImage]);

  useEffect(() => {
    verifyTileUploadBucketConfig().catch((error) => {
      console.error("Tile upload storage startup verification failed", error);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pendingImage?.objectUrl) URL.revokeObjectURL(pendingImage.objectUrl);
    };
  }, [pendingImage]);

  const resetEditor = () => {
    setZoom(100);
    setPositionX(50);
    setPositionY(50);
  };

  const openEditor = (image: PendingImage) => {
    if (pendingImage?.objectUrl) URL.revokeObjectURL(pendingImage.objectUrl);
    setLoadedImage(null);
    setPendingImage(image);
    resetEditor();
    setEditorOpen(true);
  };

  const getSupportedImageType = (file: File) => {
    const extension = `.${file.name.split(".").pop()?.toLowerCase() || ""}`;
    return normalizeImageMime(file.type) || IMAGE_EXTENSION_TO_MIME[extension] || null;
  };

  const handleFile = (file: File) => {
    const supportedType = getSupportedImageType(file);
    if (!supportedType) {
      toast.error("Please choose a JPG, JPEG, PNG, or WebP image");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Image too large (max 4MB)");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    openEditor({
      name: file.name,
      source: objectUrl,
      objectUrl,
    });
  };

  const uploadEditedImage = async () => {
    if (!loadedImage || !crop) return;

    setUploading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = frame.width;
      canvas.height = frame.height;

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image editor is unavailable in this browser.");

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(loadedImage, crop.x, crop.y, crop.width, crop.height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.8));
      if (blob?.type !== "image/webp") throw new Error("This browser could not compress the image to WebP.");

      await verifyTileUploadBucketConfig();

      const { publicUrl } = await uploadTileImage({ kind, blob });
      const cropUrl = publicUrl + TILE_CROP_FRAGMENT;
      await onSaveCrop?.(cropUrl);
      onChange(cropUrl);
      setEditorOpen(false);
      toast.success(onSaveCrop ? "Image published to the faculty tile." : "Image ready. Save the faculty or department to publish it.");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const editCurrentImage = () => {
    if (!value) return;
    openEditor({
      name: "current-background.jpg",
      source: value,
    });
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <p className="text-xs text-muted-foreground">{helpText}</p>

      <div className="flex items-center gap-3">
        <div
          className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-muted/30 bg-cover bg-center bg-no-repeat"
          style={value ? { backgroundImage: `url(${value})`, backgroundSize: getTileImageSize(value) } : undefined}
        >
          {!value && (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              No image
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="gap-2"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {value ? "Replace" : "Upload"}
          </Button>
          {value && (
            <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={editCurrentImage} className="gap-2">
              <Edit3 className="h-4 w-4" />
              Edit
            </Button>
          )}
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange(null)}
              className="gap-2 text-destructive hover:text-destructive"
            >
              <X className="h-4 w-4" />
              Remove
            </Button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      <Dialog open={editorOpen} onOpenChange={(open) => { if (!uploading) setEditorOpen(open); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit background image</DialogTitle>
            <DialogDescription>
              {onSaveCrop ? "Saving this image updates the public faculty tile immediately." : "Adjust the crop before uploading."}
              {" Moving the image at minimum zoom may zoom in slightly to keep the frame filled."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="overflow-hidden rounded-xl bg-white bg-no-repeat" style={{
              aspectRatio: `${frame.width} / ${frame.height}`,
              backgroundImage: crop && pendingImage ? `url(${pendingImage.source})` : undefined,
              backgroundPosition: `${positionX}% ${positionY}%`,
              backgroundSize: crop ? `${crop.width / frame.width * 100}% ${crop.height / frame.height * 100}%` : undefined,
            }} />

            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Zoom</Label>
                <Slider value={[zoom]} min={100} max={300} step={1} onValueChange={([next]) => setZoom(next)} />
              </div>
              <div className="space-y-2">
                <Label>Horizontal position</Label>
                <Slider value={[positionX]} min={0} max={100} step={1} onValueChange={([next]) => setPositionX(next)} />
              </div>
              <div className="space-y-2">
                <Label>Vertical position</Label>
                <Slider value={[positionY]} min={0} max={100} step={1} onValueChange={([next]) => setPositionY(next)} />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="outline" disabled={uploading} onClick={resetEditor} className="gap-2">
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={uploading} onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={uploading || !crop} onClick={uploadEditedImage} className="gap-2">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Save image
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
