export const TILE_CROP_FRAGMENT = "#tile-crop";

export const TILE_CROP_SIZES = {
  faculty: { width: 960, height: 720 },
  department: { width: 960, height: 480 },
};

export function getTileCrop(
  imageWidth: number,
  imageHeight: number,
  width: number,
  height: number,
  zoom: number,
  positionX: number,
  positionY: number,
) {
  const coverScale = Math.max(width / imageWidth, height / imageHeight) * zoom / 100;
  // At minimum zoom, a fitted axis needs extra image area before it can pan.
  const horizontalScale = (width / imageWidth) * (1 + 0.18 * Math.abs(positionX - 50) / 50);
  const verticalScale = (height / imageHeight) * (1 + 0.18 * Math.abs(positionY - 50) / 50);
  const scale = Math.max(coverScale, horizontalScale, verticalScale);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  return {
    width: drawWidth,
    height: drawHeight,
    x: -Math.max(0, drawWidth - width) * positionX / 100,
    y: -Math.max(0, drawHeight - height) * positionY / 100,
  };
}

export function getTileImageSize(url: string | null | undefined) {
  if (!url) return undefined;
  return url.endsWith(TILE_CROP_FRAGMENT) ? "contain" : "cover";
}
