import { omit } from 'lodash-es';
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted } from 'vue';

/**
 * How long after the field becomes visible the focus is put back when it leaves for a non-tabbable element: a dialog's
 * enter transition hides its content (`visibility: hidden`), which refuses or drops the focus, and then focuses the
 * dialog itself.
 */
const HOLD_MS = 1000;

const TEXT_ENTRY = 'input:not([type=button]):not([type=submit]):not([type=reset]), textarea, select, [contenteditable]';

/** Whether passthrough attributes ask for autofocus: `autofocus` set to anything but `false` */
export function isAutofocusRequested(attrs?: Record<string, unknown>) {
  const value = attrs?.autofocus;
  return value != null && value !== false;
}

/** The bindings without `autofocus`, which useAutofocus applies instead of Vuetify and the browser */
export function withoutAutofocus<T extends Record<string, any>>(bindings?: T): Omit<T, 'autofocus'> {
  return omit(bindings ?? ({} as T), 'autofocus');
}

/**
 * Focuses the component's first input or textarea at mount, when `requested()` is true, and keeps the focus there
 * for a while after the field becomes visible. It stops as soon as the focus enters a tabbable element outside the
 * component or a pointer or key is pressed outside it, and does nothing when another text entry control has the focus
 * at mount.
 *
 * Vuetify's own `autofocus` is not used: its focus, deferred 50 ms after the field intersects, takes the focus back
 * from a field the user or a password manager moved to meanwhile.
 */
export function useAutofocus(requested: () => boolean) {
  const instance = getCurrentInstance();
  let unmounted = false;
  let stop = () => {};

  onMounted(async () => {
    if (!requested()) return;
    // useClientRendered swaps a component's root after mount; the final root is there on the next tick
    await nextTick();
    if (unmounted) return;
    const root = instance?.proxy?.$el;
    if (!(root instanceof Element)) return;
    const target = root.matches('input, textarea') ? root : root.querySelector('input:not([type=hidden]), textarea');
    if (!(target instanceof HTMLElement)) return;
    const active = document.activeElement;
    if (active && !root.contains(active) && active.matches(TEXT_ENTRY)) return;
    stop = focusWhenFocusable(root, target);
  });
  onBeforeUnmount(() => {
    unmounted = true;
    stop();
  });
}

function focusWhenFocusable(root: Element, target: HTMLElement) {
  let frame = 0;
  let deadline = 0;
  let observer: IntersectionObserver | undefined;
  const listeners: [string, (event: Event) => void][] = [
    ['focusin', (event) => outside(event) && (event.target as HTMLElement).tabIndex >= 0 && stop()],
    ['pointerdown', (event) => outside(event) && stop()],
    ['keydown', (event) => outside(event) && stop()],
  ];

  function outside(event: Event) {
    return event.target instanceof HTMLElement && !root.contains(event.target);
  }
  function stop() {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    listeners.forEach(([type, listener]) => document.removeEventListener(type, listener, true));
  }
  function focus() {
    if (!root.contains(document.activeElement)) target.focus({ preventScroll: true });
  }
  function hold() {
    focus();
    if (performance.now() > deadline) stop();
    else frame = requestAnimationFrame(hold);
  }
  function startHolding() {
    deadline = performance.now() + HOLD_MS;
    hold();
  }

  listeners.forEach(([type, listener]) => document.addEventListener(type, listener, true));
  focus();
  if (typeof IntersectionObserver === 'undefined') {
    startHolding();
  } else {
    observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer?.disconnect();
      startHolding();
    });
    observer.observe(target);
  }
  return stop;
}
