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
  class="landing"
  class:landing--revealed={entered}
  class:landing--resolved={resolved}
  class:landing--out={dismissed}
  style="
    --letter-duration: {LETTER_DURATION}s;
    --letter-stagger: {LETTER_STAGGER}s;
    --exit-duration: {EXIT_DURATION}s;
  "
>
  <span class="nmmd" aria-label={WORD}>{#each LETTERS as letter, i (i)}<span
        class="letter"
        class:letter--added={letter.added}
        class:letter--measured={measured}
        style="--i: {i}; --track: {track[i] ?? 0}px"
        aria-hidden="true"
      >{letter.char}</span>{/each}</span>
  <span class="studio" aria-hidden="true">STUDIO</span>

  <span class="measure" aria-hidden="true" bind:this={measureHost}>
    <span class="measure__word">{#each LETTERS as letter, i (i)}<span
          class="measure__letter"
          data-measure={i}
        >{letter.char}</span>{/each}</span>
  </span>
</div>

<style>
  .landing {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100svh;
    height: 100dvh;
    text-align: center;
    opacity: 1;
    transition: opacity var(--exit-duration) var(--ease-out);
  }

  .nmmd,
  .studio {
    display: block;
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-neutral-100);
    opacity: 0;
    transform: translateY(0.4em);
    transition:
      opacity 0.65s var(--ease-out),
      transform 0.65s var(--ease-out);
  }

  .nmmd {
    font-family: var(--font-stacked);
    font-size: clamp(3.5rem, 11vw, 5.5rem);
    font-weight: 200;
    line-height: 0.9;
    letter-spacing: -0.07em;
    white-space: nowrap;
  }

  .letter {
    display: inline-block;
    white-space: pre;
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

  .measure {
    position: absolute;
    top: 0;
    left: 0;
    visibility: hidden;
    pointer-events: none;
  }

  .measure__word {
    display: block;
    font-family: var(--font-stacked);
    font-size: clamp(3.5rem, 11vw, 5.5rem);
    font-weight: 200;
    line-height: 0.9;
    letter-spacing: -0.07em;
    white-space: nowrap;
  }

  .measure__letter {
    display: inline-block;
  }

  .studio {
    font-family: var(--font-studio);
    font-size: clamp(1.25rem, 3.2vw, 2.8125rem);
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.05em;
  }

  .landing--revealed .nmmd {
    opacity: 1;
    transform: none;
    transition-delay: 0.12s;
  }

  .landing--revealed .studio {
    opacity: 1;
    transform: none;
    transition-delay: 0.25s;
  }

  .landing--out {
    opacity: 0;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .nmmd,
    .studio {
      opacity: 1;
      transform: none;
      transition: none;
    }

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
