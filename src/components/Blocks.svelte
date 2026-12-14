<script lang="ts">
  import { untrack } from 'svelte';
  import { attachBorderGlow } from '../lib/glow';
  import { Spring } from '../lib/physics';
  import { springEase } from '../lib/spring';
  import {
    DESKTOP_STACK_WEIGHTS,
    IS_STRIP,
    IS_WORK_COMPACT,
    LAST_STAGE,
    MOBILE_STACK_WEIGHTS,
    SOCIAL_LINKS,
    STACK_BLOCKS,
    attachStageController,
  } from '../lib/stages';

  let {
    revealed = false,
    step = 0,
    onstep,
  }: { revealed?: boolean; step?: number; onstep?: (step: number) => void } = $props();

  /* Entrance & micro-interaction spring curves (140-sample 120Hz precision). */
  const RISE_EASE = springEase('cubic-bezier(0.34, 1.52, 0.64, 1)', 0.46);
  const HOVER_EASE = springEase('cubic-bezier(0.34, 1.56, 0.64, 1)', 0.44);
  const END_EASE = springEase('cubic-bezier(0.22, 1.68, 0.36, 1)', 0.34);

  /* DOM refs driven directly in rAF for zero-rerender 120fps physics. */
  let sectionEl: HTMLElement | undefined = $state();
  let columnEl: HTMLElement | undefined = $state();
  let rowEl: HTMLElement | undefined = $state();
  let heyEl: HTMLElement | undefined = $state();
  let taglineEl: HTMLElement | undefined = $state();
  let toTopEl: HTMLElement | undefined = $state();
  let blockEls: (HTMLElement | undefined)[] = [undefined, undefined, undefined];
  let smallEls: (HTMLElement | undefined)[] = [
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
  ];

  let entered = $state(false);
  let isMobile = $state(false);
  let colWidth = $state(0);
  let sectionHeight = $state(0);

  const quietMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  $effect(() => {
    const mq = matchMedia('(max-width: 640px)');
    const sync = () => {
      isMobile = mq.matches;
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  });

  $effect(() => {
    const sec = sectionEl;
    const col = columnEl;
    if (!sec || !col) return;

    const measure = () => {
      colWidth = col.clientWidth;
      sectionHeight = sec.clientHeight;
    };

    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(sec);
    observer.observe(col);

    return () => observer.disconnect();
  });

  $effect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => {
      entered = true;
    }, quietMotion() ? 0 : 1200);
    return () => clearTimeout(timer);
  });

  const isEnd = $derived(step === LAST_STAGE);
  const stackWeights = $derived((isMobile ? MOBILE_STACK_WEIGHTS : DESKTOP_STACK_WEIGHTS)[step]);
  const stripFlags = $derived(IS_STRIP[step]);
  const workCompact = $derived(IS_WORK_COMPACT[step]);

  const rowMetrics = $derived.by(() => {
    const w = colWidth || 1200;
    const h = sectionHeight || 760;

    if (isMobile) {
      const gap = 8;
      const endPad = Math.round(Math.min(Math.max(h * 0.13, 96), 116));
      const availEndH = Math.max(240, h - endPad - 12);
      const naturalSquare = (w - gap * 2) / 3;
      const maxSquare = Math.max(56, (availEndH * 0.44 - gap) / 2);
      const tileSize = Math.floor(Math.min(naturalSquare, maxSquare));
      const stripH = Math.round(Math.min(Math.max(h * 0.145, 86), 106));
      const expandedH = tileSize * 2 + gap;
      return {
        gap,
        tileSize,
        rowHeight: isEnd ? expandedH : stripH,
        rowMaxWidth: w,
        endPad: isEnd ? endPad : 8,
      };
    }

    const gap = w >= 1000 ? 18 : 12;
    const endPad = Math.round(Math.min(Math.max(h * 0.155, 120), 156));
    const availEndH = Math.max(200, h - endPad - 16);
    const naturalSquare = (w - gap * 4) / 5;
    const maxSquare = Math.max(56, availEndH * 0.44);
    const tileSize = Math.floor(Math.min(naturalSquare, maxSquare));
    const stripH = Math.round(Math.min(Math.max(h * 0.088, 42), 68));

    return {
      gap,
      tileSize,
      rowHeight: isEnd ? tileSize : stripH,
      rowMaxWidth: isEnd ? tileSize * 5 + gap * 4 : w,
      endPad: isEnd ? endPad : 10,
    };
  });

  /* ── Unified 120Hz Real-Time Spring Physics Engine ─────────────────────── */
  const LAYOUT_SPRING = { response: 0.56, dampingFraction: 0.72 };
  const ROW_SPRING = { response: 0.6, dampingFraction: 0.68 };
  const HEY_SPRING = { response: 0.54, dampingFraction: 0.72 };
  const TAGLINE_SPRING = { response: 0.62, dampingFraction: 0.74 };
  const EDGE_SPRING = { response: 0.42, dampingFraction: 0.6 };

  const growSprings = [
    new Spring(DESKTOP_STACK_WEIGHTS[0][0], LAYOUT_SPRING),
    new Spring(DESKTOP_STACK_WEIGHTS[0][1], LAYOUT_SPRING),
    new Spring(DESKTOP_STACK_WEIGHTS[0][2], LAYOUT_SPRING),
  ];
  const rowHSpring = new Spring(64, ROW_SPRING);
  const rowMaxWSpring = new Spring(1200, ROW_SPRING);
  const padBottomSpring = new Spring(10, LAYOUT_SPRING);
  // 0 = centered full hero, 1 = compact left-aligned hero (coupled with follow-through)
  const heyCompactSpring = new Spring(0, HEY_SPRING);
  const taglineCompactSpring = new Spring(0, TAGLINE_SPRING);
  // Continuous overscroll cushion (-1..+1): negative = pressing bottom, positive = pressing top
  const edgeSpring = new Spring(0, EDGE_SPRING);

  let physicsRaf: number | undefined;
  let lastFrameTime = 0;
  let physicsInitialized = false;
  let prevStep = 0;
  let prevMobile: boolean | undefined;
  let staggerTimers: ReturnType<typeof setTimeout>[] = [];

  const clearStaggers = () => {
    staggerTimers.forEach(clearTimeout);
    staggerTimers = [];
  };

  /** Write all spring states directly to DOM styles (zero Svelte re-renders). */
  const applyPhysicsToDOM = () => {
    // 1. Stack block flex-grow weights (floored at 6 so collapsing pills never clip text)
    for (let i = 0; i < 3; i++) {
      const el = blockEls[i];
      if (el) {
        el.style.flexGrow = Math.max(6, growSprings[i].value).toFixed(3);
      }
    }

    // 2. Section bottom padding (reserves room for closing wordmark smoothly)
    if (sectionEl) {
      sectionEl.style.paddingBottom = `${Math.max(4, padBottomSpring.value).toFixed(2)}px`;
    }

    // 3. Social row exact height & max-width
    if (rowEl) {
      rowEl.style.height = `${Math.max(36, rowHSpring.value).toFixed(2)}px`;
      rowEl.style.maxWidth = `${Math.max(180, rowMaxWSpring.value).toFixed(2)}px`;
    }

    // 4. Block 1 "hey !!" + tagline — 100% GPU transform interpolation with follow-through
    const mob = isMobile;
    const landscape = sectionHeight > 0 && sectionHeight <= 500;
    const workPad = mob ? 20 : Math.min(Math.max((colWidth || 1200) * 0.05, 24), 72);
    const compactScale = mob ? 0.56 : 0.52;
    const tagYFull = landscape
      ? 23
      : mob
        ? 38
        : Math.min(Math.max((colWidth || 1200) * 0.044, 46), 62);
    const tagYCompact = landscape ? 9 : mob ? 14 : 18;

    if (heyEl) {
      const t = heyCompactSpring.value;
      const scale = 1 + (compactScale - 1) * t;
      const yPct = -50 + -18 * t;
      // Blend smoothly from dead-center (50cqi - 50%) to left-aligned (workPad)
      const xExpr = `calc(${(1 - t).toFixed(4)} * (50cqi - 50%) + ${(t * workPad).toFixed(2)}px)`;
      heyEl.style.transform = `translate3d(${xExpr}, ${yPct.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
    }

    if (taglineEl) {
      const t = taglineCompactSpring.value;
      const scale = 1 - 0.1 * t;
      const yPx = tagYFull + (tagYCompact - tagYFull) * t;
      const xExpr = `calc(${(1 - t).toFixed(4)} * (50cqi - 50%) + ${(t * workPad).toFixed(2)}px)`;
      taglineEl.style.transform = `translate3d(${xExpr}, ${yPx.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }

    // 5. Continuous liquid overscroll cushion on column
    if (columnEl) {
      const e = edgeSpring.value;
      if (Math.abs(e) < 0.0008 && Math.abs(edgeSpring.velocity) < 0.0008) {
        if (columnEl.style.transform) columnEl.style.transform = '';
      } else {
        // e > 0: pressing top edge (pull down); e < 0: pressing bottom edge (push up)
        const mag = Math.min(Math.abs(e), 1.25);
        const sign = e >= 0 ? 1 : -1;
        const translateY = sign * mag * 9;
        const scaleY = 1 - mag * 0.032;
        const scaleX = 1 + mag * 0.014;
        columnEl.style.transformOrigin = sign > 0 ? 'center top' : 'center bottom';
        columnEl.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      }
    }
  };

  const tickPhysics = (now: number) => {
    const dt = lastFrameTime ? (now - lastFrameTime) / 1000 : 1 / 120;
    lastFrameTime = now;

    let moving = false;
    for (let i = 0; i < 3; i++) {
      if (growSprings[i].step(dt)) moving = true;
    }
    if (rowHSpring.step(dt)) moving = true;
    if (rowMaxWSpring.step(dt)) moving = true;
    if (padBottomSpring.step(dt)) moving = true;
    if (heyCompactSpring.step(dt)) moving = true;
    if (taglineCompactSpring.step(dt)) moving = true;
    if (edgeSpring.step(dt)) moving = true;

    applyPhysicsToDOM();

    if (moving) {
      physicsRaf = requestAnimationFrame(tickPhysics);
    } else {
      physicsRaf = undefined;
      lastFrameTime = 0;
    }
  };

  const wakePhysics = () => {
    if (physicsRaf !== undefined) return;
    lastFrameTime = performance.now();
    physicsRaf = requestAnimationFrame(tickPhysics);
  };

  /* Center-out liquid wave bloom when the 5 social tiles open into 1:1 squares. */
  const bloomSocialTiles = () => {
    if (quietMotion()) return;
    // Center index 2 (email) leads -> 1 & 3 (+30ms) -> 0 & 4 (+60ms)
    const delays = [60, 30, 0, 30, 60];
    smallEls.forEach((el, i) => {
      if (!el) return;
      el.animate(
        [
          { transform: 'scale(0.955)' },
          { transform: 'scale(1.028)', offset: 0.45, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          { transform: 'scale(0.994)', offset: 0.78, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          { transform: 'scale(1)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        ],
        { duration: 540, delay: delays[i], fill: 'none' },
      );
    });
  };

  /* Sync spring targets whenever step, layout size, or breakpoint changes. */
  $effect(() => {
    const currentStep = step;
    const weights = stackWeights;
    const metrics = rowMetrics;
    const compact = workCompact ? 1 : 0;
    const mob = isMobile;
    const hasSize = colWidth > 0 && sectionHeight > 0;

    if (!hasSize) return;

    const isResizeOnly =
      physicsInitialized && currentStep === prevStep && mob === prevMobile;
    const shouldSnap = !physicsInitialized || isResizeOnly || quietMotion();

    clearStaggers();

    if (shouldSnap) {
      for (let i = 0; i < 3; i++) growSprings[i].snap(weights[i]);
      rowHSpring.snap(metrics.rowHeight);
      rowMaxWSpring.snap(metrics.rowMaxWidth);
      padBottomSpring.snap(metrics.endPad);
      heyCompactSpring.snap(compact);
      taglineCompactSpring.snap(compact);
      physicsInitialized = true;
      prevStep = currentStep;
      prevMobile = mob;
      applyPhysicsToDOM();
      return;
    }

    const dir = currentStep > prevStep ? 1 : -1;
    const enteringEnd = currentStep === LAST_STAGE && prevStep !== LAST_STAGE;
    prevStep = currentStep;
    prevMobile = mob;

    /*
     * Directional liquid cascade: the expanding block launches immediately with
     * a subtle momentum kick while neighboring blocks follow 18-32ms later,
     * creating an organic buoyant wave rather than mechanical lockstep.
     */
    const order = dir > 0 ? [0, 1, 2] : [2, 1, 0];
    order.forEach((idx, rank) => {
      const delay = rank * 22;
      const fire = () => {
        const delta = weights[idx] - growSprings[idx].value;
        growSprings[idx].setTarget(weights[idx]);
        // Gentle buoyant kick in travel direction
        growSprings[idx].impulse(delta * 1.15);
        wakePhysics();
      };
      if (delay === 0) fire();
      else staggerTimers.push(setTimeout(fire, delay));
    });

    rowHSpring.setTarget(metrics.rowHeight);
    rowMaxWSpring.setTarget(metrics.rowMaxWidth);
    padBottomSpring.setTarget(metrics.endPad);
    heyCompactSpring.setTarget(compact);

    // Subtle 24ms typographic follow-through on the tagline behind "hey !!"
    staggerTimers.push(
      setTimeout(() => {
        taglineCompactSpring.setTarget(compact);
        wakePhysics();
      }, 24),
    );

    if (enteringEnd) {
      bloomSocialTiles();
    }

    wakePhysics();

    return () => {
      clearStaggers();
    };
  });

  $effect(() => {
    return () => {
      clearStaggers();
      if (physicsRaf !== undefined) cancelAnimationFrame(physicsRaf);
    };
  });

  /* Continuous overscroll spring impulse (interruptible, additive, 120Hz). */
  const nudgeEdge = (direction: 1 | -1) => {
    if (quietMotion()) return;
    // direction > 0 (scrolling down at bottom) -> negative impulse; < 0 (up at top) -> positive
    const kick = direction > 0 ? -9.5 : 9.5;
    edgeSpring.impulse(kick);
    wakePhysics();
  };

  /* Tactile asymmetric rubber-squeeze on back-to-top click (120Hz sampled). */
  let toTopAnim: Animation | undefined;
  const bounceToTop = () => {
    const el = toTopEl;
    if (!el || quietMotion()) return;

    toTopAnim?.cancel();
    const sX = new Spring(1, { response: 0.28, dampingFraction: 0.62 });
    const sY = new Spring(1, { response: 0.3, dampingFraction: 0.52 });
    sX.snap(0.9);
    sY.snap(0.84);
    sX.setTarget(1);
    sY.setTarget(1);

    const frames: Keyframe[] = [{ transform: 'scale(1, 1)' }, { transform: 'scale(0.9, 0.84)', offset: 0.16, easing: 'cubic-bezier(0.3, 0, 0.45, 1)' }];
    const dt = 1 / 120;
    const sampleCount = 46;
    for (let i = 1; i <= sampleCount; i++) {
      sX.step(dt);
      sY.step(dt);
      frames.push({
        transform: `scale(${sX.value.toFixed(4)}, ${sY.value.toFixed(4)})`,
        offset: 0.16 + (0.84 * i) / sampleCount,
      });
    }
    frames[frames.length - 1] = { transform: 'scale(1, 1)' };

    toTopAnim = el.animate(frames, { duration: 460, fill: 'none' });
  };

  /* Intent-based stage controller (wheel, touch swipe, keyboard). */
  $effect(() => {
    if (!revealed) return;

    return attachStageController({
      initialGuardMs: 850,
      cooldownMs: 360,
      onStep: (delta) => {
        const current = untrack(() => step);
        const next = Math.min(Math.max(0, current + delta), LAST_STAGE);
        if (next !== current) {
          onstep?.(next);
        } else {
          nudgeEdge(delta);
        }
      },
      onJump: (target) => {
        const clamped = Math.min(Math.max(0, target), LAST_STAGE);
        onstep?.(clamped);
      },
    });
  });

  /* Bounded fine-pointer border glow (batched reads -> writes, 120Hz safe). */
  $effect(() => {
    const el = sectionEl;
    if (!revealed || !el) return;
    return attachBorderGlow(el);
  });

  const handleBlockActivate = (index: number) => {
    if (!revealed) return;
    if (index === 0 && workCompact) {
      onstep?.(0);
    } else if (stripFlags[index]) {
      onstep?.(index);
    }
  };

  const handleToTop = () => {
    bounceToTop();
    onstep?.(0);
  };
</script>

<section
  class="blocks"
  class:blocks--in={revealed}
  class:blocks--entered={entered}
  class:blocks--end={isEnd}
  style="
    --rise-ease: {RISE_EASE};
    --hover-ease: {HOVER_EASE};
    --end-ease: {END_EASE};
    --row-gap: {rowMetrics.gap}px;
    --tile-size: {rowMetrics.tileSize}px;
  "
  bind:this={sectionEl}
  aria-label="Selected work and contact"
>
  <div class="column" bind:this={columnEl}>
    <div class="stack">
      {#each STACK_BLOCKS as block, i (block.id)}
        {@const isShort = stripFlags[i]}
        {@const isCompactWork = block.id === 'work' && workCompact}
        {@const isClickable = isShort || isCompactWork}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <article
          class="block block--{block.id}"
          class:block--short={isShort}
          class:block--tiled={!isShort}
          class:block--compact={isCompactWork}
          class:block--clickable={isClickable}
          style="--index: {i}"
          bind:this={blockEls[i]}
          role={isClickable ? 'button' : undefined}
          tabindex={revealed && isClickable ? 0 : undefined}
          aria-label={isClickable
            ? isCompactWork
              ? 'Expand greeting'
              : `Expand ${block.label}`
            : undefined}
          onclick={() => handleBlockActivate(i)}
          onkeydown={(event) => {
            if (isClickable && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              handleBlockActivate(i);
            }
          }}
        >
          {#if block.id === 'work'}
            <span class="block__hey" bind:this={heyEl}>hey !!</span>
            <p class="block__tagline" bind:this={taglineEl}>
              we are an indie design and dev studio
            </p>
          {:else}
            <div class="block__strip-label" class:block__strip-label--visible={isShort}>
              <span class="block__strip-title">{block.label}</span>
            </div>
            <div class="block__content" class:block__content--visible={!isShort} aria-hidden={isShort}>
              <h2 class="block__title">{block.label}</h2>
              <p class="block__body">{block.body}</p>
            </div>
          {/if}
        </article>
      {/each}
    </div>

    <div class="row" class:row--expanded={isEnd} bind:this={rowEl}>
      {#each SOCIAL_LINKS as link, i (link.id)}
        <a
          class="block block--small block--{link.id}"
          style="--index: {i}"
          bind:this={smallEls[i]}
          href={link.href}
          target={link.external ? '_blank' : undefined}
          rel={link.external ? 'noopener noreferrer' : undefined}
          tabindex={revealed ? 0 : -1}
        >
          <span class="block__social-label">{link.label}</span>
        </a>
      {/each}
    </div>
  </div>

  <button
    class="to-top"
    class:to-top--in={isEnd}
    bind:this={toTopEl}
    onclick={handleToTop}
    aria-label="Back to top"
    aria-hidden={!isEnd}
    tabindex={revealed && isEnd ? 0 : -1}
  >
    <svg
      viewBox="0 0 24 24"
      width="1.65rem"
      height="1.65rem"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  </button>

  <div class="end-mark" class:end-mark--in={isEnd} aria-hidden="true">
    <span class="end-mark__name">NAMMADE</span>
    <span class="end-mark__studio">STUDIO</span>
  </div>
</section>

<style>
  .blocks {
    position: relative;
    flex: 1 1 0;
    min-height: 0;
    width: 100%;
    max-width: 87.5rem;
    margin: 0 auto;
    padding: 0.375rem 1.5rem 0.625rem;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .column {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: clamp(0.625rem, 1.35dvh, 1rem);
  }

  .stack {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: clamp(0.625rem, 1.35dvh, 1rem);
  }

  /*
   * Frosted glass blocks.
   *
   * Unified border/glow geometry: .block itself carries NO border so inset: 0
   * on BOTH ::before (1px base border + grain) and ::after (1px cursor glow)
   * occupies the exact same outer box (0,0)-(W,H) with inherited border-radius
   * and corner-shape: squircle. Zero 1px offset, zero circular crescent seam.
   */
  .block {
    --block-border: rgb(255 255 255 / 0.11);

    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    min-height: 0;
    overflow: hidden;

    flex: 1 1 0%;
    padding: clamp(1rem, 2.2dvh, 1.75rem) clamp(1.25rem, 2.5vw, 2rem);
    border: none;
    border-radius: 2.25rem;
    background: transparent;
    backdrop-filter: blur(1.125rem);
    -webkit-backdrop-filter: blur(1.125rem);
    contain: layout style;

    opacity: 0;
    transform: translateY(4.25rem) scale(0.92);
    transition:
      opacity 0.65s ease-out,
      transform 0.9s var(--rise-ease),
      border-radius 0.55s var(--ease-out),
      corner-shape 0.55s var(--ease-out);
    transition-delay: calc(var(--index, 0) * 80ms);
  }

  .blocks:not(.blocks--entered) .block {
    will-change: transform, opacity;
  }

  .blocks--in .block {
    opacity: 1;
    transform: none;
  }

  .blocks--entered .block,
  .blocks--entered .row .block--small {
    transition-delay: 0ms;
  }

  .block--clickable {
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
  }

  .block--clickable:active {
    transform: scale(0.99, 0.965);
    transition: transform 110ms ease-out;
  }

  .block--clickable:focus-visible {
    outline: 0.125rem solid var(--color-neutral-100);
    outline-offset: 0.1875rem;
  }

  /* Base 1px border + pre-baked static grain aligned to the exact outer squircle. */
  .block::before {
    content: '';
    box-sizing: border-box;
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    border-radius: inherit;
    border: 0.0625rem solid var(--block-border);
    background-image: var(--grain-glass, none);
    background-repeat: repeat;
    background-size: 128px 128px;
    background-clip: padding-box;
    transition: border-color 0.25s ease;
  }

  /* Cursor-tracking 1px glow ring aligned pixel-for-pixel with ::before's border. */
  .block::after {
    content: '';
    box-sizing: border-box;
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
    border-radius: inherit;
    padding: 0.0625rem;

    background: radial-gradient(
      22rem circle at var(--mouse-x, -9999px) var(--mouse-y, -9999px),
      rgb(255 255 255 / 0.6),
      rgb(255 255 255 / 0.14) 55%,
      transparent 75%
    );

    -webkit-mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;

    opacity: var(--glow-opacity, 0);
    transition: opacity 0.28s ease-out;
  }

  @supports (background-clip: border-area) {
    .block::after {
      padding: 0;
      border: 0.0625rem solid transparent;
      background-origin: border-box;
      background-clip: border-area;
      -webkit-mask: none;
      mask: none;
    }
  }

  @media (hover: none), (pointer: coarse) {
    .block::after {
      display: none;
    }
  }

  .block--short {
    border-radius: 1.75rem;
  }

  /* Smooth cross-fade between collapsed strip title and expanded editorial card. */
  .block__strip-label {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    padding: 0 clamp(1.5rem, 4vw, 3.5rem);
    pointer-events: none;

    opacity: 0;
    transform: translate3d(0, -6px, 0);
    transition:
      opacity 0.2s ease-out,
      transform 0.32s var(--ease-out);
  }

  .block__strip-label--visible {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    transition:
      opacity 0.28s ease-out 0.14s,
      transform 0.42s var(--ease-out) 0.1s;
  }

  .block__strip-title {
    font-family: var(--font-display);
    font-size: clamp(1.125rem, 2.2vw, 1.5rem);
    font-weight: 300;
    line-height: 1.15;
    color: var(--color-neutral-100);
  }

  .block__content {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;

    opacity: 0;
    transform: translate3d(0, 14px, 0);
    pointer-events: none;
    transition:
      opacity 0.16s ease-out,
      transform 0.24s ease-out;
  }

  .block__content--visible {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    pointer-events: auto;
    transition:
      opacity 0.34s ease-out 0.12s,
      transform 0.52s var(--ease-out) 0.08s;
  }

  .block__title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.125rem, 2.2vw, 1.5rem);
    font-weight: 500;
    line-height: 1.15;
    color: var(--color-neutral-100);
  }

  .block__body {
    max-width: 44ch;
    margin: 0;
    font-size: clamp(0.875rem, 1.4vw, 0.9375rem);
    line-height: 1.55;
    color: var(--color-neutral-400);
  }

  /* Block 1: "hey !!" dead-centered via 120Hz spring transform (GPU-only). */
  .block--work {
    --work-pad: clamp(1.5rem, 5vw, 4.5rem);
    container-type: inline-size;
    contain: inline-size style;
    padding: 0;
  }

  .block__hey {
    position: absolute;
    top: 50%;
    left: 0;
    z-index: 1;
    transform-origin: left center;
    transform: translate3d(calc(50cqi - 50%), -50%, 0) scale(1);

    font-family: var(--font-borel);
    font-size: clamp(3.25rem, 7.2vw, 6rem);
    font-weight: 400;
    line-height: 1;
    color: var(--color-neutral-100);
    white-space: nowrap;
  }

  .block__tagline {
    position: absolute;
    top: 50%;
    left: 0;
    z-index: 1;
    margin: 0;
    width: max-content;
    max-width: calc(100cqi - 2 * var(--work-pad));
    text-align: center;
    transform-origin: left center;
    transform: translate3d(calc(50cqi - 50%), 3.6rem, 0) scale(1);

    font-family: var(--font-display);
    font-size: clamp(0.9375rem, 1.45vw, 1.25rem);
    font-weight: 300;
    line-height: 1.45;
    color: var(--color-neutral-400);
  }

  .block--work.block--compact .block__tagline {
    text-align: left;
  }

  /* Social links row: height & max-width driven directly by 120Hz springs. */
  .row {
    flex: 0 0 auto;
    width: 100%;
    margin-inline: auto;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--row-gap);
  }

  .block--small {
    flex: none;
    height: 100%;
    width: 100%;
    justify-content: center;
    align-items: center;
    padding: 0 0.75rem;
    text-align: center;
    text-decoration: none;
    color: var(--color-neutral-100);
    border-radius: 2.5rem;
    transform: translateY(5rem) scale(0.88);
    transition:
      opacity 0.65s ease-out,
      transform 0.9s var(--rise-ease),
      width 0.55s var(--ease-out),
      height 0.55s var(--ease-out),
      border-radius 0.55s var(--ease-out),
      corner-shape 0.55s var(--ease-out);
    transition-delay: calc(340ms + var(--index, 0) * 60ms);
  }

  .row--expanded .block--small {
    border-radius: 2.25rem;
  }

  .blocks--entered .block--small {
    transition:
      transform 0.42s var(--hover-ease),
      width 0.55s var(--ease-out),
      height 0.55s var(--ease-out),
      border-radius 0.55s var(--ease-out),
      corner-shape 0.55s var(--ease-out);
  }

  .block--small:active {
    transform: scale(0.955, 0.93);
    transition-duration: 100ms;
  }

  .block--small:focus-visible {
    outline: 0.125rem solid var(--color-neutral-100);
    outline-offset: 0.1875rem;
  }

  .block__social-label {
    position: relative;
    z-index: 1;
    font-family: var(--font-display);
    font-size: clamp(0.8125rem, 1.2vw, 0.9375rem);
    font-weight: 500;
    line-height: 1.2;
    white-space: nowrap;
  }

  @media (hover: hover) and (pointer: fine) {
    .blocks--entered .block--small:hover {
      --block-border: rgb(255 255 255 / 0.24);
      transform: translate3d(0, -2px, 0) scale(1.022);
    }

    .blocks--entered .block--small:active {
      transform: scale(0.955, 0.93);
    }

    .block--clickable:hover {
      --block-border: rgb(255 255 255 / 0.22);
    }
  }

  /* Take-to-the-top frosted squircle button. */
  .to-top {
    position: absolute;
    right: 1.5rem;
    bottom: 0.875rem;
    z-index: 5;

    display: grid;
    place-items: center;
    width: clamp(3.25rem, 5.5vw, 5rem);
    height: clamp(3.25rem, 5.5vw, 5rem);
    padding: 0;

    border: 0.0625rem solid rgb(255 255 255 / 0.12);
    border-radius: 1.35rem;
    background: transparent;
    backdrop-filter: blur(1.125rem);
    -webkit-backdrop-filter: blur(1.125rem);
    color: var(--color-neutral-100);
    cursor: pointer;

    opacity: 0;
    transform: translate3d(0, 14px, 0) scale(0.86);
    pointer-events: none;
    transition:
      opacity 0.35s ease-out,
      transform 0.62s var(--end-ease),
      border-color 0.25s ease;
  }

  .to-top--in {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
    pointer-events: auto;
    transition-delay: 220ms;
  }

  .to-top:focus-visible {
    outline: 0.125rem solid var(--color-neutral-100);
    outline-offset: 0.25rem;
  }

  @media (hover: hover) and (pointer: fine) {
    .to-top--in:hover {
      transform: translate3d(0, -2px, 0) scale(1.05);
      border-color: rgb(255 255 255 / 0.28);
      transition-delay: 0ms;
    }
  }

  /* Closing wordmark: buoyant bloom into the reserved bottom space. */
  .end-mark {
    position: absolute;
    left: 50%;
    bottom: 0.5rem;
    z-index: 4;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0;
    pointer-events: none;

    opacity: 0;
    transform: translate3d(-50%, 16px, 0) scale(0.82);
    transition:
      opacity 0.35s ease-out,
      transform 0.68s var(--end-ease);
  }

  .end-mark--in {
    opacity: 1;
    transform: translate3d(-50%, 0, 0) scale(1);
    transition-delay: 110ms;
  }

  .end-mark__name {
    font-family: var(--font-stacked);
    font-size: clamp(2.5rem, 8.5vw, 5rem);
    font-weight: 200;
    line-height: 0.9;
    letter-spacing: -0.07em;
    color: var(--color-neutral-100);
  }

  .end-mark__studio {
    font-family: var(--font-studio);
    font-size: clamp(1rem, 2.5vw, 2.35rem);
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.05em;
    color: var(--color-neutral-100);
  }

  /* Mobile layout (<= 640px) */
  @media (max-width: 640px) {
    .blocks {
      padding: 0.25rem 1rem 0.5rem;
    }

    .column,
    .stack {
      gap: 0.5rem;
    }

    .block {
      border-radius: 1.5rem;
      padding: 1rem 1.25rem;
    }

    .block--short {
      border-radius: 1.75rem;
    }

    .block__strip-label {
      padding: 0 1.5rem;
    }

    .block--work {
      --work-pad: 1.25rem;
      padding: 0;
    }

    .block__hey {
      font-size: clamp(2.65rem, 11vw, 3.5rem);
    }

    .block__tagline {
      font-size: 0.9375rem;
    }

    .row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-content: space-between;
      gap: var(--row-gap);
      max-width: 100%;
    }

    .block--small {
      width: calc((100% - var(--row-gap) * 2) / 3);
      height: calc((100% - var(--row-gap)) / 2);
      border-radius: 1.5rem;
      padding: 0 0.5rem;
    }

    .block--behance,
    .block--x {
      width: calc((100% - var(--row-gap)) / 2);
    }

    .row--expanded .block--small {
      width: var(--tile-size);
      height: var(--tile-size);
      border-radius: 1.5rem;
    }

    .block__social-label {
      font-size: 0.8125rem;
    }

    .to-top {
      right: 1rem;
      bottom: 0.75rem;
      width: 3rem;
      height: 3rem;
      border-radius: 0.9375rem;
    }

    .end-mark {
      bottom: 0.625rem;
    }
  }

  @media (max-height: 500px) {
    .block {
      padding: 0.5rem 1.25rem;
      border-radius: 1.125rem;
    }

    .block--work {
      padding: 0;
    }

    .block__hey {
      font-size: 2rem;
    }

    .block__tagline,
    .block__body {
      font-size: 0.8125rem;
    }

    .end-mark__name {
      font-size: 2rem;
    }

    .end-mark__studio {
      font-size: 0.85rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .block,
    .block__strip-label,
    .block__content,
    .to-top,
    .end-mark {
      transition: none;
      transition-delay: 0ms;
    }

    .block,
    .blocks--in .block {
      opacity: 1;
      transform: none;
    }

    .block::after {
      display: none;
    }
  }
</style>
