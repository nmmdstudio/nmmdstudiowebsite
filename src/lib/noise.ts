/**
 * Pre-renders tiny static monochrome noise textures on a canvas once at startup
 * and exposes them as CSS custom properties (--grain-page, --grain-glass).
 *
 * Static raster tiles avoid live SVG <feTurbulence> + mix-blend-mode partial
 * tile-seam artifacts over backdrop-filter surfaces in Chromium/Safari.
 */
function makeNoiseUrl(size: number, contrast: number, alpha: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'none';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Deterministic LCG so grain is crisp and consistent across loads.
  let seed = 0x9e3779b9;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < data.length; i += 4) {
    const v = next() > 0.5 ? 255 : Math.round(255 * (1 - contrast));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = Math.round(alpha * 255);
  }

  ctx.putImageData(img, 0, 0);
  return `url("${canvas.toDataURL('image/png')}")`;
}

export function initGrainTextures(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.setProperty('--grain-page', makeNoiseUrl(160, 1, 0.032));
  root.setProperty('--grain-glass', makeNoiseUrl(128, 1, 0.042));
}
