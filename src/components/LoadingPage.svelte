<script lang="ts">
  import { onDestroy, onMount } from 'svelte';

  const TEXT = 'welcome';
  const LETTERS = TEXT.split('');

  const DURATION = 4.8;
  const STEP = 0.75;

  const CLONES = [
    { depth: 0, dir: 'center' as const },
    { depth: 1, dir: 'up' as const },
    { depth: 2, dir: 'up' as const },
    { depth: 3, dir: 'up' as const },
    { depth: 1, dir: 'down' as const },
    { depth: 2, dir: 'down' as const },
    { depth: 3, dir: 'down' as const },
  ] as const;

  const LETTER_DURATION = 0.7;
  const LETTER_STAGGER = 0.07;
  const INTRO = LETTER_DURATION + LETTER_STAGGER * (LETTERS.length - 1);
  const MOVER_STAGGER = 0.06;
  const REVEAL_DURATION = 0.4;
  const CYCLES = 1;
  const LAST_MOVER_DELAY = MOVER_STAGGER * (CLONES.length - 1);
  const DISMISS_AFTER = INTRO + LAST_MOVER_DELAY + DURATION * CYCLES + REVEAL_DURATION;
  const FADE = 0.5;

  let { oncomplete, skipped = false }: { oncomplete?: () => void; skipped?: boolean } = $props();

  let dismissed = $state(false);
  let timers: ReturnType<typeof setTimeout>[] = [];
  let finished = false;

  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  const dismiss = (immediate = false) => {
    if (finished) return;
    finished = true;
    clearTimers();
    dismissed = true;

    if (immediate) {
      oncomplete?.();
      return;
    }

    timers.push(
      setTimeout(() => {
        oncomplete?.();
      }, FADE * 1000),
    );
  };

  $effect(() => {
    if (skipped) dismiss(true);
  });

  onMount(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const waitMs = reduced ? 1200 : DISMISS_AFTER * 1000;

    timers.push(
      setTimeout(() => {
        dismiss();
      }, waitMs),
    );
  });

  onDestroy(clearTimers);
</script>

<div
  class="loader"
  class:loader--out={dismissed}
  style="--fade: {FADE}s"
  role="img"
  aria-label={TEXT}
  aria-hidden={dismissed}
>
  {#each CLONES as clone, i (i)}
    <span
      class="clone"
      class:clone--center={clone.dir === 'center'}
      class:clone--up={clone.dir === 'up'}
      class:clone--down={clone.dir === 'down'}
      style="
        --travel: {(clone.dir === 'up' ? -1 : 1) * clone.depth * STEP}rem;
        --duration: {DURATION}s;
        --delay: {INTRO + i * MOVER_STAGGER}s;
        --reveal: {REVEAL_DURATION}s;
        --cycles: {CYCLES};
        --letter-duration: {LETTER_DURATION}s;
      "
      aria-hidden="true"
    >{#if clone.dir === 'center'}{#each LETTERS as letter, n (n)}<span
          class="letter-mask"
          style="--letter-delay: {n * LETTER_STAGGER}s"
        ><span class="letter">{letter}</span></span>{/each}{:else}{TEXT}{/if}</span>
  {/each}
</div>

<style>
  .loader {
    position: fixed;
    inset: 0;
    z-index: 15;
    display: grid;
    place-items: center;
    overflow: hidden;

    opacity: 1;
    transition: opacity var(--fade) var(--ease-out);
  }

  .loader--out {
    opacity: 0;
    pointer-events: none;
  }

  .clone {
    grid-area: 1 / 1;
    font-family: var(--font-display);
    font-size: clamp(2.5rem, 13vw, 5.625rem);
    font-weight: 400;
    line-height: 1;
    letter-spacing: -0.02em;
    color: var(--color-neutral-100);
    white-space: nowrap;
  }

  .letter-mask {
    display: inline-block;
    overflow: hidden;
    vertical-align: bottom;
    padding: 0.16em 0.08em 0.1em;
    margin: -0.16em -0.08em -0.1em;
  }

  .letter {
    display: inline-block;
    animation: letter-in var(--letter-duration) cubic-bezier(0.16, 1, 0.3, 1) both;
    animation-delay: var(--letter-delay);
  }

  @keyframes letter-in {
    from {
      opacity: 0.35;
      transform: translateY(100%);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .clone--up,
  .clone--down {
    opacity: 0;
    animation:
      drift var(--duration) cubic-bezier(0.68, -0.6, 0.32, 1.55) var(--delay) var(--cycles) both,
      reveal var(--reveal) ease-out var(--delay) both;
    will-change: transform, opacity;
  }

  @keyframes reveal {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes drift {
    0%,
    15% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(var(--travel));
    }
    85%,
    100% {
      transform: translateY(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .letter {
      animation: none;
    }

    .clone--up,
    .clone--down {
      display: none;
    }
  }
</style>
