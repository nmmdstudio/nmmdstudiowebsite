<script lang="ts">
  import { LETTERS, measureTracks } from '../lib/wordmark';
  import { springEase } from '../lib/spring';

  let {
    revealed = false,
    last = false,
    onlogo,
  }: { revealed?: boolean; last?: boolean; onlogo?: () => void } = $props();

  const LETTER_DURATION = 0.6;
  const LETTER_STAGGER = 0.06;
  const LETTER_EASE = springEase('cubic-bezier(0.22, 1.75, 0.36, 1)', 0.34);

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

<!--
  Promoted to its own GPU compositor layer ([transform:translateZ(0)]) with
  layout containment so logo hover animations never dirty or repaint the frosted
  backdrop-filter tiles below.
-->
<header
  class="nav relative z-[2] flex-none grid place-items-center h-[clamp(3.75rem,9.5dvh,5.5rem)] [@media(max-height:500px)]:h-[2.5rem] [contain:layout_style] [transform:translateZ(0)] transition-opacity duration-[600ms] ease-[var(--ease-out)] {last
    ? 'opacity-[0.22]'
    : 'opacity-100'}"
  class:nav--in={revealed}
  class:nav--last={last}
>
  <nav class="nav__bar relative grid place-items-center px-6 h-full" aria-label="Home">
    <!--
      No overflow:hidden on .letter--added — condensed Big Shoulders glyphs
      naturally overhang their negative-tracked boxes, so clipping cuts them
      off. Instead, closing fades opacity quickly (180ms) before width folds
      back to 0 so glyphs never collide or get clipped.
    -->
    <a
      class="nav__logo font-stacked text-[clamp(2.125rem,5.2dvh,3.125rem)] [@media(max-height:500px)]:text-[1.75rem] font-extralight leading-none tracking-[-0.05em] text-neutral-100 no-underline whitespace-nowrap py-1 px-2 [transition:opacity_0.5s_var(--ease-out),transform_0.55s_var(--ease-out)] focus-visible:[outline:0.125rem_solid_var(--color-neutral-100)] focus-visible:[outline-offset:0.25rem] focus-visible:rounded active:[transform:scale(0.95,0.92)] active:duration-[110ms] motion-reduce:[transform:none] motion-reduce:transition-none {revealed
        ? 'opacity-100 [transform:none]'
        : 'opacity-0 pointer-events-none [transform:translateY(-0.75rem)]'}"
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
          class="letter inline-block whitespace-pre"
          class:letter--added={letter.added}
          style="--i: {i}; --track: {track[i] ?? 0}px"
          aria-hidden="true"
        >{letter.char}</span>{/each}</a>

    <span
      class="measure absolute top-0 left-0 invisible pointer-events-none"
      aria-hidden="true"
      bind:this={measureHost}
    >
      <span
        class="measure__word block whitespace-nowrap font-stacked text-[clamp(2.125rem,5.2dvh,3.125rem)] [@media(max-height:500px)]:text-[1.75rem] font-extralight leading-none tracking-[-0.05em]"
      >{#each LETTERS as letter, i (i)}<span
            class="measure__letter inline-block"
            data-measure={i}
          >{letter.char}</span>{/each}</span>
    </span>
  </nav>
</header>

<style>
  .nav__logo .letter--added {
    width: 0;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.22s ease-out,
      width var(--letter-duration) var(--letter-ease),
      visibility var(--letter-duration) linear;
    transition-delay: calc((var(--count) - 1 - var(--i)) * var(--letter-stagger));
  }

  .nav__logo:focus-visible .letter--added {
    width: var(--track);
    opacity: 1;
    visibility: visible;
    transition:
      opacity 0.32s ease-out,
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
        opacity 0.32s ease-out,
        width var(--letter-duration) var(--letter-ease),
        visibility 0s linear;
      transition-delay: calc(var(--i) * var(--letter-stagger));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .nav__logo .letter--added {
      transition: none;
    }
  }
</style>
