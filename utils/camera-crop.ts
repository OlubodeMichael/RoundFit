export interface Rect { x: number; y: number; width: number; height: number }

/**
 * Map an on-screen box over a camera preview onto the captured photo.
 *
 * The preview fills its view with "cover" scaling (scaled up until both sides
 * fit, centred, overflow cut off), so one screen point equals `1 / scale`
 * photo pixels and the hidden overflow is split evenly on each side.
 * Returns a pixel crop rect clamped to the photo, or null if inputs are bad.
 */
export function previewBoxToPhotoCrop(
  photo: { width: number; height: number },
  view: { width: number; height: number },
  box: Rect,
): { originX: number; originY: number; width: number; height: number } | null {
  if (photo.width <= 0 || photo.height <= 0 || view.width <= 0 || view.height <= 0) return null;
  if (box.width <= 0 || box.height <= 0) return null;

  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const hiddenX = (photo.width * scale - view.width) / 2;
  const hiddenY = (photo.height * scale - view.height) / 2;

  let originX = (box.x + hiddenX) / scale;
  let originY = (box.y + hiddenY) / scale;
  let width = box.width / scale;
  let height = box.height / scale;

  originX = Math.max(0, originX);
  originY = Math.max(0, originY);
  width = Math.min(width, photo.width - originX);
  height = Math.min(height, photo.height - originY);
  if (width <= 0 || height <= 0) return null;

  return {
    originX: Math.round(originX),
    originY: Math.round(originY),
    width: Math.floor(width),
    height: Math.floor(height),
  };
}
