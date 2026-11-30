import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import { clearControlProps } from './clear-control';

function renderField() {
  const field = document.createElement('div');
  field.className = 'v-field';
  const input = document.createElement('input');
  const button = document.createElement('button');
  field.append(input, button);
  const outside = document.createElement('input');
  document.body.append(field, outside);
  return { input, button, outside };
}

function bind(button: HTMLButtonElement) {
  const handlers = { onFocus: vi.fn(), onBlur: vi.fn() };
  const props = clearControlProps(handlers, 'Fruit');
  button.addEventListener('focus', props.onFocus);
  button.addEventListener('blur', props.onBlur);
  return handlers;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('clearControlProps focus handling', () => {
  it('reports focus from outside the field at once', () => {
    const { button, outside } = renderField();
    const handlers = bind(button);
    outside.focus();
    button.focus();
    expect(handlers.onFocus).toHaveBeenCalledTimes(1);
  });

  it('reports focus from the own input after the next render', async () => {
    const { input, button } = renderField();
    const handlers = bind(button);
    input.focus();
    button.focus();
    expect(handlers.onFocus).not.toHaveBeenCalled();
    await nextTick();
    expect(handlers.onFocus).toHaveBeenCalledTimes(1);
  });

  it('does not report focus from the own input when the button lost it before the render', async () => {
    const { input, button } = renderField();
    const handlers = bind(button);
    input.focus();
    button.focus();
    input.focus();
    await nextTick();
    expect(handlers.onFocus).not.toHaveBeenCalled();
  });

  it('does not report a blur to the own input', () => {
    const { input, button } = renderField();
    const handlers = bind(button);
    button.focus();
    input.focus();
    expect(handlers.onBlur).not.toHaveBeenCalled();
  });

  it('reports a blur to outside the field', () => {
    const { button, outside } = renderField();
    const handlers = bind(button);
    button.focus();
    outside.focus();
    expect(handlers.onBlur).toHaveBeenCalledTimes(1);
  });
});
