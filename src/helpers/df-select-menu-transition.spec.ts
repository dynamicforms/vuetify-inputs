import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, vShow, withDirectives } from 'vue';

import { DfSelectMenuTransition } from './df-select-menu-transition';

describe('DfSelectMenuTransition', () => {
  let frames: FrameRequestCallback[];
  let animate: ReturnType<typeof vi.fn>;
  let finish: () => void;
  const original = Element.prototype.animate;

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    animate = vi.fn(function animateStub(this: Element) {
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      return { finished, cancel: () => {} } as unknown as Animation;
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
          h('div', { class: 'page' }, [
            h(DfSelectMenuTransition, null, {
              default: () =>
                withDirectives(h('div', { class: 'menu' }, [h('button', { class: 'option' }, 'Option')]), [
                  [vShow, shown.value],
                ]),
            }),
          ]),
      }),
      // the test utils replace Transition with a stub by default
      { global: { stubs: { transition: false } } },
    );
    return { shown, wrapper, el: () => wrapper.find('.menu').element as HTMLElement };
  }

  // clicks the menu's option; returns whether the option and the page under the menu saw the click
  function clickOption(wrapper: ReturnType<typeof mountMenu>['wrapper']) {
    const seen = { option: false, page: false, prevented: false };
    const option = wrapper.find('.option').element as HTMLElement;
    const page = wrapper.find('.page').element as HTMLElement;
    const onOption = () => (seen.option = true);
    const onPage = () => (seen.page = true);
    option.addEventListener('click', onOption);
    page.addEventListener('click', onPage);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    option.dispatchEvent(event);
    seen.prevented = event.defaultPrevented;
    option.removeEventListener('click', onOption);
    page.removeEventListener('click', onPage);
    return seen;
  }

  it('shows the menu after two frames and animates it', async () => {
    const { shown, el, wrapper } = mountMenu();
    shown.value = true;
    await nextTick();
    expect(el().style.visibility).toBe('hidden');

    await runFrames();
    expect(el().style.visibility).toBe('');
    expect(animate).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('swallows a click on the menu while it animates in, and the page under it does not get it', async () => {
    const { shown, wrapper } = mountMenu();
    shown.value = true;
    await nextTick();
    await runFrames();
    expect(clickOption(wrapper)).toEqual({ option: false, page: false, prevented: true });

    finish();
    await flushPromises();
    expect(clickOption(wrapper)).toEqual({ option: true, page: true, prevented: false });
    wrapper.unmount();
  });

  it('an enter that a leave and a new enter replace within the two frames does nothing', async () => {
    const { shown, el, wrapper } = mountMenu();
    shown.value = true;
    await nextTick();
    frames.splice(0).forEach((callback) => callback(0));
    shown.value = false;
    await nextTick();
    expect(el().style.visibility).toBe('');
    expect(clickOption(wrapper)).toEqual({ option: true, page: true, prevented: false });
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
