<script lang="ts">
  import { LETTERS, measureTracks } from '../lib/wordmark';
  import { springEase } from '../lib/spring';

  let {
    revealed = false,
    last = false,
    onlogo,
  }: { revealed?: boolean; last?: boolean; onlogo?: () => void } = $props();

  const LETTER_DURATION = 0.62;
  const LETTER_STAGGER = 0.055;
  const LETTER_EASE = springEase('cubic-bezier(0.18, 2.05, 0.32, 1)', 0.28);

  let track = $state<Record<number, number>>({});
  let measureHost: HTMLElement | undefined = $state();

  $effect(() => {
    const host = measureHost;
    if (!host) return;

    let cancelled = false;

    const update = () => {
      if (cancelled) return;
      track = measureTracks(host);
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

<header class="nav" class:nav--in={revealed} class:nav--last={last}>
  <nav class="nav__bar" aria-label="Home">
    <a
      class="nav__logo"
      href="#top"
      aria-label="NMMD home"
      tabindex={revealed ? 0 : -1}
      style="
        --letter-duration: {LETTER_DURATION}s;
        --letter-stagger: {LETTER_STAGGER}s;
        --letter-ease: {LETTER_EASE};
        --count: {LETTERS.length};
      "
      onclick={(event) => {
        event.preventDefault();
        onlogo?.();
      }}
    >{#each LETTERS as letter, i (i)}<span
          class="letter"
          class:letter--added={letter.added}
          style="--i: {i}; --track: {track[i] ?? 0}px"
          aria-hidden="true"
        >{letter.char}</span>{/each}</a>

    <span class="measure" aria-hidden="true" bind:this={measureHost}>
      <span class="measure__word">{#each LETTERS as letter, i (i)}<span
            class="measure__letter"
            data-measure={i}
          >{letter.char}</span>{/each}</span>
    </span>
  </nav>
</header>

<style>
  /*
   * Promoted to its own GPU compositor layer (translateZ(0)) with layout
   * containment so logo hover animations never dirty or repaint the frosted
   * backdrop-filter tiles below.
   */
  .nav {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    height: clamp(3.75rem, 9.5dvh, 5.5rem);
    display: grid;
    place-items: center;
    contain: layout style;
    transform: translateZ(0);
    transition: opacity 0.6s var(--ease-out);
  }

  .nav--last {
    opacity: 0.22;
  }

  .nav__bar {
    position: relative;
    display: grid;
    place-items: center;
    padding: 0 1.5rem;
    height: 100%;
  }

  .nav__logo,
  .measure__word {
    font-family: var(--font-stacked);
    font-size: clamp(2.125rem, 5.2dvh, 3.125rem);
    font-weight: 200;
    line-height: 1;
    letter-spacing: -0.05em;
  }

  .nav__logo {
    color: var(--color-neutral-100);
    text-decoration: none;
    white-space: nowrap;
    padding: 0.25rem 0.5rem;

    opacity: 0;
    transform: translateY(-0.75rem);
    transition:
      opacity 0.5s var(--ease-out),
      transform 0.55s var(--ease-out);
  }

  .nav--in .nav__logo {
    opacity: 1;
    transform: none;
  }

  .nav__logo:active {
    transform: scale(0.95, 0.92);
    transition-duration: 110ms;
  }

  .nav__logo:focus-visible {
    outline: 0.125rem solid var(--color-neutral-100);
    outline-offset: 0.25rem;
    border-radius: 0.25rem;
  }

  .nav__logo .letter {
    display: inline-block;
    white-space: pre;
  }

  /*
   * No overflow:hidden — condensed Big Shoulders glyphs naturally overhang
   * their negative-tracked boxes, so clipping cuts off the letters. Instead,
   * closing fades opacity quickly (180ms) before width folds back to 0 so
   * glyphs never collide or get clipped.
   */
  .nav__logo .letter--added {
    width: 0;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.18s ease-out,
      width 0.42s var(--ease-out),
      visibility 0.42s ease-out;
    transition-delay: calc((var(--count) - 1 - var(--i)) * 0.035s);
  }

  .nav__logo:focus-visible .letter--added {
    width: var(--track);
    opacity: 1;
    visibility: visible;
    transition:
      opacity 0.28s ease-out,
      width var(--letter-duration) var(--letter-ease),
      visibility 0s linear;
    transition-delay: calc(var(--i) * var(--letter-stagger));
  }

  @media (hover: hover) and (pointer: fine) {
    .nav__logo:hover .letter--added {
      width: var(--track);
      opacity: 1;
      visibility: visible;
      transition:
        opacity 0.28s ease-out,
        width var(--letter-duration) var(--letter-ease),
        visibility 0s linear;
      transition-delay: calc(var(--i) * var(--letter-stagger));
    }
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
    white-space: nowrap;
  }

  .measure__letter {
    display: inline-block;
  }

  @media (max-height: 500px) {
    .nav {
      height: 2.5rem;
    }

    .nav__logo,
    .measure__word {
      font-size: 1.75rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .nav__logo {
      opacity: 1;
      transform: none;
      transition: none;
    }

    .nav__logo .letter--added {
      transition: none;
    }
  }
</style>
