export interface StackBlock {
  readonly id: 'work' | 'studio' | 'contact';
  readonly label: string;
  readonly body: string;
}

export interface SocialLink {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly external: boolean;
}

export const STACK_BLOCKS: readonly StackBlock[] = [
  {
    id: 'work',
    label: 'Selected work',
    body: 'Placeholder copy describing a project, its role, and the year it shipped.',
  },
  {
    id: 'studio',
    label: 'work',
    body: 'Placeholder copy about the practice, how it works, and who it works with.',
  },
  {
    id: 'contact',
    label: 'team',
    body: 'Placeholder copy for enquiries, with a place for an email or a form.',
  },
] as const;

export const SOCIAL_LINKS: readonly SocialLink[] = [
  { id: 'instagram', label: 'instagram', href: 'https://www.instagram.com/', external: true },
  { id: 'dribbble', label: 'dribbble', href: 'https://dribbble.com/', external: true },
  { id: 'email', label: 'email', href: 'mailto:hello@nmmd.studio', external: false },
  { id: 'behance', label: 'behance', href: 'https://www.behance.net/', external: true },
  { id: 'x', label: 'x', href: 'https://x.com/', external: true },
] as const;

export const STAGE_COUNT = 4;
export const LAST_STAGE = STAGE_COUNT - 1;

/**
 * Flex-grow weights for the 3 stack blocks [work, studio, contact].
 * Each stage sums to 100 so the stack fills 100% of the height remaining above
 * the social row with zero overflow or clipping at any viewport size.
 */
export type StackWeights = readonly [number, number, number];

export const DESKTOP_STACK_WEIGHTS: readonly StackWeights[] = [
  [84, 8, 8],
  [25, 67, 8],
  [25, 26, 49],
  [74, 13, 13],
] as const;

export const MOBILE_STACK_WEIGHTS: readonly StackWeights[] = [
  [78, 11, 11],
  [26, 63, 11],
  [24, 30, 46],
  [72, 14, 14],
] as const;

/**
 * Which stack blocks are collapsed strips at each stage.
 * Row 0 (work) is always a tile; rows 1 and 2 expand at stages 1 and 2 respectively.
 */
export const IS_STRIP: readonly (readonly [boolean, boolean, boolean])[] = [
  [false, true, true],
  [false, false, true],
  [false, false, false],
  [false, true, true],
] as const;

/** Whether the hero block (row 0) uses its compact left-aligned header layout. */
export const IS_WORK_COMPACT: readonly boolean[] = [false, true, true, false] as const;

/** Keys that should never trigger intro skip/dismiss or stage changes. */
const MODIFIER_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'Tab',
  'Escape',
  'NumLock',
  'ScrollLock',
]);

export function isMeaningfulKey(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  return !MODIFIER_KEYS.has(event.key);
}

export interface StageControllerOptions {
  /** Minimum ms after mounting before any wheel/touch gesture can advance stages. */
  initialGuardMs?: number;
  /** Minimum ms between stage transitions. */
  cooldownMs?: number;
  onStep: (delta: 1 | -1) => void;
  onJump: (stage: number) => void;
}

/**
 * Intent-based discrete stage controller for wheel, touch swipe, and keyboard.
 *
 * Designed specifically to solve trackpad inertia / momentum streams:
 *  - Drains residual momentum from the intro dismissal before arming.
 *  - Advances strictly 1 stage per user gesture.
 *  - Ignores decaying trackpad inertia tails after a transition fires, only
 *    re-arming once the wheel stream pauses (>= 150ms) or clearly accelerates
 *    again (a deliberate second flick).
 */
