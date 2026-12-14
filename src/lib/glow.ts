/**
 * Cursor-tracking border glow controller for frosted glass blocks.
 *
 * Active only on fine-pointer hover-capable devices (`(hover: hover) and
 * (pointer: fine)`) and strictly bounded to the blocks container. Tracks an
 * explicit `active` flag alongside rAF cancellation so a late frame can never
 * re-light the glow after the cursor moves onto the navbar or exits the viewport.
 */
export function attachBorderGlow(section: HTMLElement): () => void {
  const supportsHover = matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let rafId: number | undefined;
  let active = false;
  let lastX = -9999;
  let lastY = -9999;

  const getBlocks = () => section.querySelectorAll<HTMLElement>('.block');

  const hide = () => {
    active = false;
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId);
      rafId = undefined;
    }
    for (const block of getBlocks()) {
      block.style.setProperty('--glow-opacity', '0');
    }
  };

  const paint = () => {
    rafId = undefined;
    if (!active || !supportsHover.matches || reducedMotion.matches) {
      hide();
      return;
    }

    const sectionRect = section.getBoundingClientRect();
    const inside =
      lastX >= sectionRect.left &&
      lastX <= sectionRect.right &&
      lastY >= sectionRect.top &&
      lastY <= sectionRect.bottom;

    if (!inside) {
      hide();
      return;
    }

    // Batch all layout reads before any style writes to avoid per-block layout
    // thrashing at 120Hz pointer rates.
    const blocks = Array.from(getBlocks());
    const rects = blocks.map((block) => block.getBoundingClientRect());

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const rect = rects[i];
      block.style.setProperty('--mouse-x', `${lastX - rect.left}px`);
      block.style.setProperty('--mouse-y', `${lastY - rect.top}px`);
      block.style.setProperty('--glow-opacity', '1');
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    if (!supportsHover.matches || reducedMotion.matches) return;

    lastX = event.clientX;
    lastY = event.clientY;
    active = true;

    if (rafId === undefined) {
      rafId = requestAnimationFrame(paint);
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') hide();
  };

  const onWindowPointerOut = (event: PointerEvent) => {
    // Pointer left the browser window entirely.
    if (event.relatedTarget === null) hide();
  };

  section.addEventListener('pointermove', onPointerMove, { passive: true });
  section.addEventListener('pointerleave', hide, { passive: true });
  document.documentElement.addEventListener('mouseleave', hide, { passive: true });
  window.addEventListener('pointerout', onWindowPointerOut, { passive: true });
  window.addEventListener('blur', hide);
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    hide();
    section.removeEventListener('pointermove', onPointerMove);
    section.removeEventListener('pointerleave', hide);
    document.documentElement.removeEventListener('mouseleave', hide);
    window.removeEventListener('pointerout', onWindowPointerOut);
    window.removeEventListener('blur', hide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
