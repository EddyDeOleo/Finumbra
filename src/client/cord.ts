/**
 * The pull cord: a real button with a spring.
 *
 * - Pointer down pulls the bead down (a stiff spring toward the pulled position).
 * - Pointer up, or Enter and Space on the keyboard, fire the pull, and the cord springs back
 *   with an overshoot.
 * - The spring runs on requestAnimationFrame only while it is moving. It is not a standing loop.
 * - Under prefers-reduced-motion nothing moves; the action still fires.
 */
export type Cord = {
  /** Remove listeners. */
  dispose(): void;
  /** One small spring nudge, for discovery. No-op under reduced motion. */
  nudge(): void;
};

const PULL_PX = 11;
const STIFFNESS = 280;
const DAMPING = 15;
const KEY_IMPULSE_PX_PER_S = 260;
const NUDGE_PX_PER_S = 110;
const REST_EPS = 0.04;

export function createCord(
  button: HTMLElement,
  moving: SVGElement | null,
  reduced: boolean,
  onPull: (event: MouseEvent) => void
): Cord {
  let y = 0;
  let v = 0;
  let target = 0;
  let raf = 0;
  let last = 0;
  let fired = false;

  const apply = (): void => {
    if (moving) moving.style.transform = `translateY(${y.toFixed(2)}px)`;
  };

  const step = (now: number): void => {
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
    last = now;
    const accel = -STIFFNESS * (y - target) - DAMPING * v;
    v += accel * dt;
    y += v * dt;
    apply();
    if (Math.abs(y - target) < REST_EPS && Math.abs(v) < REST_EPS * 10) {
      y = target;
      v = 0;
      apply();
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(step);
  };

  const run = (): void => {
    if (reduced || raf !== 0) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  };

  const hold = (): void => {
    target = PULL_PX;
    run();
  };
  const release = (): void => {
    target = 0;
    run();
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    hold();
  };
  const onPointerEnd = (): void => release();

  const onClick = (e: MouseEvent): void => {
    if (fired) return;
    fired = true;
    // Keyboard and assistive clicks arrive without a pointer pull: give them a tug.
    if (!reduced && target === 0 && y < 1) {
      v = KEY_IMPULSE_PX_PER_S;
      run();
    } else {
      release();
    }
    onPull(e);
    // If the host ignores the request, the cord must work again.
    window.setTimeout(() => {
      fired = false;
    }, 900);
  };

  button.addEventListener('pointerdown', onPointerDown);
  button.addEventListener('pointerup', onPointerEnd);
  button.addEventListener('pointercancel', onPointerEnd);
  button.addEventListener('pointerleave', onPointerEnd);
  button.addEventListener('click', onClick);

  const nudge = (): void => {
    if (reduced) return;
    v = NUDGE_PX_PER_S;
    run();
  };

  return {
    nudge,
    dispose(): void {
      if (raf !== 0) cancelAnimationFrame(raf);
      button.removeEventListener('pointerdown', onPointerDown);
      button.removeEventListener('pointerup', onPointerEnd);
      button.removeEventListener('pointercancel', onPointerEnd);
      button.removeEventListener('pointerleave', onPointerEnd);
      button.removeEventListener('click', onClick);
    },
  };
}
