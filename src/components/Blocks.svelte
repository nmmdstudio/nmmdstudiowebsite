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

  /* Extra-bouncy 140-sample 120Hz spring curves. */
  const RISE_EASE = springEase('cubic-bezier(0.28, 1.85, 0.52, 1)', 0.4);
  const HOVER_EASE = springEase('cubic-bezier(0.28, 1.95, 0.45, 1)', 0.36);
  const END_EASE = springEase('cubic-bezier(0.18, 2.05, 0.32, 1)', 0.28);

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
      const endPad = Math.round(Math.min(Math.max(h * 0.135, 96), 116));
      const availEndH = Math.max(220, h - endPad - 12);
      const naturalSquare = (w - gap * 2 - 1) / 3;
      const maxSquare = Math.max(56, (availEndH * 0.43 - gap) / 2);
      const tileSize = Math.floor(Math.min(naturalSquare, maxSquare));
      // Minimum 96px -> (96 - 8) / 2 = 44px Apple HIG touch target on iPhone SE
      const stripH = Math.round(Math.min(Math.max(h * 0.145, 96), 108));
      const expandedH = tileSize * 2 + gap;
      return {
        gap,
        tileSize,
        stripH,
        rowHeight: isEnd ? expandedH : stripH,
        rowMaxWidth: w,
        endPad: isEnd ? endPad : 8,
      };
    }

    const isShortLandscape = h <= 460;
    const gap = isShortLandscape ? 10 : w >= 1000 ? 18 : 12;
    const endPad = isShortLandscape
      ? Math.round(Math.min(Math.max(h * 0.19, 54), 68))
      : Math.round(Math.min(Math.max(h * 0.17, 130), 166));
    const availEndH = Math.max(120, h - endPad - 12);
    const naturalSquare = (w - gap * 4) / 5;
    const maxSquare = isShortLandscape
      ? Math.max(46, availEndH * 0.34)
      : Math.max(56, availEndH * 0.42);
    const tileSize = Math.floor(Math.min(naturalSquare, maxSquare));
    const stripH = isShortLandscape
      ? Math.round(Math.min(Math.max(h * 0.12, 36), 44))
      : Math.round(Math.min(Math.max(h * 0.088, 44), 68));

    return {
      gap,
      tileSize,
      stripH,
      rowHeight: isEnd ? tileSize : stripH,
      rowMaxWidth: isEnd ? tileSize * 5 + gap * 4 : w,
      endPad: isEnd ? endPad : 10,
    };
  });

  /* ── Unified 120Hz Real-Time Spring Physics Engine (5x bouncier!) ──────── */
  const LAYOUT_SPRING = { response: 0.52, dampingFraction: 0.48 };
  const ROW_SPRING = { response: 0.54, dampingFraction: 0.46 };
  const PAD_SPRING = { response: 0.54, dampingFraction: 0.54 };
  const BUBBLE_SPRING = { response: 0.44, dampingFraction: 0.4 };
  const TILE_PULSE_SPRING = { response: 0.42, dampingFraction: 0.38 };
  const HEY_SPRING = { response: 0.5, dampingFraction: 0.48 };
  const TAGLINE_SPRING = { response: 0.58, dampingFraction: 0.46 };
  const EDGE_SPRING = { response: 0.42, dampingFraction: 0.38 };

  const growSprings = [
    new Spring(DESKTOP_STACK_WEIGHTS[0][0], LAYOUT_SPRING),
    new Spring(DESKTOP_STACK_WEIGHTS[0][1], LAYOUT_SPRING),
    new Spring(DESKTOP_STACK_WEIGHTS[0][2], LAYOUT_SPRING),
  ];
  // Per-block elastic bubble squash/stretch pulse (0 = rest, >0 = squish, <0 = stretch)
  const bubbleSprings = [
    new Spring(0, BUBBLE_SPRING),
    new Spring(0, BUBBLE_SPRING),
    new Spring(0, BUBBLE_SPRING),
  ];
  // Per-tile continuous liquid scale pulse (always starts at 0 => scale 1, zero frame-0 snap!)
  const tilePulseSprings = [
    new Spring(0, TILE_PULSE_SPRING),
    new Spring(0, TILE_PULSE_SPRING),
    new Spring(0, TILE_PULSE_SPRING),
    new Spring(0, TILE_PULSE_SPRING),
    new Spring(0, TILE_PULSE_SPRING),
  ];
  const rowHSpring = new Spring(64, ROW_SPRING);
  const rowMaxWSpring = new Spring(1200, ROW_SPRING);
  // Mobile unified 0 -> 1 expansion spring (locks tile w/h + row height on every single frame)
  const mobileExpandSpring = new Spring(0, ROW_SPRING);
  const padBottomSpring = new Spring(10, PAD_SPRING);
  // 0 = centered full hero, 1 = compact left-aligned hero (coupled with elastic follow-through)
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
    // 1. Stack block flex-grow weights + per-block volume-preserving bubble squish/stretch
    for (let i = 0; i < 3; i++) {
      const el = blockEls[i];
      if (!el) continue;
      el.style.flexGrow = Math.max(6, growSprings[i].value).toFixed(3);

      const b = bubbleSprings[i].value;
      if (entered) {
        if (Math.abs(b) < 0.0006 && Math.abs(bubbleSprings[i].velocity) < 0.0006) {
          if (el.style.transform) el.style.transform = '';
        } else {
          const sx = 1 + b * 0.022;
          const sy = 1 - b * 0.048;
          el.style.transform = `scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;
        }
      }
    }

    // 2. Section bottom padding (reserves room for closing wordmark smoothly)
    if (sectionEl) {
      sectionEl.style.paddingBottom = `${Math.max(4, padBottomSpring.value).toFixed(2)}px`;
    }

    // 3. Social row & 5 social tiles — unified 120Hz geometry + zero-snap elastic bubble pulse
    const mob = isMobile;
    if (rowEl) {
      if (mob) {
        const t = mobileExpandSpring.value;
        // Clamp width progress strictly to [0, 1] and floor max widths by 1px safety margin
        // so bouncy spring overshoot (t < 0 or t > 1) can NEVER wrap tiles onto a 3rd row!
        const tW = Math.min(Math.max(t, 0), 1);
        const gap = rowMetrics.gap;
        const w = colWidth || 358;
        const pillH = (rowMetrics.stripH - gap) / 2;
        const maxW3 = Math.floor((w - gap * 2 - 1) / 3);
        const maxW2 = Math.floor((w - gap - 1) / 2);
        const sq = Math.min(rowMetrics.tileSize, maxW3);

        const curH = Math.max(36, pillH + (sq - pillH) * t);
        const curW3 = Math.min(maxW3, Math.max(48, maxW3 + (sq - maxW3) * tW));
        const curW2 = Math.min(maxW2, Math.max(48, maxW2 + (sq - maxW2) * tW));

        const rowW = Math.min(w, Math.ceil(Math.max(curW3 * 3 + gap * 2, curW2 * 2 + gap)) + 2);
        rowEl.style.height = `${(curH * 2 + gap).toFixed(2)}px`;
        rowEl.style.maxWidth = `${rowW}px`;

        for (let i = 0; i < 5; i++) {
          const tile = smallEls[i];
          if (!tile) continue;
          const tw = i < 3 ? curW3 : curW2;
          tile.style.width = `${tw.toFixed(2)}px`;
          tile.style.height = `${curH.toFixed(2)}px`;
        }
      } else {
        rowEl.style.height = `${Math.max(36, rowHSpring.value).toFixed(2)}px`;
        rowEl.style.maxWidth = `${Math.max(180, rowMaxWSpring.value).toFixed(2)}px`;
        for (let i = 0; i < 5; i++) {
          const tile = smallEls[i];
          if (!tile) continue;
          if (tile.style.width) tile.style.width = '';
          if (tile.style.height) tile.style.height = '';
        }
      }
    }

    // Per-tile continuous elastic pulse (suppress CSS transform transition while spring owns transform; restore at rest for hover!)
    if (entered) {
      for (let i = 0; i < 5; i++) {
        const tile = smallEls[i];
        if (!tile) continue;
        const p = tilePulseSprings[i].value;
        if (Math.abs(p) < 0.0006 && Math.abs(tilePulseSprings[i].velocity) < 0.0006) {
          if (tile.style.transform) tile.style.transform = '';
          if (tile.style.transition) tile.style.transition = '';
        } else {
          // Volume-preserving bubble bounce: p > 0 stretches vertically & lifts slightly
          const sx = 1 - p * 0.028;
          const sy = 1 + p * 0.056;
          const ty = -p * 4;
          tile.style.transition = 'border-radius 0.52s var(--ease-out), corner-shape 0.52s var(--ease-out)';
          tile.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;
        }
      }
    }

    // 4. Block 1 "hey !!" + tagline — 100% GPU transform interpolation with follow-through
    const landscape = sectionHeight > 0 && sectionHeight <= 460;
    const shortMobile = mob && sectionHeight > 0 && sectionHeight <= 580;
    const workPad = mob ? 20 : Math.min(Math.max((colWidth || 1200) * 0.05, 24), 72);
    const compactScale = landscape ? 0.56 : mob ? 0.56 : 0.52;
    const tagYFull = landscape
      ? 17
      : shortMobile
        ? 31
        : mob
          ? 38
          : Math.min(Math.max((colWidth || 1200) * 0.044, 46), 62);
    const tagYCompact = landscape ? 4 : mob ? 14 : 18;
    const heyYCompactPct = landscape ? -76 : -68;

    if (heyEl) {
      const t = heyCompactSpring.value;
      const scale = 1 + (compactScale - 1) * t;
      const yPct = -50 + (heyYCompactPct - -50) * t;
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
        const mag = Math.min(Math.abs(e), 1.45);
        const sign = e >= 0 ? 1 : -1;
        const translateY = sign * mag * 16;
        const scaleY = 1 - mag * 0.068;
        const scaleX = 1 + mag * 0.032;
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
      if (bubbleSprings[i].step(dt)) moving = true;
    }
    for (let i = 0; i < 5; i++) {
      if (tilePulseSprings[i].step(dt)) moving = true;
    }
    if (rowHSpring.step(dt)) moving = true;
    if (rowMaxWSpring.step(dt)) moving = true;
    if (mobileExpandSpring.step(dt)) moving = true;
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

  /* Zero-snap center-out 120Hz velocity wave across the 5 social tiles. */
  const pulseSocialTiles = (expanding: boolean) => {
    if (quietMotion()) return;
    // Expanding: center (email) leads -> 1 & 3 (+24ms) -> 0 & 4 (+48ms)
    // Collapsing: outer leads -> inner (+20ms) -> center (+40ms)
    const delays = expanding ? [48, 24, 0, 24, 48] : [0, 20, 40, 20, 0];
    const kick = expanding ? 10.5 : -7.5;
    delays.forEach((delay, i) => {
      const fire = () => {
        tilePulseSprings[i].impulse(kick);
        wakePhysics();
      };
      if (delay === 0) fire();
      else staggerTimers.push(setTimeout(fire, delay));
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
      for (let i = 0; i < 3; i++) {
        growSprings[i].snap(weights[i]);
        bubbleSprings[i].snap(0);
      }
      for (let i = 0; i < 5; i++) tilePulseSprings[i].snap(0);
      rowHSpring.snap(metrics.rowHeight);
      rowMaxWSpring.snap(metrics.rowMaxWidth);
      mobileExpandSpring.snap(currentStep === LAST_STAGE ? 1 : 0);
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
    const leavingEnd = currentStep !== LAST_STAGE && prevStep === LAST_STAGE;
    prevStep = currentStep;
    prevMobile = mob;

    /*
     * Directional liquid cascade: the expanding block launches immediately with
     * a subtle momentum kick while neighboring blocks follow 26ms later,
     * creating an organic buoyant wave rather than mechanical lockstep.
     */
    const order = dir > 0 ? [0, 1, 2] : [2, 1, 0];
    order.forEach((idx, rank) => {
      const delay = rank * 26;
      const fire = () => {
        const delta = weights[idx] - growSprings[idx].value;
        growSprings[idx].setTarget(weights[idx]);
        // Strong buoyant kick + volume-preserving bubble squish/stretch
        growSprings[idx].impulse(delta * 2.1);
        if (Math.abs(delta) > 4) {
          bubbleSprings[idx].impulse(Math.sign(delta) * -9.5);
        }
        wakePhysics();
      };
      if (delay === 0) fire();
      else staggerTimers.push(setTimeout(fire, delay));
    });

    const rowDelta = metrics.rowHeight - rowHSpring.value;
    rowHSpring.setTarget(metrics.rowHeight);
    if (rowDelta > 8) {
      // Buoyant kick on expansion only (collapse bounces cleanly without slamming the floor)
      rowHSpring.impulse(rowDelta * 0.75);
    }
    rowMaxWSpring.setTarget(metrics.rowMaxWidth);
    mobileExpandSpring.setTarget(currentStep === LAST_STAGE ? 1 : 0);
    if (enteringEnd) {
      mobileExpandSpring.impulse(0.75);
    }
    padBottomSpring.setTarget(metrics.endPad);
    heyCompactSpring.setTarget(compact);

    // Playful 32ms elastic follow-through on the tagline behind "hey !!"
    staggerTimers.push(
      setTimeout(() => {
        taglineCompactSpring.setTarget(compact);
        wakePhysics();
      }, 32),
    );

    if (enteringEnd) {
      pulseSocialTiles(true);
    } else if (leavingEnd) {
      pulseSocialTiles(false);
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
    const kick = direction > 0 ? -16.5 : 16.5;
    edgeSpring.impulse(kick);
    wakePhysics();
  };

  /* Juicy asymmetric rubber-squeeze on back-to-top click (120Hz sampled). */
  let toTopAnim: Animation | undefined;
  const bounceToTop = () => {
    const el = toTopEl;
    if (!el || quietMotion()) return;

    toTopAnim?.cancel();
    const sX = new Spring(1, { response: 0.34, dampingFraction: 0.42 });
    const sY = new Spring(1, { response: 0.36, dampingFraction: 0.36 });
    sX.snap(0.84);
    sY.snap(0.74);
    sX.setTarget(1);
    sY.setTarget(1);

    const frames: { transform: string; offset?: number; easing?: string }[] = [
      { transform: 'scale(1, 1)' },
      { transform: 'scale(0.84, 0.74)', offset: 0.14, easing: 'cubic-bezier(0.3, 0, 0.45, 1)' },
    ];
    const dt = 1 / 120;
    const sampleCount = 72;
    for (let i = 1; i <= sampleCount; i++) {
      sX.step(dt);
      sY.step(dt);
      frames.push({
        transform: `scale(${sX.value.toFixed(4)}, ${sY.value.toFixed(4)})`,
        offset: 0.14 + (0.86 * i) / sampleCount,
      });
    }
    frames[frames.length - 1] = { transform: 'scale(1, 1)' };

    toTopAnim = el.animate(frames, { duration: 640, fill: 'none' });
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

  .blocks--entered .block {
    transition:
      border-radius 0.52s var(--ease-out),
      corner-shape 0.52s var(--ease-out);
    transition-delay: 0ms;
  }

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
      border-radius 0.52s var(--ease-out),
      corner-shape 0.52s var(--ease-out);
    transition-delay: calc(340ms + var(--index, 0) * 60ms);
  }

  .row--expanded .block--small {
    border-radius: 2.25rem;
  }

  .blocks--entered .block--small {
    transition:
      transform 0.42s var(--hover-ease),
      border-radius 0.52s var(--ease-out),
      corner-shape 0.52s var(--ease-out);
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
      --block-border: rgb(255 255 255 / 0.26);
      transform: translate3d(0, -4px, 0) scale(1.045);
    }

    .blocks--entered .block--small:active {
      transform: scale(0.92, 0.88);
    }

    .block--clickable:hover {
      --block-border: rgb(255 255 255 / 0.24);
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
    transform: translate3d(0, 20px, 0) scale(0.72);
    pointer-events: none;
    transition:
      opacity 0.35s ease-out,
      transform 0.72s var(--end-ease),
      border-color 0.25s ease;
  }

  .to-top--in {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
    pointer-events: auto;
    transition-delay: 200ms;
  }

  .to-top:focus-visible {
    outline: 0.125rem solid var(--color-neutral-100);
    outline-offset: 0.25rem;
  }

  @media (hover: hover) and (pointer: fine) {
    .to-top--in:hover {
      transform: translate3d(0, -4px, 0) scale(1.09);
      border-color: rgb(255 255 255 / 0.28);
      transition-delay: 0ms;
    }
  }

  /* Closing wordmark: big joyful bubble pop into the reserved bottom space. */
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
    transform: translate3d(-50%, 24px, 0) scale(0.64);
    transition:
      opacity 0.35s ease-out,
      transform 0.78s var(--end-ease);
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
      align-content: flex-start;
      gap: var(--row-gap);
      max-width: 100%;
    }

    .block--small {
      flex: 0 0 auto;
      width: calc((100% - var(--row-gap) * 2 - 1px) / 3);
      height: calc((100% - var(--row-gap)) / 2);
      border-radius: 1.5rem;
      padding: 0 0.5rem;
    }

    .block--behance,
    .block--x {
      width: calc((100% - var(--row-gap) - 1px) / 2);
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
    .blocks {
      padding-top: 0.25rem;
    }

    .column,
    .stack {
      gap: 0.375rem;
    }

    .block {
      padding: 0.375rem 1rem;
      border-radius: 1.125rem;
    }

    .block--work {
      padding: 0;
    }

    .block__hey {
      font-size: 1.65rem;
    }

    .block__strip-title,
    .block__title {
      font-size: 1rem;
    }

    .block__content {
      gap: 0.15rem;
    }

    .block__tagline,
    .block__body {
      font-size: 0.75rem;
      line-height: 1.25;
    }

    .end-mark {
      bottom: 0.25rem;
    }

    .end-mark__name {
      font-size: 1.85rem;
    }

    .end-mark__studio {
      font-size: 0.8rem;
    }

    .to-top {
      bottom: 0.35rem;
      width: 2.65rem;
      height: 2.65rem;
      border-radius: 0.85rem;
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
