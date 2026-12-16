<script lang="ts">
  import LoadingPage from './components/LoadingPage.svelte';
  import LandingPage from './components/LandingPage.svelte';
  import Navbar from './components/Navbar.svelte';
  import Blocks from './components/Blocks.svelte';
  import Footer from './components/Footer.svelte';
  import ColorWash from './components/ColorWash.svelte';
  import { LAST_STAGE, isMeaningfulKey } from './lib/stages';

  type Stage = 'loading' | 'landing' | 'leaving' | 'home';

  const SKIP_AFTER = 1.4;
  const LANDING_SETTLE = 2.6;

  let stage = $state<Stage>('loading');
  let canSkip = $state(false);
  let loaderSkipped = $state(false);
  let canLeave = $state(false);
  let step = $state(0);

  // Arm loader skip once the welcome letter cascade has settled.
  $effect(() => {
    if (stage !== 'loading') return;
    const timer = setTimeout(() => {
      canSkip = true;
    }, SKIP_AFTER * 1000);
    return () => clearTimeout(timer);
  });

  // Listen for input to skip loader -> landing.
  $effect(() => {
    if (stage !== 'loading') return;

    const triggerSkip = () => {
      if (!canSkip || stage !== 'loading') return;
      loaderSkipped = true;
      stage = 'landing';
    };

    const onKey = (event: KeyboardEvent) => {
      if (isMeaningfulKey(event)) triggerSkip();
    };

    window.addEventListener('wheel', triggerSkip, { passive: true });
    window.addEventListener('pointerdown', triggerSkip, { passive: true });
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('wheel', triggerSkip);
      window.removeEventListener('pointerdown', triggerSkip);
      window.removeEventListener('keydown', onKey);
    };
  });

  // Arm landing dismissal once the NAMMADE resolve has settled.
  $effect(() => {
    if (stage !== 'landing') return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const waitMs = reduced ? 400 : LANDING_SETTLE * 1000;

    const timer = setTimeout(() => {
      canLeave = true;
    }, waitMs);
    return () => clearTimeout(timer);
  });

  // Listen for scroll, tap/click, or key to dismiss landing -> home.
  $effect(() => {
    if (stage !== 'landing') return;

    const triggerLeave = () => {
      if (!canLeave || stage !== 'landing') return;
      // Guarantee homescreen always enters with only the first box expanded.
      step = 0;
      stage = 'leaving';
    };

    const onKey = (event: KeyboardEvent) => {
      if (isMeaningfulKey(event)) triggerLeave();
    };

    window.addEventListener('wheel', triggerLeave, { passive: true });
    window.addEventListener('pointerdown', triggerLeave, { passive: true });
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('wheel', triggerLeave);
      window.removeEventListener('pointerdown', triggerLeave);
      window.removeEventListener('keydown', onKey);
    };
  });

  const handleLoaderComplete = () => {
    if (stage === 'loading') stage = 'landing';
  };

  const handleLandingExit = () => {
    if (stage === 'leaving') {
      step = 0;
      stage = 'home';
    }
  };

  const handleReset = () => {
    step = 0;
  };
</script>

<!--
  [height:100svh] is the pre-dvh fallback; h-dvh wins wherever 100dvh parses,
  matching the original `height: 100svh; height: 100dvh` pair. Tailwind sorts
  arbitrary properties ahead of its h-* utilities, so `h-svh h-dvh` would not.
-->
<main id="mainapp" class="relative w-full h-dvh overflow-hidden touch-none [height:100svh]">
  <ColorWash />

  {#if stage === 'loading'}
    <LoadingPage skipped={loaderSkipped} oncomplete={handleLoaderComplete} />
  {/if}

  <div
    class="page flex flex-col w-full h-full pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
  >
    <Navbar revealed={stage === 'home'} last={step === LAST_STAGE} onlogo={handleReset} />

    {#if stage === 'landing' || stage === 'leaving'}
      <LandingPage
        revealed={true}
        dismissed={stage === 'leaving'}
        onexit={handleLandingExit}
      />
    {/if}

    <Blocks revealed={stage === 'home'} {step} onstep={(next) => (step = next)} />
    <Footer revealed={stage === 'home'} />
  </div>
</main>
