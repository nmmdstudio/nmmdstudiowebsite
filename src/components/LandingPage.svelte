<script lang="ts">
  import { LETTERS, WORD, measureTracks } from '../lib/wordmark';

  let {
    revealed = false,
    dismissed = false,
    onexit,
  }: { revealed?: boolean; dismissed?: boolean; onexit?: () => void } = $props();

  const EXIT_DURATION = 0.55;
  const LETTER_STAGGER = 0.06;
  const LETTER_DURATION = 0.55;
  const RESOLVE_AFTER = 0.95;

  let entered = $state(false);
  let resolved = $state(false);
  let track = $state<Record<number, number>>({});
  let measured = $state(false);
  let measureHost: HTMLSpanElement | undefined = $state();

  $effect(() => {
    if (!revealed) return;

    const raf = requestAnimationFrame(() => {
      entered = true;
    });

    const timer = setTimeout(() => {
      resolved = true;
    }, RESOLVE_AFTER * 1000);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  });

  $effect(() => {
    if (!dismissed) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = reduced ? 200 : EXIT_DURATION * 1000;

    const timer = setTimeout(() => {
      onexit?.();
    }, ms);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    const host = measureHost;
    if (!host) return;

    let cancelled = false;

    const update = () => {
      if (cancelled) return;
      track = measureTracks(host);
      measured = true;
    };

    const observer = new ResizeObserver(update);

    document.fonts.ready.then(() => {
      if (cancelled) return;
      update();
      observer.observe(host);
    });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  });
</script>

<div
  class="landing fixed inset-0 z-10 flex flex-col items-center justify-center w-full h-svh [height:100dvh] text-center {dismissed
    ? 'opacity-0 pointer-events-none'
    : 'opacity-100'}"
  class:landing--revealed={entered}
  class:landing--resolved={resolved}
  class:landing--out={dismissed}
  style="
    --letter-duration: {LETTER_DURATION}s;
    --letter-stagger: {LETTER_STAGGER}s;
    --exit-duration: {EXIT_DURATION}s;
  "
>
  <span
    class="nmmd block font-stacked text-[clamp(3.5rem,11vw,5.5rem)] font-extralight leading-[0.9] tracking-[-0.07em] whitespace-nowrap text-neutral-100 [transition:opacity_0.65s_var(--ease-out),transform_0.65s_var(--ease-out)] motion-reduce:opacity-100 motion-reduce:[transform:none] motion-reduce:transition-none {entered
      ? 'opacity-100 [transform:none]'
      : 'opacity-0 [transform:translateY(0.4em)]'}"
    aria-label={WORD}
  >{#each LETTERS as letter, i (i)}<span
        class="letter inline-block whitespace-pre"
        class:letter--added={letter.added}
        class:letter--measured={measured}
        style="--i: {i}; --track: {track[i] ?? 0}px"
        aria-hidden="true"
      >{letter.char}</span>{/each}</span>
  <span
    class="studio block font-studio text-[clamp(1.25rem,3.2vw,2.8125rem)] font-bold leading-none tracking-[-0.05em] text-neutral-100 [transition:opacity_0.65s_var(--ease-out),transform_0.65s_var(--ease-out)] motion-reduce:opacity-100 motion-reduce:[transform:none] motion-reduce:transition-none {entered
      ? 'opacity-100 [transform:none]'
      : 'opacity-0 [transform:translateY(0.4em)]'}"
    aria-hidden="true"
  >STUDIO</span>

  <span
    class="measure absolute top-0 left-0 invisible pointer-events-none"
    aria-hidden="true"
    bind:this={measureHost}
  >
    <span
      class="measure__word block font-stacked text-[clamp(3.5rem,11vw,5.5rem)] font-extralight leading-[0.9] tracking-[-0.07em] whitespace-nowrap"
    >{#each LETTERS as letter, i (i)}<span
          class="measure__letter inline-block"
          data-measure={i}
        >{letter.char}</span>{/each}</span>
  </span>
</div>

<style>
  .landing {
    transition: opacity var(--exit-duration) var(--ease-out);
  }

  .landing:not(.landing--resolved) .letter--added:not(.letter--measured) {
    display: none;
  }

  .landing:not(.landing--resolved) .letter--added.letter--measured {
    opacity: 0;
    width: 0;
  }

  .landing--resolved .letter--added {
    opacity: 1;
    width: var(--track);
    transition:
      opacity var(--letter-duration) var(--ease-out),
      width var(--letter-duration) var(--ease-out);
    transition-delay: calc(var(--i) * var(--letter-stagger));
  }

  .landing--revealed .nmmd {
    transition-delay: 0.12s;
  }

  .landing--revealed .studio {
    transition-delay: 0.25s;
  }

  @media (prefers-reduced-motion: reduce) {
    .landing:not(.landing--resolved) .letter--added.letter--measured {
      opacity: 1;
      width: var(--track);
    }

    .landing--resolved .letter--added {
      transition: none;
    }

    .landing--out {
      transition: opacity 0.2s linear;
    }
  }
</style>
