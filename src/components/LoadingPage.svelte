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
  class="loader fixed inset-0 z-15 grid place-items-center overflow-hidden [transition:opacity_var(--fade)_var(--ease-out)] {dismissed
    ? 'opacity-0 pointer-events-none'
    : 'opacity-100'}"
  class:loader--out={dismissed}
  style="--fade: {FADE}s"
  role="img"
  aria-label={TEXT}
  aria-hidden={dismissed}
>
  {#each CLONES as clone, i (i)}
    <span
      class="clone [grid-area:1/1] font-display text-[clamp(2.5rem,13vw,5.625rem)] font-normal leading-none tracking-[-0.02em] text-neutral-100 whitespace-nowrap {clone.dir ===
        'up' || clone.dir === 'down'
        ? 'opacity-0 will-change-[transform,opacity] motion-reduce:hidden'
        : ''}"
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
          class="letter-mask inline-block overflow-hidden align-bottom [padding:0.16em_0.08em_0.1em] [margin:-0.16em_-0.08em_-0.1em]"
          style="--letter-delay: {n * LETTER_STAGGER}s"
        ><span class="letter inline-block">{letter}</span></span>{/each}{:else}{TEXT}{/if}</span>
  {/each}
</div>

<style>
  /*
   * Reduced motion: the letter cascade only animates when the user allows it.
   * With `prefers-reduced-motion: reduce` no animation is declared at all, so
   * the letters simply render in their final state.
   */
  @media (prefers-reduced-motion: no-preference) {
    .letter {
      animation: letter-in var(--letter-duration) cubic-bezier(0.16, 1, 0.3, 1) both;
      animation-delay: var(--letter-delay);
    }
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
    animation:
      drift var(--duration) cubic-bezier(0.68, -0.6, 0.32, 1.55) var(--delay) var(--cycles) both,
      reveal var(--reveal) ease-out var(--delay) both;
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
</style>
