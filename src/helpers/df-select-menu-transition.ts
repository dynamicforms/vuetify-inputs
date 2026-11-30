import { defineComponent, h, Transition } from 'vue';

const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// the running enter animation of a menu element
const menuAnimations = new WeakMap<Element, Animation>();
// the current enter of a menu element; an enter or leave that follows replaces or removes it
const enterTokens = new WeakMap<Element, object>();

/**
 * The menu's transition: the menu fades and grows in when it opens, and leaves at once when it closes. The menu takes
 * no pointer events until it has entered. Once the menu has left, Vuetify focuses the input of a field that holds the
 * focus: after a close transition, that would take the focus from an element the user reached in the meantime.
 */
export const DfSelectMenuTransition = defineComponent({
  name: 'DfSelectMenuTransition',
  // the overlay's activator, which Vuetify passes to every transition
  props: { target: { type: null, default: undefined } },
  setup(_props, { slots }) {
    function onBeforeEnter(el: Element) {
      (el as HTMLElement).style.visibility = 'hidden';
      (el as HTMLElement).style.pointerEvents = 'none';
    }
    // shown after two frames, once the overlay has placed the menu
    async function onEnter(el: Element, done: () => void) {
      const token = {};
      enterTokens.set(el, token);
      const current = () => enterTokens.get(el) === token;
      const entered = () => {
        if (!current()) return;
        enterTokens.delete(el);
        (el as HTMLElement).style.pointerEvents = '';
        done();
      };
      await nextFrame();
      await nextFrame();
      if (!current()) return;
      (el as HTMLElement).style.visibility = '';
      if (typeof el.animate !== 'function') {
        entered();
        return;
      }
      const keyframes = reducedMotion() ? [{ opacity: 0 }, {}] : [{ opacity: 0, transform: 'scale(0.9)' }, {}];
      const animation = el.animate(keyframes, {
        duration: reducedMotion() ? 125 : 225,
        easing: 'cubic-bezier(0.0, 0, 0.2, 1)',
      });
      menuAnimations.set(el, animation);
      animation.finished.then(entered, entered);
    }
    function onLeave(el: Element, done: () => void) {
      enterTokens.delete(el);
      (el as HTMLElement).style.visibility = '';
      (el as HTMLElement).style.pointerEvents = '';
      menuAnimations.get(el)?.cancel();
      menuAnimations.delete(el);
      done();
    }
    return () => h(Transition, { css: false, onBeforeEnter, onEnter, onLeave }, slots);
  },
});
