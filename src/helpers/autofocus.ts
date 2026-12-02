import { omit } from 'lodash-es';
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted } from 'vue';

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
 * Focuses the component's first input or textarea once after mount, when `requested()` is true and no other text entry
 * control has the focus. A dialog hides its content while it enters, which refuses the focus, and then focuses its
 * content element: the first focus move after mount to a non-tabbable element around the component puts the focus
 * back, unless a pointer or key press comes first.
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
    target.focus({ preventScroll: true });
    stop = refocusFromContainer(root, target);
  });
  onBeforeUnmount(() => {
    unmounted = true;
    stop();
  });
}

function refocusFromContainer(root: Element, target: HTMLElement) {
  const onFocusin = (event: Event) => {
    const el = event.target;
    if (el instanceof Node && root.contains(el)) return;
    stop();
    if (el instanceof HTMLElement && el.tabIndex < 0 && el.contains(root)) target.focus({ preventScroll: true });
  };
  const listeners: [string, (event: Event) => void][] = [
    ['focusin', onFocusin],
    ['pointerdown', () => stop()],
    ['keydown', () => stop()],
  ];
  function stop() {
    listeners.forEach(([type, listener]) => document.removeEventListener(type, listener, true));
  }
  listeners.forEach(([type, listener]) => document.addEventListener(type, listener, true));
  return stop;
}
