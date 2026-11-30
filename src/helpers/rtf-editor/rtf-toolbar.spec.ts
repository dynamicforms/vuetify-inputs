import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import { Editor } from '@tiptap/vue-3';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { CachedIcon } from 'vue-cached-icon';

import { translateStrings } from '../translations';

import RtfToolbar from './rtf-toolbar.vue';

function makeEditor() {
  const editor = new Editor({
    extensions: [StarterKit.configure({ link: false }), TextAlign.configure({ types: ['heading', 'paragraph'] })],
  });
  editor.commands.setContent('<p>hello world</p>');
  return editor;
}

function mountToolbar(editor: Editor) {
  return mount(RtfToolbar, { props: { editor } });
}

function click(wrapper: ReturnType<typeof mountToolbar>, title: string) {
  return wrapper.find(`button[title="${title}"]`).trigger('click');
}

describe('RtfToolbar heading dropdown', () => {
  it('shows the English default heading label for a plain paragraph', () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    expect(wrapper.text()).toContain('Paragraph');

    editor.destroy();
  });

  it('updates the heading label after translateStrings', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    const translations: Record<string, string> = { Paragraph: 'Odstavek' };
    translateStrings((key) => translations[key] ?? key);
    await nextTick();

    expect(wrapper.text()).toContain('Odstavek');

    editor.destroy();
  });
});

describe('RtfToolbar icons', () => {
  it('draws the dropdown chevrons with cached-icon, not with an icon font', () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    expect(wrapper.find('.mdi').exists()).toBe(false);
    const names = wrapper.findAllComponents(CachedIcon).map((icon) => icon.props('name'));
    expect(names.filter((name) => name === 'mdi-chevron-down')).toHaveLength(2);

    editor.destroy();
  });
});

describe('RtfToolbar button groups', () => {
  it('names the icon-only action buttons in the current language', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    expect(wrapper.find('button[title="Bold"]').attributes('aria-label')).toBe('Bold');

    translateStrings((key) => (key === 'Bold' ? 'Krepko' : key));
    await nextTick();
    const bold = wrapper.find('button[title="Krepko"]');
    expect(bold.attributes('aria-label')).toBe('Krepko');

    editor.destroy();
  });

  it('undoes and redoes an edit', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.commands.insertContent('!');
    expect(editor.getText()).toContain('!');

    await click(wrapper, 'Undo');
    expect(editor.getText()).not.toContain('!');

    await click(wrapper, 'Redo');
    expect(editor.getText()).toContain('!');

    editor.destroy();
  });

  it('selects all text', async () => {
    const editor = makeEditor();
    editor.commands.setTextSelection(1);
    const wrapper = mountToolbar(editor);

    await click(wrapper, 'Select all');

    expect(editor.state.selection.empty).toBe(false);

    editor.destroy();
  });

  it('toggles bold and italic', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    await click(wrapper, 'Bold');
    expect(editor.isActive('bold')).toBe(true);

    await click(wrapper, 'Italic');
    expect(editor.isActive('italic')).toBe(true);

    editor.destroy();
  });

  it('inserts a horizontal rule and toggles a blockquote', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    await click(wrapper, 'Horizontal line');
    expect(editor.getHTML()).toContain('<hr');

    await click(wrapper, 'Block quote');
    expect(editor.isActive('blockquote')).toBe(true);

    editor.destroy();
  });

  it.each(['Link', 'Image', 'Insert media', 'Table'])('opens the %s menu without crashing', async (title) => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    await click(wrapper, title);
    await nextTick();

    editor.destroy();
  });

  it('cycles through every alignment option', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    for (const [title, name] of [
      ['Align centre', 'center'],
      ['Align right', 'right'],
      ['Justify', 'justify'],
      ['Align left', 'left'],
    ] as const) {
      await click(wrapper, title);
      expect(editor.isActive({ textAlign: name })).toBe(true);
    }

    editor.destroy();
  });

  it('toggles lists and indents a nested item', async () => {
    const editor = makeEditor();
    const wrapper = mountToolbar(editor);

    await click(wrapper, 'Bulleted list');
    expect(editor.isActive('bulletList')).toBe(true);

    editor.commands.insertContent('<li>one</li>');
    await click(wrapper, 'Increase indent');
    await click(wrapper, 'Decrease indent');

    await click(wrapper, 'Numbered list');
    expect(editor.isActive('orderedList')).toBe(true);

    editor.destroy();
  });
});

describe('RtfToolbar of a read-only or disabled field', () => {
  // a click dispatched to a disabled button still runs its handler
  it('edits nothing on a click dispatched to its buttons while read-only or disabled', async () => {
    for (const mode of [{ readonly: true }, { disabled: true }]) {
      const editor = makeEditor();
      editor.setEditable(false, false);
      editor.commands.setTextSelection({ from: 1, to: 6 });
      const wrapper = mount(RtfToolbar, { props: { editor, ...mode } });
      await nextTick();
      const before = editor.getHTML();

      for (const title of ['Horizontal line', 'Block quote', 'Bold', 'Bulleted list', 'Align centre']) {
        const button = wrapper.find(`button[title="${title}"], button[aria-label="${title}"]`);
        button.element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await nextTick();
      }

      expect(editor.getHTML()).toBe(before);
      editor.destroy();
    }
  });

  it('keeps Select all enabled while read-only and selects the content with it', async () => {
    const editor = makeEditor();
    editor.setEditable(false, false);
    editor.commands.setTextSelection(1);
    const wrapper = mount(RtfToolbar, { props: { editor, readonly: true } });
    await nextTick();

    const selectAll = wrapper.find('button[title="Select all"]');
    expect(selectAll.attributes('disabled')).toBeUndefined();
    expect(wrapper.find('button[title="Horizontal line"]').attributes('disabled')).toBeDefined();
    expect(wrapper.classes()).not.toContain('rtf-toolbar--disabled');

    await selectAll.trigger('click');
    expect(editor.state.selection.empty).toBe(false);

    editor.destroy();
  });

  it('disables and dims every button, Select all included, while disabled', async () => {
    const editor = makeEditor();
    editor.setEditable(false, false);
    editor.commands.setTextSelection(1);
    const wrapper = mount(RtfToolbar, { props: { editor, disabled: true } });
    await nextTick();

    expect(wrapper.classes()).toContain('rtf-toolbar--disabled');
    const buttons = wrapper.findAll('button');
    expect(buttons.length).toBeGreaterThan(20);
    expect(buttons.every((button) => button.attributes('disabled') !== undefined)).toBe(true);

    wrapper.find('button[title="Select all"]').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(editor.state.selection.empty).toBe(true);

    editor.destroy();
  });
});
