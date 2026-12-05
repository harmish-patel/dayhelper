// The size a picked photo is cut down to: at most this many pixels on the long side, never larger
// than it is (a small picture is only re-encoded).
export const PHOTO_MAX_SIDE = 512;

export function photoResize(
  width: number,
  height: number,
): { width: number } | { height: number } | null {
  if (width <= 0 || height <= 0) return null;
  if (Math.max(width, height) <= PHOTO_MAX_SIDE) return null;
  return width >= height
    ? { width: PHOTO_MAX_SIDE }
    : { height: PHOTO_MAX_SIDE };
}