export function attachStageController(options: StageControllerOptions): () => void {
  const initialGuardMs = options.initialGuardMs ?? 700;
  const cooldownMs = options.cooldownMs ?? 520;

  const mountedAt = performance.now();
  let lastTriggerAt = 0;
  let lastWheelAt = 0;
  let lastAbsDelta = 0;
  let wheelAccum = 0;
  let lockedUntilGestureEnds = true;
  let gestureEndTimer: ReturnType<typeof setTimeout> | undefined;

  // Release the initial momentum-drain lock once the guard window has elapsed
  // AND no wheel events have arrived recently.
  const scheduleUnlock = (delay: number) => {
    if (gestureEndTimer !== undefined) clearTimeout(gestureEndTimer);
    gestureEndTimer = setTimeout(() => {
      gestureEndTimer = undefined;
      lockedUntilGestureEnds = false;
      wheelAccum = 0;
    }, delay);
  };

  scheduleUnlock(initialGuardMs);

  const normalizeWheelDelta = (event: WheelEvent): number => {
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 28;
    if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * window.innerHeight;
    return event.deltaY;
  };

  const trigger = (delta: 1 | -1, now: number) => {
    lastTriggerAt = now;
    wheelAccum = 0;
    lockedUntilGestureEnds = true;
    scheduleUnlock(220);
    options.onStep(delta);
  };

  const onWheel = (event: WheelEvent) => {
    const now = performance.now();
    const dy = normalizeWheelDelta(event);
    const absDy = Math.abs(dy);

    // Ignore micro-jitter and horizontal-dominant trackpad swipes.
    if (absDy < 3 || Math.abs(event.deltaX) > absDy * 1.2) return;

    const gap = now - lastWheelAt;
    lastWheelAt = now;

    // During the initial post-landing guard window, drain any ongoing trackpad
    // momentum from dismissing the landing screen and push the unlock back.
    if (now - mountedAt < initialGuardMs) {
      lastAbsDelta = absDy;
      scheduleUnlock(Math.max(220, initialGuardMs - (now - mountedAt)));
      return;
    }

    if (lockedUntilGestureEnds) {
      const cooldownDone = now - lastTriggerAt >= cooldownMs;
      // A genuine new flick after cooldown shows either a pause or a sharp jump in velocity.
      const isNewFlick = cooldownDone && (gap > 140 || (absDy > lastAbsDelta * 1.45 && absDy >= 28));
      lastAbsDelta = absDy;

      if (!isNewFlick) {
        // Still inside the decaying inertia tail: extend the lock slightly.
        scheduleUnlock(170);
        return;
      }

      lockedUntilGestureEnds = false;
      wheelAccum = 0;
    }

    lastAbsDelta = absDy;

    // Reset accumulator if direction reversed or user paused.
    if (gap > 140 || (wheelAccum !== 0 && Math.sign(dy) !== Math.sign(wheelAccum))) {
      wheelAccum = 0;
    }

    wheelAccum += dy;

    if (Math.abs(wheelAccum) >= 42) {
      trigger(wheelAccum > 0 ? 1 : -1, now);
    }
  };

  // Touch swipe tracking (1 stage per vertical swipe)
  let touchStartX: number | undefined;
  let touchStartY: number | undefined;
  let touchTriggered = false;

  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      touchStartY = undefined;
      return;
    }
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
    touchTriggered = false;
  };

  const onTouchMove = (event: TouchEvent) => {
    if (touchTriggered || touchStartY === undefined || touchStartX === undefined) return;
    const now = performance.now();
    if (now - mountedAt < initialGuardMs || now - lastTriggerAt < cooldownMs) return;

    const touch = event.touches[0];
    if (!touch) return;

    const dx = touchStartX - touch.clientX;
    const dy = touchStartY - touch.clientY;

    // Require clear vertical intent so taps or horizontal gestures never misfire.
    if (Math.abs(dy) >= 36 && Math.abs(dy) > Math.abs(dx) * 1.25) {
      touchTriggered = true;
      lastTriggerAt = now;
      options.onStep(dy > 0 ? 1 : -1);
    }
  };

  const onTouchEnd = () => {
    touchStartX = undefined;
    touchStartY = undefined;
    touchTriggered = false;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const now = performance.now();
    if (now - mountedAt < initialGuardMs) return;

    const target = event.target as HTMLElement | null;
    const isInteractive =
      target?.tagName === 'A' ||
      target?.tagName === 'BUTTON' ||
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.isContentEditable;

    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      if (now - lastTriggerAt >= 260) {
        lastTriggerAt = now;
        options.onStep(1);
      }
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      if (now - lastTriggerAt >= 260) {
        lastTriggerAt = now;
        options.onStep(-1);
      }
    } else if (event.key === ' ' && !isInteractive) {
      event.preventDefault();
      if (now - lastTriggerAt >= 260) {
        lastTriggerAt = now;
        options.onStep(event.shiftKey ? -1 : 1);
      }
    } else if (event.key === 'Home') {
      event.preventDefault();
      lastTriggerAt = now;
      options.onJump(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      lastTriggerAt = now;
      options.onJump(LAST_STAGE);
    }
  };

  window.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });
  window.addEventListener('keydown', onKeyDown);

  return () => {
    if (gestureEndTimer !== undefined) clearTimeout(gestureEndTimer);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    window.removeEventListener('keydown', onKeyDown);
  };
}
