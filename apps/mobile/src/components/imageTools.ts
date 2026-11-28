import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image as RNImage } from 'react-native';

import type { PickedImage } from '@/api/endpoints';

/** CBIR models need ~224 px; 1024 px keeps detail while making uploads light (cahier EF-M10). */
export const MAX_SIDE = 1024;
/** JPEG quality required by the cahier (EF-M10). */
export const JPEG_QUALITY = 0.8;

export type Rect = { x: number; y: number; width: number; height: number };

/** Resize (longest side <= 1024) and re-encode as JPEG 0.8. Falls back to the original on failure. */
export async function prepareImage(src: { uri: string; width?: number; height?: number; mimeType?: string | null;
  fileName?: string | null; file?: Blob }): Promise<PickedImage> {
  try {
    const context = ImageManipulator.manipulate(src.uri);
    const w = src.width ?? 0;
    const h = src.height ?? 0;
    if (Math.max(w, h) > MAX_SIDE || !w || !h) {
      context.resize(w >= h ? { width: Math.min(MAX_SIDE, w || MAX_SIDE) } : { height: Math.min(MAX_SIDE, h) });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
    return { uri: saved.uri, mimeType: 'image/jpeg', fileName: 'photo.jpg', width: saved.width, height: saved.height };
  } catch {
    return { uri: src.uri, mimeType: src.mimeType ?? 'image/jpeg', fileName: src.fileName ?? 'photo.jpg', file: src.file,
      width: src.width, height: src.height };
  }
}

/** Crop a region (in image pixels) — the Lens-style selection box (cahier EF-M09). */
export async function cropImage(image: PickedImage, region: Rect): Promise<PickedImage> {
  const rendered = await ImageManipulator.manipulate(image.uri)
    .crop({ originX: Math.round(region.x), originY: Math.round(region.y),
      width: Math.max(1, Math.round(region.width)), height: Math.max(1, Math.round(region.height)) })
    .renderAsync();
  const saved = await rendered.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: 'image/jpeg', fileName: 'selection.jpg', width: saved.width, height: saved.height };
}

/** Natural pixel size of an image (uses the known size when available). */
export function imageSize(image: PickedImage): Promise<{ width: number; height: number }> {
  if (image.width && image.height) return Promise.resolve({ width: image.width, height: image.height });
  return new Promise((resolve, reject) => RNImage.getSize(image.uri, (width, height) => resolve({ width, height }), reject));
}
