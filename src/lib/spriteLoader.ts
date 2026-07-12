// Loads sprite images once and caches them (loadImage), and turns
// black-background sheets into real transparency (chromaKeyBlack) — see
// getDrawableSource for how the two combine.
import type { SpriteConfig, DrawableSource } from '../sprites/types';

const rawImageCache: Record<string, HTMLImageElement> = {};
const drawableCache: Record<string, DrawableSource> = {};

/** Returns the same Image instance for a given src across every call, only creating it once. */
function loadImage(src: string): HTMLImageElement {
  if (!rawImageCache[src]) {
    const img = new Image();
    img.src = src;
    rawImageCache[src] = img;
  }
  return rawImageCache[src];
}

/** Draws the image to an offscreen canvas and makes near-black pixels transparent. */
function chromaKeyBlack(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const THRESHOLD = 24; // pixels darker than this on every channel are treated as background

  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < THRESHOLD && data[i + 1] < THRESHOLD && data[i + 2] < THRESHOLD) {
      data[i + 3] = 0;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Returns the drawable source for a sprite once it's ready, processing
 * (and caching) the chroma-key pass exactly once per src. Returns null
 * while the underlying image is still loading; onReady fires when it's
 * available so the caller can trigger a re-draw.
 */
export function getDrawableSource(config: SpriteConfig, onReady: () => void): DrawableSource | null {
  const cached = drawableCache[config.src];
  if (cached) return cached;

  const img = loadImage(config.src);

  const process = () => {
    if (drawableCache[config.src]) return;
    drawableCache[config.src] = config.chromaKeyBlack ? chromaKeyBlack(img) : img;
    onReady();
  };

  if (img.complete && img.naturalWidth > 0) {
    process();
    return drawableCache[config.src] ?? null;
  }

  img.onload = process;
  return null;
}
