import { Action as FormAction, ExecuteAction, Field, Group, SubmitAction, Validators } from '@dynamicforms/vue-forms';
import { flushPromises, GlobalMountOptions, mount } from '@vue/test-utils';
import { afterEach, beforeEach, vi } from 'vitest';
import { nextTick, Ref, ref } from 'vue';
import { CachedIcon } from 'vue-cached-icon';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { VBtn } from 'vuetify/components';
import * as directives from 'vuetify/directives';

import DfActions from '@/df-actions.vue';
import { DfActionsProps } from '@/dynamicforms-component-props';
import { Action, HtmlString } from '@/helpers';
import { withPlugins } from '@/test-utils/plugins';
import {
  answersOnLaterTask,
  collectUnhandledRejections,
  isRejecting,
  responder,
  RESPONSE_TIMINGS,
  ServerError,
  settleResponses,
} from '@/test-utils/response-timing';

describe('DfActions', () => {
  const mountActions = (
    actions: DfActionsProps['actions'],
    props: Partial<DfActionsProps> = {},
    global: GlobalMountOptions = {},
  ) => mount(DfActions, { props: { actions, ...props }, global });

  const createMockAction = (name: string, label: string, icon?: string): Action => {
    const executeAction = new ExecuteAction(vi.fn());
    return new Action({
      value: {
        name,
        label,
        icon,
        renderAs: 'button',
        showLabel: true,
        showIcon: !!icon,
      },
      actions: [executeAction],
    });
  };

  const pendingAction = (): [Action, () => void] => {
    let release: () => void = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const action = new Action({
      value: { name: 'save', label: 'Save', showLabel: true },
      actions: [new ExecuteAction(() => pending)],
    });
    return [action, release];
  };

  it('renders one button per action', () => {
    const actions = [
      createMockAction('save', 'Save', 'save-outline'),
      createMockAction('cancel', 'Cancel', 'close-outline'),
    ];

    const wrapper = mountActions(actions);

    expect(wrapper.findAll('.v-btn')).toHaveLength(2);
  });

  it('shows the label and the icon', () => {
    const actions = [createMockAction('save', 'Save', 'save-outline')];

    const wrapper = mountActions(actions);

    const button = wrapper.find('.v-btn');
    expect(button.text()).toContain('Save');
    expect(button.find('[data-icon="save-outline"]')).toBeTruthy();
  });

  it('calls execute on click', async () => {
    const mockExecute = vi.fn();
    const action = createMockAction('save', 'Save');
    action.execute = mockExecute;

    const wrapper = mountActions([action]);

    await wrapper.find('.v-btn').trigger('click');
    expect(mockExecute).toHaveBeenCalledTimes(1);
  });

  it('renders nothing without actions', () => {
    const wrapper = mountActions([]);

    expect(wrapper.find('.v-btn').exists()).toBe(false);
  });

  it('uses the button-group class when showAsGroup is set', () => {
    const actions = [createMockAction('save', 'Save')];

    const wrapper = mountActions(actions, { showAsGroup: 'grouped' });

    expect(wrapper.find('.button-group').exists()).toBe(true);
    expect(wrapper.find('.with-border').exists()).toBe(true);
  });

  it('sets the button size', () => {
    const actions = [createMockAction('save', 'Save')];

    const wrapper = mountActions(actions, { buttonSize: 'large' });

    const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
    expect(buttonComponent.props('size')).toBe('large');
  });
  it('renders the button as the text variant', () => {
    const action = createMockAction('save', 'Save');
    action.value.renderAs = 'text';

    const wrapper = mountActions(
      [action],
      {},
      {
        stubs: {
          'v-btn': {
            template: '<button class="v-btn" :data-variant="variant"><slot /></button>',
            props: ['variant', 'size', 'elevation', 'class'],
          },
        },
      },
    );

    const button = wrapper.find('.v-btn');
    expect(button.attributes('data-variant')).toBe('text');
  });

  it('shows a spacer between the icon and the label', () => {
    const action = createMockAction('save', 'Save', 'save-outline');

    const wrapper = mountActions([action]);

    const spacer = wrapper.find('span[style*="width: 0.5rem"]');
    expect(spacer.exists()).toBe(true);
  });

  it('shows no spacer without an icon or a label', () => {
    const actionOnlyIcon = createMockAction('save', '', 'save-outline');

    const wrapper = mountActions([actionOnlyIcon]);

    const spacer = wrapper.find('span[style*="width: .5rem"]');
    expect(spacer.exists()).toBe(false);
  });

  it('sets the grouping CSS classes', () => {
    const actions = [createMockAction('save', 'Save')];

    const wrapper = mountActions(actions, { showAsGroup: 'grouped-no-borders' });

    const container = wrapper.find('div');
    expect(container.classes()).toContain('button-group');
    expect(container.classes()).not.toContain('with-border');
  });
  it('follows changes to the actions prop', async () => {
    const initialActions = [createMockAction('save', 'Save')];

    const wrapper = mountActions(initialActions);

    expect(wrapper.findAll('.v-btn')).toHaveLength(1);

    const newActions = [...initialActions, createMockAction('delete', 'Delete', 'trash-outline')];

    await wrapper.setProps({ actions: newActions });

    expect(wrapper.findAll('.v-btn')).toHaveLength(2);

    const buttons = wrapper.findAll('.v-btn');
    expect(buttons[0].text()).toContain('Save');
    expect(buttons[1].text()).toContain('Delete');
  });

  it('follows removed actions', async () => {
    const initialActions = [
      createMockAction('save', 'Save'),
      createMockAction('delete', 'Delete'),
      createMockAction('cancel', 'Cancel'),
    ];

    const wrapper = mountActions(initialActions);

    expect(wrapper.findAll('.v-btn')).toHaveLength(3);

    await wrapper.setProps({ actions: initialActions.slice(0, 2) });

    expect(wrapper.findAll('.v-btn')).toHaveLength(2);
  });

  it('hides when all actions are removed', async () => {
    const initialActions = [createMockAction('save', 'Save')];

    const wrapper = mountActions(initialActions);

    expect(wrapper.find('.v-btn').exists()).toBe(true);

    await wrapper.setProps({ actions: [] });

    // with no actions the component renders nothing
    expect(wrapper.find('.v-btn').exists()).toBe(false);
    expect(wrapper.find('div').exists()).toBe(false);
  });
  it('follows changes to a reactive actions ref', async () => {
    const actionsRef = <Ref<Action[]>>ref([createMockAction('save', 'Save')]);

    const wrapper = mountActions(actionsRef);

    expect(wrapper.findAll('.v-btn')).toHaveLength(1);

    actionsRef.value.push(createMockAction('delete', 'Delete', 'trash-outline'));
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll('.v-btn')).toHaveLength(2);
  });

  it('follows splice operations', async () => {
    const actionsRef = <Ref<Action[]>>(
      ref([
        createMockAction('save', 'Save'),
        createMockAction('delete', 'Delete'),
        createMockAction('cancel', 'Cancel'),
      ])
    );

    const wrapper = mountActions(actionsRef);

    expect(wrapper.findAll('.v-btn')).toHaveLength(3);

    actionsRef.value.splice(1, 1);
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll('.v-btn')).toHaveLength(2);
    expect(wrapper.findAll('.v-btn')[0].text()).toContain('Save');
    expect(wrapper.findAll('.v-btn')[1].text()).toContain('Cancel');
  });

  describe('breakpoints', () => {
    const labelAt = (width: number, thresholds?: Record<string, number>) => {
      vi.stubGlobal('innerWidth', width);
      const vuetify = createVuetify({ components, directives, display: thresholds ? { thresholds } : undefined });
      const action = new Action({
        value: {
          name: 'save',
          label: 'xs',
          showLabel: true,
          sm: { label: 'sm' },
          md: { label: 'md' },
          lg: { label: 'lg' },
          xl: { label: 'xl' },
        },
      });
      return withPlugins([vuetify], () => mountActions([action]))
        .find('.v-btn')
        .text();
    };

    afterEach(() => vi.unstubAllGlobals());

    it.each([
      { width: 599, label: 'xs' },
      { width: 600, label: 'sm' },
      { width: 839, label: 'sm' },
      { width: 840, label: 'md' },
      { width: 1145, label: 'lg' },
      { width: 1545, label: 'xl' },
      { width: 2200, label: 'xl' },
    ])('renders the options of $label at $width px with the default Vuetify thresholds', ({ width, label }) => {
      expect(labelAt(width)).toBe(label);
    });

    it("follows the application's display thresholds", () => {
      expect(labelAt(900, { md: 960, lg: 1280 })).toBe('sm');
      expect(labelAt(1000, { md: 960, lg: 1280 })).toBe('md');
    });
  });

  describe('defaultConfirm / defaultReject colour', () => {
    it.each([
      { confirm: true, reject: false, color: 'primary' },
      { confirm: false, reject: true, color: 'secondary' },
      { confirm: true, reject: true, color: 'primary' },
      { confirm: false, reject: false, color: undefined },
    ])('defaultConfirm $confirm, defaultReject $reject colours the button $color', ({ confirm, reject, color }) => {
      const action = createMockAction('save', 'Save');
      action.value.defaultConfirm = confirm;
      action.value.defaultReject = reject;

      const buttonComponent = mountActions([action]).findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('color')).toBe(color);
    });
  });

  describe('enabled / disabled', () => {
    it('disables the button when action.enabled is false', () => {
      const action = createMockAction('save', 'Save');
      action.access = 'disabled';

      const wrapper = mountActions([action]);

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('disabled')).toBe(true);
    });

    it('enables the button when action.enabled is true (default)', () => {
      const action = createMockAction('save', 'Save');

      const wrapper = mountActions([action]);

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('disabled')).toBe(false);
    });

    it('disables the button when the group holding the action is disabled', () => {
      const action = createMockAction('save', 'Save');
      const form = new Group({ save: action });
      form.access = 'disabled';

      const wrapper = mountActions([action]);

      expect(action.enabled).toBe(true);
      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('disabled')).toBe(true);
    });

    it('disables the button when a handler rejects it with canExecute()', async () => {
      const name = new Field({ value: '', validators: [new Validators.Required()] });
      const save = new Action({
        value: { name: 'save', label: 'Save', showLabel: true },
        actions: [new SubmitAction((): Group => form, vi.fn(), { invalid: 'disable' })],
      });
      const form: Group = new Group({ name, save });

      const wrapper = mountActions([save]);
      await flushPromises();

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(save.effectiveEnabled).toBe(true);
      expect(buttonComponent.props('disabled')).toBe(true);

      name.value = 'Ana';
      await flushPromises();
      expect(buttonComponent.props('disabled')).toBe(false);
    });
  });

  describe('busy', () => {
    it('disables the button and shows it loading until the run settles', async () => {
      const [action, release] = pendingAction();

      const wrapper = mountActions([action]);

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('disabled')).toBe(false);
      expect(buttonComponent.props('loading')).toBe(false);

      const run = action.execute();
      await nextTick();
      expect(buttonComponent.props('disabled')).toBe(true);
      expect(buttonComponent.props('loading')).toBe(true);

      release();
      await run;
      await nextTick();
      expect(buttonComponent.props('disabled')).toBe(false);
      expect(buttonComponent.props('loading')).toBe(false);
    });

    it('a click on a running action starts no second run', async () => {
      const [action, release] = pendingAction();
      const executeSpy = vi.spyOn(action, 'execute');

      const wrapper = mountActions([action]);

      await wrapper.find('.v-btn').trigger('click');
      await nextTick();
      expect(wrapper.find('button').attributes('disabled')).toBeDefined();

      await wrapper.find('.v-btn').trigger('click');
      release();
      await executeSpy.mock.results[0].value;
      expect(executeSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('with every response timing of the action handler', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const runningAction = (handler: (...args: any[]) => any) => {
      const fn = vi.fn(handler);
      return [
        new Action({ value: { name: 'save', label: 'Save', showLabel: true }, actions: [new ExecuteAction(fn)] }),
        fn,
      ] as const;
    };

    it.each([false, true])('a synchronous handler leaves the button ready (simple: %s)', async (simple) => {
      const [action, handler] = runningAction(() => 'done');
      const wrapper = mountActions([action], { simple });
      const button = wrapper.find('button');

      await button.trigger('click');
      await settleResponses();

      expect(handler).toHaveBeenCalledTimes(1);
      expect(button.attributes('disabled')).toBeUndefined();
      expect(button.attributes('aria-busy')).toBeUndefined();
      expect(wrapper.find('.v-btn--loading').exists()).toBe(false);

      await button.trigger('click');
      expect(handler).toHaveBeenCalledTimes(2);
    });

    describe.each([false, true])('simple: %s', (simple) => {
      it.each(RESPONSE_TIMINGS)(
        'a click runs the handler answered %s once and readies the button again',
        async (timing) => {
          const [action, handler] = runningAction(responder(timing, () => 'done'));
          const wrapper = mountActions([action], { simple });
          const button = wrapper.find('button');
          const rejections = collectUnhandledRejections();

          await button.trigger('click');
          if (answersOnLaterTask(timing)) {
            expect(button.attributes('disabled')).toBeDefined();
            if (simple) expect(button.attributes('aria-busy')).toBe('true');
            else expect(wrapper.find('.v-btn--loading').exists()).toBe(true);
            await button.trigger('click');
          }
          await settleResponses();

          expect(handler).toHaveBeenCalledTimes(1);
          expect(button.attributes('disabled')).toBeUndefined();
          expect(button.attributes('aria-busy')).toBeUndefined();
          expect(wrapper.find('.v-btn--loading').exists()).toBe(false);

          await button.trigger('click');
          await settleResponses();
          expect(handler).toHaveBeenCalledTimes(2);
          const failure = expect.any(ServerError);
          expect(await rejections.stop()).toEqual(isRejecting(timing) ? [failure, failure] : []);
        },
      );
    });
  });

  describe('bare vue-forms Action', () => {
    it('renders an action that carries only a label', () => {
      const action = new FormAction({ value: { label: 'Save' } });

      const wrapper = mountActions([action]);

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.text()).toContain('Save');
      expect(buttonComponent.props('variant')).toBe('tonal');
      expect(buttonComponent.props('disabled')).toBe(false);
    });

    it('executes an action that carries only a label on click', async () => {
      const executed = vi.fn();
      const action = new FormAction({ value: { label: 'Save' }, actions: [new ExecuteAction(executed)] });

      const wrapper = mountActions([action]);

      await wrapper.find('.v-btn').trigger('click');
      expect(executed).toHaveBeenCalledTimes(1);
    });
  });

  describe('visibility', () => {
    it.each([
      ['hidden', 'd-none'],
      ['invisible', 'invisible'],
    ] as const)('visibility %s adds the %s class', (visibility, cssClass) => {
      const action = createMockAction('save', 'Save');
      action.visibility = visibility;

      expect(mountActions([action]).find('.v-btn').classes()).toContain(cssClass);
    });

    it('renders no button when visibility is SUPPRESS', () => {
      const shownAction = createMockAction('save', 'Save');
      const suppressedAction = createMockAction('secret', 'Secret');
      suppressedAction.visibility = 'suppress';

      const wrapper = mountActions([shownAction, suppressedAction]);

      const buttons = wrapper.findAll('.v-btn');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].text()).toContain('Save');
    });

    it('adds no classes when visibility is FULL (default)', () => {
      const action = createMockAction('save', 'Save');

      const wrapper = mountActions([action]);

      const button = wrapper.find('.v-btn');
      expect(button.classes()).not.toContain('d-none');
    });
  });

  describe('passthroughAttrs', () => {
    it('passes extra attributes to v-btn', () => {
      const action = createMockAction('save', 'Save');
      action.value.passthroughAttrs = { block: true, rounded: 'lg' };

      const wrapper = mountActions([action]);

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('block')).toBe(true);
      expect(buttonComponent.props('rounded')).toBe('lg');
    });

    it('passthroughAttrs.color overrides the colour derived from defaultConfirm', () => {
      const action = createMockAction('save', 'Save');
      action.value.defaultConfirm = true;
      action.value.passthroughAttrs = { color: 'error' };

      const wrapper = mountActions([action]);

      const buttonComponent = wrapper.findComponent({ name: 'v-btn' });
      expect(buttonComponent.props('color')).toBe('error');
    });
  });
  describe('accessible name', () => {
    it('names an icon-only button with aria-label and title', () => {
      const action = createMockAction('save', 'Save', 'save-outline');
      action.value.showLabel = false;

      const button = mountActions([action]).find('button');
      expect(button.text()).not.toContain('Save');
      expect(button.attributes('aria-label')).toBe('Save');
      expect(button.attributes('title')).toBe('Save');
    });

    it('sets neither aria-label nor title on a button that shows its label', () => {
      const button = mountActions([createMockAction('save', 'Save', 'save-outline')]).find('button');

      expect(button.text()).toContain('Save');
      expect(button.attributes('aria-label')).toBeUndefined();
      expect(button.attributes('title')).toBeUndefined();
    });

    it('names the button at a breakpoint that hides the label', () => {
      const action = new Action({
        value: {
          name: 'save',
          label: 'Save',
          icon: 'save-outline',
          showLabel: true,
          showIcon: true,
          xs: { showLabel: false },
        },
      });

      const button = mountActions([action]).find('button');
      expect(button.attributes('aria-label')).toBe('Save');
      expect(button.attributes('title')).toBe('Save');
    });

    it('lets passthroughAttrs override aria-label and title', () => {
      const action = createMockAction('save', 'Save', 'save-outline');
      action.value.showLabel = false;
      action.value.passthroughAttrs = { 'aria-label': 'Save the document', title: 'Ctrl+S' };

      const button = mountActions([action]).find('button');
      expect(button.attributes('aria-label')).toBe('Save the document');
      expect(button.attributes('title')).toBe('Ctrl+S');
    });

    it('takes the plain text of a rich label', () => {
      const action = new Action({
        value: {
          label: new HtmlString('<b>Save</b> &amp; close') as unknown as string,
          icon: 'save-outline',
          showLabel: false,
          showIcon: true,
        },
      });

      const button = mountActions([action]).find('button');
      expect(button.attributes('aria-label')).toBe('Save & close');
      expect(button.attributes('title')).toBe('Save & close');
    });

    it('reads a label given as a function', () => {
      const action = new Action({ value: { label: () => 'Save', icon: 'save-outline', showLabel: false } });

      expect(mountActions([action]).find('button').attributes('aria-label')).toBe('Save');
    });

    it('sets no aria-label where the action has no label', () => {
      const action = new Action({ value: { icon: 'save-outline', showIcon: true } });

      expect(mountActions([action]).find('button').attributes('aria-label')).toBeUndefined();
    });
  });

  describe('simple', () => {
    const mountSimple = (actions: Action[], props: Partial<DfActionsProps> = {}) =>
      mountActions(actions, { simple: true, ...props });

    it('renders native buttons instead of v-btn', () => {
      const wrapper = mountSimple([createMockAction('save', 'Save'), createMockAction('cancel', 'Cancel')]);

      expect(wrapper.findComponent(VBtn).exists()).toBe(false);
      expect(wrapper.find('.v-btn').exists()).toBe(false);
      const buttons = wrapper.findAll('button.df-action-simple');
      expect(buttons).toHaveLength(2);
      expect(buttons[0].attributes('type')).toBe('button');
      expect(buttons[0].attributes('role')).toBeUndefined();
      expect(wrapper.find('.df-actions').classes()).toContain('df-actions--simple');
    });

    it('shows the icon and the label', () => {
      const button = mountSimple([createMockAction('save', 'Save', 'mdi-content-save')]).find('button');

      expect(button.findComponent(CachedIcon).props('name')).toBe('mdi-content-save');
      expect(button.text()).toBe('Save');
      expect(button.attributes('aria-label')).toBeUndefined();
      expect(button.attributes('title')).toBeUndefined();
    });

    it('honours showIcon and showLabel', () => {
      const action = createMockAction('save', 'Save', 'mdi-content-save');
      action.value.showIcon = false;

      const button = mountSimple([action]).find('button');
      expect(button.findComponent(CachedIcon).exists()).toBe(false);
      expect(button.text()).toBe('Save');
    });

    it('names a button that does not show its label with aria-label and title', () => {
      const action = new Action({
        value: { label: 'Save', icon: 'mdi-content-save', showLabel: true, showIcon: true, xs: { showLabel: false } },
      });

      const button = mountSimple([action]).find('button');
      expect(button.text()).toBe('');
      expect(button.attributes('aria-label')).toBe('Save');
      expect(button.attributes('title')).toBe('Save');
    });

    it('lets passthroughAttrs override aria-label and title', () => {
      const action = createMockAction('save', 'Save', 'mdi-content-save');
      action.value.showLabel = false;
      action.value.passthroughAttrs = { 'aria-label': 'Save the document', title: 'Ctrl+S', 'data-test': 'save' };

      const button = mountSimple([action]).find('button');
      expect(button.attributes('aria-label')).toBe('Save the document');
      expect(button.attributes('title')).toBe('Ctrl+S');
      expect(button.attributes('data-test')).toBe('save');
    });

    it('is disabled where the action is not executable', () => {
      const action = createMockAction('save', 'Save');
      action.access = 'disabled';

      expect(mountSimple([action]).find('button').attributes('disabled')).toBeDefined();
    });

    it('executes the action on click', async () => {
      const action = createMockAction('save', 'Save');
      const executeSpy = vi.spyOn(action, 'execute');

      await mountSimple([action]).find('button').trigger('click');
      expect(executeSpy).toHaveBeenCalledTimes(1);
    });

    it('is disabled and aria-busy while a run is in flight', async () => {
      const [action, release] = pendingAction();
      const wrapper = mountSimple([action]);
      const button = wrapper.find('button');
      expect(button.attributes('aria-busy')).toBeUndefined();

      const run = action.execute();
      await nextTick();
      expect(button.attributes('aria-busy')).toBe('true');
      expect(button.attributes('disabled')).toBeDefined();

      release();
      await run;
      await nextTick();
      expect(button.attributes('aria-busy')).toBeUndefined();
      expect(button.attributes('disabled')).toBeUndefined();
    });

    it('applies visibility', () => {
      const hidden = createMockAction('hidden', 'Hidden');
      hidden.visibility = 'hidden';
      const invisible = createMockAction('invisible', 'Invisible');
      invisible.visibility = 'invisible';
      const suppressed = createMockAction('suppressed', 'Suppressed');
      suppressed.visibility = 'suppress';

      const buttons = mountSimple([hidden, invisible, suppressed]).findAll('button');
      expect(buttons).toHaveLength(2);
      expect(buttons[0].classes()).toContain('d-none');
      expect(buttons[1].classes()).toContain('invisible');
    });

    it('keeps the grouping classes on the container', () => {
      const wrapper = mountSimple([createMockAction('save', 'Save')], { showAsGroup: 'grouped' });

      expect(wrapper.find('.df-actions').classes()).toEqual(
        expect.arrayContaining(['button-group', 'with-border', 'df-actions--simple']),
      );
    });

    it('renders a bare vue-forms Action', async () => {
      const execute = vi.fn();
      const action = new FormAction({ value: { label: 'Cancel' }, actions: [new ExecuteAction(execute)] });

      const button = mountSimple([action as Action]).find('button');
      expect(button.text()).toBe('Cancel');
      await button.trigger('click');
      expect(execute).toHaveBeenCalledTimes(1);
    });
  });
});
