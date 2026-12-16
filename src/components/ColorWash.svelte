<script lang="ts">
  import { onMount } from 'svelte';

  /**
   * Ambient color wash: nine Gaussian-blurred color blobs centered by area mass
   * on the viewport, pre-rendered ONCE onto a static 1/4-res <canvas>.
   *
   * Rendering to a static raster canvas eliminates live SVG <feGaussianBlur>
   * re-evaluation under backdrop-filter cards, preventing Chromium's partial
   * compositor-tile seam artifact when elements above repaint.
   */
  const BLUR = 200;
  const SCALE = 4;
  const PAD = 700;

  const BLOBS = [
    // Warm back layer
    { x: 0.46, y: 0.35, r: 0.05, fill: '#ffa800' },
    { x: 0.5, y: 0.64, r: 0.0454, fill: '#faef82' },
    { x: 0.59, y: 0.62, r: 0.04, fill: '#fafbc1' },
    { x: 0.55, y: 0.33, r: 0.0454, fill: '#f99987' },
    // Mid layer
    { x: 0.58, y: 0.4, r: 0.0454, fill: '#511e1e' },
    { x: 0.54, y: 0.52, r: 0.04, fill: '#9dde32' },
    { x: 0.45, y: 0.47, r: 0.0454, fill: '#4e7248' },
    // Cool front layer
    { x: 0.41, y: 0.42, r: 0.0554, fill: '#6c94fc' },
    { x: 0.37, y: 0.48, r: 0.05, fill: '#6100ff' },
  ] as const;

  let canvasEl: HTMLCanvasElement | undefined = $state();

  function draw(canvas: HTMLCanvasElement) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w <= 0 || h <= 0) return;

    const sw = Math.max(1, Math.ceil(w / SCALE));
    const sh = Math.max(1, Math.ceil(h / SCALE));
    const spad = Math.ceil(PAD / SCALE);

    canvas.width = sw;
    canvas.height = sh;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Render into a padded offscreen canvas so the 200px Gaussian halo fades
    // cleanly without hard clipping at the viewport edge.
    const off = document.createElement('canvas');
    off.width = sw + spad * 2;
    off.height = sh + spad * 2;
    const octx = off.getContext('2d');
    if (!octx) return;

    let mass = 0;
    let mx = 0;
    let my = 0;
    for (const blob of BLOBS) {
      const m = blob.r * blob.r;
      mass += m;
      mx += blob.x * sw * m;
      my += blob.y * sh * m;
    }

    const shiftX = sw / 2 - mx / mass;
    const shiftY = sh / 2 - my / mass;
    const unit = Math.min(sw, sh);

    octx.clearRect(0, 0, off.width, off.height);
    octx.filter = `blur(${BLUR / SCALE}px)`;

    for (const blob of BLOBS) {
      octx.beginPath();
      octx.arc(
        spad + blob.x * sw + shiftX,
        spad + blob.y * sh + shiftY,
        blob.r * unit,
        0,
        Math.PI * 2,
      );
      octx.fillStyle = blob.fill;
      octx.fill();
    }

    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(off, spad, spad, sw, sh, 0, 0, sw, sh);
  }

  onMount(() => {
    let rafId: number | undefined;

    const render = () => {
      rafId = undefined;
      if (canvasEl) draw(canvasEl);
    };

    const onResize = () => {
      if (rafId !== undefined) return;
      rafId = requestAnimationFrame(render);
    };

    render();
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId !== undefined) cancelAnimationFrame(rafId);
    };
  });
</script>

<!--
  Pre-rendered ambient color wash on its own static GPU layer.
  No live SVG filter graph means partial tile repaints can never produce
  horizontal seams through the frosted backdrop-filter blocks above.

  The layout lives in Tailwind utilities now (the old `.wash` rule in
  index.css is gone); `wash` itself stays as the semantic hook class.
-->
<canvas
  class="wash fixed inset-0 -z-2 h-full w-full pointer-events-none [transform:translateZ(0)]"
  bind:this={canvasEl}
  aria-hidden="true"
></canvas>
