/**
 * Last-input modality, so programmatic focus never rings for pointer users.
 *
 * Script-directed focus after a tap or click still matches :focus-visible in
 * some webviews, painting the keyboard ring for pointer users. Every
 * programmatic move goes through focusForModality: keyboard users land on the
 * target control with its ring, everyone else lands on a nearby container
 * that keeps screen-reader context and takes no ring.
 */

/** True once a key goes down; any pointer or touch contact clears it. */
let lastInputWasKeyboard = false;
let installed = false;

function install(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const markPointer = (): void => {
    lastInputWasKeyboard = false;
  };
  const markKeyboard = (): void => {
    lastInputWasKeyboard = true;
  };
  window.addEventListener('pointerdown', markPointer, { passive: true, capture: true });
  window.addEventListener('touchstart', markPointer, { passive: true, capture: true });
  window.addEventListener('keydown', markKeyboard, { capture: true });
}

export function wasLastInputKeyboard(): boolean {
  install();
  return lastInputWasKeyboard;
}

/**
 * Focus the target control for keyboard users, else the container. The
 * container gains tabindex -1 and the focus-anchor mark (no outline, see
 * common.css), so the move is silent and ring-free.
 */
export function focusForModality(
  target: HTMLElement | null | undefined,
  container: HTMLElement
): void {
  install();
  if (lastInputWasKeyboard) {
    target?.focus();
    return;
  }
  if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
  container.setAttribute('data-focus-anchor', '');
  container.focus({ preventScroll: true });
}
