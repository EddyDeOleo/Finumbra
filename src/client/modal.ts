/**
 * Shared modal controller: Escape to close, focus trapped inside, initial
 * focus on open, focus returned to the opener on close. Extracted from the
 * lamp picker so board, archive, status and picker share one implementation.
 * Focus moves go through the modality helper, so pointer and touch users
 * never see the keyboard ring.
 */
import { focusForModality, wasLastInputKeyboard } from './modality';

export type ModalController = {
  /** Shows the modal. No-op while open. Focus moves to the initial control. */
  open(opener?: HTMLElement | null): void;
  close(): void;
  readonly isOpen: boolean;
  readonly element: HTMLElement;
};

export type ModalOptions = {
  element: HTMLElement;
  /** Control focused on open. Defaults to the first focusable control. */
  initialFocus?: HTMLElement | null;
  /** Close on Escape. Defaults to true. Status never closes on Escape. */
  escapeToClose?: boolean;
  /** Close on backdrop click. Defaults to false; only the picker opts in. */
  backdropToClose?: boolean;
};

function isVisible(el: HTMLElement): boolean {
  return el.getBoundingClientRect().width > 0;
}

export function createModalController(options: ModalOptions): ModalController {
  const { element } = options;
  const escapeToClose = options.escapeToClose ?? true;
  const backdropToClose = options.backdropToClose ?? false;

  let open = false;
  let opener: HTMLElement | null = null;

  function focusables(): HTMLElement[] {
    return [...element.querySelectorAll<HTMLElement>('button:not([disabled])')].filter(isVisible);
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (!open) return;
    if (e.key === 'Escape' && escapeToClose) {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (first === undefined || last === undefined) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onBackdropClick(e: MouseEvent): void {
    if (backdropToClose && e.target === element) close();
  }

  function openModal(nextOpener?: HTMLElement | null): void {
    if (open) return;
    open = true;
    opener =
      nextOpener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    element.classList.remove('hidden');
    document.addEventListener('keydown', onKeyDown);
    element.addEventListener('click', onBackdropClick);
    const initial = options.initialFocus;
    const target = initial && isVisible(initial) ? initial : focusables()[0];
    focusForModality(target, element);
  }

  function close(): void {
    if (!open) return;
    open = false;
    element.classList.add('hidden');
    document.removeEventListener('keydown', onKeyDown);
    element.removeEventListener('click', onBackdropClick);
    const returnTo = opener;
    opener = null;
    if (wasLastInputKeyboard()) {
      returnTo?.focus();
    } else if (element.parentElement) {
      focusForModality(null, element.parentElement);
    }
  }

  return {
    open: openModal,
    close,
    get isOpen() {
      return open;
    },
    element,
  };
}
