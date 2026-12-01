/**
 * watermarkImage.ts
 * Single-Source-of-Truth (SSOT) client-side canvas watermarking pipeline.
 *
 * Implements offscreen HTML5 canvas drawing:
 * - Bottom-Right: White `streaming-site.pages.dev` text on a light black background
 * - Exports blob directly with `[ActualHFName]_streaming-site.pages.dev.[ext]` filename convention.
 */

import { getMediaUrl } from './imageUrlResolver';
import { safeEncodeUrl } from './mediaTypeDetector';

const WATERMARK_TEXT = 'streaming-site.pages.dev';

/**
 * Draws a crisp white `streaming-site.pages.dev` badge on a light black background
 * at the bottom-right corner of the canvas.
 */
function drawStreamingSiteWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number
): void {
  const fontSize = Math.max(15, Math.min(Math.round(canvasWidth * 0.022), 46));
  const padX = Math.round(fontSize * 0.65);
  const padY = Math.round(fontSize * 0.38);
  const marginX = Math.round(canvasWidth * 0.03);
  const marginY = Math.round(canvasHeight * 0.03);

  ctx.save();
  ctx.font = `600 ${fontSize}px 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
  const textMetrics = ctx.measureText(WATERMARK_TEXT);
  const boxWidth = Math.ceil(textMetrics.width + padX * 2);
  const boxHeight = Math.ceil(fontSize + padY * 2);
  const boxX = canvasWidth - marginX - boxWidth;
  const boxY = canvasHeight - marginY - boxHeight;

  // Light black translucent background
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(boxX, boxY, boxWidth, boxHeight);

  // Pure white text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(WATERMARK_TEXT, boxX + padX, boxY + boxHeight / 2);
  ctx.restore();
}

export function formatPhotoDownloadFilename(rawName?: string, ext = 'jpg'): string {
  let base = (rawName || 'photo').trim();
  base = base.split('?')[0].split('#')[0];
  base = base.split('/').pop() || base;

  // Strip image extensions and any already-appended suffix
  base = base.replace(/\.(jpg|jpeg|png|webp|avif|gif|bmp|tiff|heic)$/i, '');
  base = base.replace(/_streaming-site\.pages\.dev$/i, '');

  try {
    base = decodeURIComponent(base);
  } catch {
    /* leave as is */
  }

  base = base.replace(/[/\\:*?"<>|]+/g, '_').trim();
  base = base.replace(/\s+/g, '_');
  base = base.replace(/_+/g, '_').replace(/^_|_$/g, '') || 'photo';

  const cleanExt = (ext.replace(/^\./, '') || 'jpg').toLowerCase();
  return `${base}_streaming-site.pages.dev.${cleanExt}`;
}

/**
 * Universal client-side image watermarking and download trigger.
 * Accepts an HTMLImageElement, direct image URL string, or Blob.
 */
export async function applyWatermarkAndDownload(
  source: HTMLImageElement | string | Blob,
  originalFilename?: string
): Promise<void> {
  let imageElement: HTMLImageElement;
  let objectUrlToRevoke: string | null = null;

  if (source instanceof HTMLImageElement) {
    imageElement = source;
  } else {
    imageElement = new Image();
    imageElement.crossOrigin = 'anonymous';
    const rawUrl = typeof source === 'string' ? getMediaUrl(source) : URL.createObjectURL(source);
    const srcUrl = typeof source === 'string' ? safeEncodeUrl(rawUrl) : rawUrl;
    if (typeof source !== 'string') {
      objectUrlToRevoke = srcUrl;
    }
    imageElement.src = srcUrl;
    await new Promise<void>((resolve, reject) => {
      if (imageElement.complete && imageElement.naturalWidth) {
        resolve();
      } else {
        imageElement.onload = () => resolve();
        imageElement.onerror = () => reject(new Error('Failed to load image for watermarking'));
      }
    });
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = imageElement.naturalWidth || imageElement.width;
    canvas.height = imageElement.naturalHeight || imageElement.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to acquire 2D canvas context');

    // 1. Draw base high-res photo
    ctx.drawImage(imageElement, 0, 0);

    // 2. Stamp white streaming-site.pages.dev watermark on light black background
    drawStreamingSiteWatermark(ctx, canvas.width, canvas.height);

    // 3. Export formatted filename (prefer actual HF filename from URL if source is a URL)
    const hfSourceName = typeof source === 'string' && !source.startsWith('blob:') && !source.startsWith('data:') ? source : originalFilename;
    const targetFilename = formatPhotoDownloadFilename(hfSourceName || originalFilename, 'jpg');

    await new Promise<void>((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve();
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = targetFilename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 30_000);
          resolve();
        },
        'image/jpeg',
        0.95
      );
    });
  } finally {
    if (objectUrlToRevoke) {
      URL.revokeObjectURL(objectUrlToRevoke);
    }
  }
}

/**
 * Compatibility helper returning a Blob with watermarked composite.
 */
export async function applyImageWatermark(
  source: string | Blob,
  _mimeType?: string
): Promise<Blob> {
  let imageSrc: string;
  let objectUrlToRevoke: string | null = null;

  if (typeof source === 'string') {
    imageSrc = safeEncodeUrl(getMediaUrl(source));
  } else {
    imageSrc = URL.createObjectURL(source);
    objectUrlToRevoke = imageSrc;
  }

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageSrc;
    await new Promise<void>((resolve, reject) => {
      if (img.complete && img.naturalWidth) {
        resolve();
      } else {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load image'));
      }
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create canvas context');

    // 1. Draw base photo
    ctx.drawImage(img, 0, 0);

    // 2. Stamp white streaming-site.pages.dev watermark on light black background
    drawStreamingSiteWatermark(ctx, canvas.width, canvas.height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas export produced null'));
        },
        'image/jpeg',
        0.95
      );
    });
  } finally {
    if (objectUrlToRevoke) {
      URL.revokeObjectURL(objectUrlToRevoke);
    }
  }
}
