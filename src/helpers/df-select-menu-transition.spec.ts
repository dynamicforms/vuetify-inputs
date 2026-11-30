import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, vShow, withDirectives } from 'vue';

import { DfSelectMenuTransition } from './df-select-menu-transition';

describe('DfSelectMenuTransition', () => {
  let frames: FrameRequestCallback[];
  let animate: ReturnType<typeof vi.fn>;
  const original = Element.prototype.animate;

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    animate = vi.fn(function animateStub(this: Element) {
      return { finished: new Promise(() => {}), cancel: () => {} } as unknown as Animation;
    });
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Element.prototype.animate = original;
  });

  // runs the pending animation frames, and the frames they request, until none is left
  async function runFrames() {
    while (frames.length) {
      frames.splice(0).forEach((callback) => callback(0));
      await flushPromises();
    }
  }

  function mountMenu() {
    const shown = ref(false);
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h(DfSelectMenuTransition, null, {
            default: () => withDirectives(h('div', { class: 'menu' }, 'Menu'), [[vShow, shown.value]]),
          }),
      }),
      // the test utils replace Transition with a stub by default
      { global: { stubs: { transition: false } } },
    );
    return { shown, wrapper, el: () => wrapper.find('.menu').element as HTMLElement };
  }

  it('shows the menu after two frames, animates it and keeps pointer events off until it has entered', async () => {
    const { shown, el, wrapper } = mountMenu();
    shown.value = true;
    await nextTick();
    expect(el().style.visibility).toBe('hidden');
    expect(el().style.pointerEvents).toBe('none');

    await runFrames();
    expect(el().style.visibility).toBe('');
    expect(el().style.pointerEvents).toBe('none');
    expect(animate).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('an enter that a leave and a new enter replace within the two frames does nothing', async () => {
    const { shown, el, wrapper } = mountMenu();
    shown.value = true;
    await nextTick();
    frames.splice(0).forEach((callback) => callback(0));
    shown.value = false;
    await nextTick();
    expect(el().style.pointerEvents).toBe('');
    shown.value = true;
    await nextTick();

    await runFrames();
    expect(animate).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('a leave during the two frames leaves the menu without an animation', async () => {
    const { shown, el, wrapper } = mountMenu();
    shown.value = true;
    await nextTick();
    shown.value = false;
    await nextTick();

    await runFrames();
    expect(animate).not.toHaveBeenCalled();
    expect(el().style.display).toBe('none');
    expect(el().style.visibility).toBe('');
    wrapper.unmount();
  });
});
