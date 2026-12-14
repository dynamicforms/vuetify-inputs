<template>
  <v-text-field
    v-if="isRendered && !clientRendered"
    :class="[densityClass, visibilityClass]"
    :model-value="chosenText"
    v-bind="{ ...withoutAutofocus(vuetifyBindings), ...inputAttrs(0) }"
    readonly
  >
    <template #label="labelData"><df-label :data="labelData" /></template>
    <template #message="{ message }">
      <df-input-hint :message="message" />
    </template>
  </v-text-field>
  <component
    :is="taggable ? 'v-combobox' : 'v-autocomplete'"
    v-else-if="isRendered"
    ref="dfSelectRef"
    v-model="selected"
    :class="[densityClass, visibilityClass, { 'df-select-multirow': isMultiline, 'df-select-single': !multiple }]"
    :style="{ '--df-select-search-width': searchText ? `${searchText.length + 1}ch` : '2px' }"
    :items="options"
    :return-object="false"
    chips
    :auto-select-first="true"
    :closable-chips="allowNull || (multiple && selected.length > 1)"
    :clearable="offersClear"
    :multiple="multiple"
    :loading="loading"
    :hide-selected="false"
    :menu="menuOpen"
    :menu-props="menuProps"
    :list-props="listProps"
    :search="autocompleteSearch"
    :custom-filter="answerFilter"
    v-bind="{ ...withoutAutofocus(vuetifyBindings), ...inputAttrs(chipCount()) }"
    @update:search="onSearch"
    @update:menu="onUpdateMenu"
    @update:model-value="onSelect"
    @click:clear="onClear"
    @focus="inputFocused = true"
    @blur="onInputBlur"
    @mousedown.capture="onMouseDown($event)"
    @keydown.capture="onKeydownCapture($event)"
    @compositionend.capture="onCompositionEnd"
    @input.capture="keptClosed = false"
  >
    <template #chip="{ internalItem: item, index }">
      <v-chip
        :key="item.value"
        label
        size="small"
        class="d-flex align-middle"
        :class="{ 'df-select-rich-chip': isRich(item.raw?.content) }"
        :variant="multiple ? 'tonal' : 'text'"
        :closable="false"
      >
        <template #prepend>
          <cached-icon v-if="item.raw?.icon" class="me-1" :name="item.raw.icon" aria-hidden="true" />
        </template>
        <span :id="chipTextId(index)" :class="{ 'text-body-large': !multiple }">
          <messages-widget v-if="isRich(item.raw?.content)" :message="[choiceRenderable(item.raw.content)]" />
          <template v-else>{{ item.title }}</template>
        </span>
        <!-- VChip's own close button passes its label through Vuetify's locale function, which reads it as a key -->
        <template v-if="multiple && (allowNull || selected.length > 1)" #append>
          <button
            type="button"
            class="v-chip__close"
            :aria-label="t('RemoveChoice', { choice: item.title })"
            @click="chipCloseClick($event, item.value)"
            @keydown="chipCloseKeydown($event, item.value)"
          >
            <v-icon icon="$delete" size="x-small" />
          </button>
        </template>
      </v-chip>
    </template>
    <template #label="labelData">
      <df-label :data="labelData" />
    </template>

    <template #item="{ props: prps, internalItem: item, index }">
      <v-list-item
        :id="optionId(index)"
        v-choice-label="isRich(item.raw?.content)"
        v-option-item="item"
        v-bind="optionProps(prps)"
        :class="{ 'df-select-option--highlighted': isHighlighted(item) }"
      >
        <template #prepend>
          <span v-if="item.raw?.icon" class="me-1">
            <cached-icon class="action-icon" :name="item.raw.icon" aria-hidden="true" />
          </span>
        </template>
        <template v-if="isRich(item.raw?.content)" #title>
          <messages-widget :message="[choiceRenderable(item.raw.content)]" />
        </template>
      </v-list-item>
    </template>
    <template #no-data>
      <v-list-item class="df-select-no-data" @vue:mounted="menuEmpty = true" @vue:unmounted="menuEmpty = false">
        <template #title><messages-widget :message="[noDataMessage()]" /></template>
      </v-list-item>
    </template>
    <template v-if="shownCounts" #append-item>
      <div v-if="!menuEmpty" role="option" aria-disabled="true" aria-selected="false" class="df-select-choices-notice">
        {{ choicesNotice(shownCounts) }}
      </div>
    </template>
    <template #loader="{ color, isActive }">
      <v-progress-linear :active="isActive" :color="color" height="2" indeterminate :aria-label="t('Loading')" />
    </template>
    <template #message="{ message }">
      <df-input-hint :message="message" />
    </template>
    <template v-if="offersClear" #clear="clearData">
      <slot
        v-if="$slots.clear"
        name="clear"
        v-bind="{
          ...clearData,
          props: { ...clearControlProps(clearData.props, vuetifyBindings.label), tabindex: clearTabindex },
        }"
      />
      <df-clear-button v-else :field="clearData.props" :label="vuetifyBindings.label" :tabindex="clearTabindex" />
    </template>
    <template v-if="$slots['append-inner']" #append-inner="props">
      <slot name="append-inner" v-bind="props" />
    </template>
    <template v-if="$slots['prepend-inner']" #prepend-inner="props">
      <slot name="prepend-inner" v-bind="props" />
    </template>
  </component>
</template>

<script setup lang="ts">
import { castArray, isEqual, unionBy } from 'lodash-es';
import {
  computed,
  type Directive,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowReactive,
  shallowRef,
  toRefs,
  unref,
  useAttrs,
  useId,
  type VNode,
  watch,
} from 'vue';
import { CachedIcon } from 'vue-cached-icon';
import { VAutocomplete, VCombobox } from 'vuetify/components';

import { DfSelectProps } from './dynamicforms-component-props';
import {
  BaseEmits,
  defaultBaseProps,
  DfInputHint,
  DfLabel,
  HtmlString,
  MessagesWidget,
  RenderableValue,
  renderContentText,
  SelectChoice,
  translate,
  useInputBase,
} from './helpers';
import { isAutofocusRequested, useAutofocus, withoutAutofocus } from './helpers/autofocus';
import { clearControlProps } from './helpers/clear-control';
import { useClientRendered } from './helpers/client-rendered';
import DfClearButton from './helpers/df-clear-button.vue';
import { DfSelectMenuTransition } from './helpers/df-select-menu-transition';
import {
  choiceContent,
  choiceText,
  convertItems,
  fetchedChoices,
  fetchedCounts,
  getSelectedChoices,
  multipleCompliantValue,
  uncoveredIds,
  updateSelectedFromValue,
} from './helpers/df-select.helper';

// the attributes reach the input through inputAttrs()
defineOptions({ inheritAttrs: false });

const propsWithDefaults = withDefaults(defineProps<DfSelectProps>(), {
  ...defaultBaseProps,
  choices: undefined,
  multiple: false,
  allowTags: false,
  allowNull: true,
  fetchChoices: undefined,
  noDataText: undefined,
  minQueryLength: 0,
  minQueryText: undefined,
  fetchDebounce: 0,
});

const { choices, multiple, allowTags: taggable, allowNull } = toRefs(propsWithDefaults);

interface Emits extends BaseEmits {
  (e: 'update:modelValueDisplay', value: SelectChoice[]): any;
}

const emits = defineEmits<Emits>();
defineSlots<{
  'append-inner'?: (props: any) => any;
  clear?: (props: any) => any;
  'prepend-inner'?: (props: any) => any;
}>();

const t = translate;

// a choice text rendered as content rather than as plain text
function isRich(text: unknown): boolean {
  return typeof choiceContent(text) !== 'string';
}

// read on every render, so that a function follows what it answers
function choiceRenderable(text: unknown): RenderableValue {
  return new RenderableValue(() => choiceContent(text));
}

// The accessible name of an option with rendered content: the text of its title, a line break and a block read as a
// space. Without it, the name runs the lines together.
function setChoiceLabel(el: HTMLElement, rich: boolean) {
  const title = el.querySelector('.v-list-item-title');
  if (rich && title) el.setAttribute('aria-label', renderContentText(new HtmlString(title.innerHTML)));
  else el.removeAttribute('aria-label');
}
const vChoiceLabel: Directive<HTMLElement, boolean> = {
  mounted: (el, { value }) => setChoiceLabel(el, value),
  updated: (el, { value }) => setChoiceLabel(el, value),
};

const dfSelectRef = ref<InstanceType<typeof VAutocomplete> | InstanceType<typeof VCombobox> | null>(null);

const {
  densityClass,
  isRendered,
  touched,
  value: resultingValue,
  visibilityClass,
  vuetifyBindings,
} = useInputBase(propsWithDefaults, emits);
useAutofocus(() => isAutofocusRequested(propsWithDefaults.passthroughAttrs));

// on the server and until it renders in the browser, the select is a text field holding the chosen choices' text:
// Vuetify's autocomplete keeps its menu in memory after a server render
const clientRendered = useClientRendered();
const inBrowser = typeof window !== 'undefined';
const selected = ref<any>(null);
const takeLoaded = ref(false);
const loaded = ref<SelectChoice[]>([]);
const loadedChoices = computed<SelectChoice[]>(() => (unref(takeLoaded) ? unref(loaded) : unref(choices) || []));

// sets the choices the select offers; they take the place of the choices prop
function setLoaded(list: SelectChoice[]) {
  loaded.value = list;
  takeLoaded.value = true;
}

// Number of fetchChoices calls in flight that resolve ids held by the value (resolveValueChoices()).
const resolvingValue = ref(0);
// The choices for the value are not known yet while they are being fetched, and on the server for a select with
// fetchChoices, which does not fetch there.
const valueChoicesPending = computed(
  () => resolvingValue.value > 0 || (propsWithDefaults.fetchChoices !== undefined && !inBrowser),
);

function currentValue() {
  return multipleCompliantValue(resultingValue.value, multiple.value);
}

// The loaded choices and, for every id of the value that none of them covers, a choice whose text is the id: the
// select shows the value it holds and does not drop those ids from it. An id whose text is blank gets no choice: an
// option and a chip without text have no accessible name. A taggable select shows such ids by itself.
const displayChoices = computed<SelectChoice[]>(() => {
  const loadedList = loadedChoices.value;
  const mcVal = currentValue();
  if (taggable.value || mcVal == null || valueChoicesPending.value) return loadedList;
  const unknown = uncoveredIds(loadedList, mcVal).filter((val) => String(val).trim() !== '');
  if (!unknown.length) return loadedList;
  return [...loadedList, ...unknown.map((val): SelectChoice => ({ id: val, text: String(val) }))];
});

// The blank ids of a multiple value that no choice covers. The select shows no selection for them, and its writes
// keep them in the value.
function withHiddenIds(ids: any[]): any[] {
  const mcVal = currentValue();
  if (taggable.value || !multiple.value || mcVal == null) return ids;
  const hidden = uncoveredIds(displayChoices.value, mcVal).filter((val) => !ids.includes(val));
  return hidden.length ? [...ids, ...hidden] : ids;
}

const options = computed(() => convertItems(displayChoices.value));

const attrs = useAttrs();
const generatedId = `input-${useId()}`;
const fieldId = () => String(attrs.id ?? (vuetifyBindings.value as Record<string, unknown>).id ?? generatedId);
const chipTextId = (index: number) => `${fieldId()}-choice-${index}`;
// the number of chips the select shows
function chipCount(): number {
  const shown = selected.value;
  if (shown == null) return 0;
  return Array.isArray(shown) ? shown.length : 1;
}

/**
 * The attributes the application passes, the field's id, and the input's aria-describedby: the chips' text, then
 * Vuetify's message row while it is rendered, then the application's aria-describedby. An input that shows the
 * chosen choices as chips holds no text of its own, so the chips describe it. Read on every render.
 */
function inputAttrs(chips: number): Record<string, unknown> {
  const id = fieldId();
  const bindings = vuetifyBindings.value as Record<string, unknown>;
  const hasMessages = !!bindings.hint || !!bindings.errorMessages;
  const describedBy = [
    ...Array.from({ length: chips }, (_, index) => chipTextId(index)),
    hasMessages ? `${id}-messages` : undefined,
    bindings['aria-describedby'],
    attrs['aria-describedby'],
  ].filter(Boolean);
  return {
    ...attrs,
    id,
    'aria-describedby': describedBy.length ? describedBy.join(' ') : undefined,
    'aria-activedescendant': activeDescendant.value ?? attrs['aria-activedescendant'],
  };
}
// the clear button is offered under allowNull to a select that accepts input; Vuetify shows it while there is a value
const offersClear = computed(() => allowNull.value && !vuetifyBindings.value.readonly);
// The menu's list is a listbox only while it shows options; a list (role list) does not allow aria-multiselectable,
// which the autocomplete passes in either case. The no-data item is mounted while the list shows no options.
const menuEmpty = ref(false);
const listProps = computed(() => ({ 'aria-multiselectable': multiple.value && !menuEmpty.value ? true : undefined }));
const chosenText = computed(() =>
  getSelectedChoices(displayChoices.value, currentValue())
    .map((choice) => choiceText(choice.text))
    .join(', '),
);
const searchText = ref<string | null>(null);
// The search text passed to Vuetify, never null: a single autocomplete that loses focus with a null search text clears
// its selection.
const autocompleteSearch = computed(() => searchText.value ?? '');
const fetchCounterGlobal = ref(0);
const isMultiline = ref(false);
// Number of query fetches in flight.
const searching = ref(0);
const loading = computed(() => searching.value > 0 || resolvingValue.value > 0);
// a query fetch waiting for fetchDebounce
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const debouncePending = ref(false);
// Set from the moment a query fetch's choices are taken until the next tick. Vuetify opens the menu of a focused field
// when choices arrive for an empty menu; that opening loads nothing again.
let justLoaded = false;

function fetchesChoices(): boolean {
  return !choices.value && propsWithDefaults.fetchChoices !== undefined;
}

function isShortQuery(query: any): boolean {
  return fetchesChoices() && String(query ?? '').length < propsWithDefaults.minQueryLength;
}

// the content the menu shows when it has no choices to show
function noDataMessage(): RenderableValue {
  if (isShortQuery(searchText.value)) {
    return new RenderableValue(
      propsWithDefaults.minQueryText ?? t('MinQuery', { count: propsWithDefaults.minQueryLength }),
    );
  }
  if (loading.value || debouncePending.value) return new RenderableValue(t('Loading'));
  return new RenderableValue(propsWithDefaults.noDataText ?? t('NoChoices'));
}

// the counts of the last query fetch answered with a page; null after one answered with a list or not fetched
const fetchedPage = ref<ReturnType<typeof fetchedCounts>>(null);
// the search text of the last query fetch that answered, and the ids of its choices; null while the loaded choices
// answer no search
const answeredQuery = ref<string | null>(null);
const answeredIds = shallowRef(new Set<any>());
// The menu shows the choices fetchChoices answered for the search text: the server matches them, Vuetify's filter by
// the search text does not apply to them. While the search text waits for its answer, Vuetify filters the loaded
// choices.
const showsAnswer = computed(
  () =>
    fetchesChoices() &&
    !debouncePending.value &&
    searching.value === 0 &&
    answeredQuery.value === String(searchText.value ?? ''),
);
// Vuetify's filter for an answered search text: the answered choices match it, the chosen choices it did not return do
// not; undefined is Vuetify's own filter
const answerFilter = computed(() => {
  if (!showsAnswer.value) return undefined;
  const ids = answeredIds.value;
  return (_value: string, _query: string, item?: { value: any }) => ids.has(item?.value);
});
// the counts while the menu is to show a notice: the menu shows a page that holds fewer choices than its total
const shownCounts = computed(() => {
  const counts = fetchedPage.value;
  return counts && showsAnswer.value && counts.total > counts.shown ? counts : null;
});

function choicesNotice(counts: { shown: number; total: number; capped: boolean }): string {
  return t(counts.capped ? 'ChoicesShownCapped' : 'ChoicesShown', { shown: counts.shown, total: counts.total });
}

if (choices.value?.length && propsWithDefaults.fetchChoices !== undefined) {
  console.warn('Both choices and fetchChoices are set. Only one of them should be set.');
}

let emittedDisplay: SelectChoice[] | null = null;

function emitModelValueDisplay() {
  if (valueChoicesPending.value) return;
  const display = getSelectedChoices(displayChoices.value, currentValue());
  if (emittedDisplay !== null && isEqual(display, emittedDisplay)) return;
  emittedDisplay = display;
  emits('update:modelValueDisplay', display);
}

// sets what the select shows; the value is not written
function syncSelected(value: any) {
  updateSelectedFromValue(value, selected, multiple.value, taggable.value, displayChoices.value);
}

const setResultingValueGuard = ref(false);
// Number of writes into the value. A write onSelect() defers is dropped when another write is made before it.
let writeCount = 0;

// The only place the select writes into the value; the select shows the written value. It is called from the user's
// edits only: setting the select up, mounting it, loading choices or a value set from outside leave the value as it is.
function setResultingValue(newValue: any) {
  syncSelected(newValue);
  writeCount++;
  setResultingValueGuard.value = true;
  try {
    resultingValue.value = newValue;
  } finally {
    // A write the control does not take verbatim never reaches the guarded watch: restore the chips from what the
    // control holds. Deep comparison: multiple selection reads back as a new array. Next tick: under v-model the parent
    // passes modelValue back on re-render; an earlier read reverts the write, and the two swap values without end.
    nextTick(() => {
      const current = currentValue();
      if (!isEqual(current, newValue)) {
        syncSelected(current);
      }
      setResultingValueGuard.value = false;
    });
  }
}

function getFullWidth(item: HTMLElement | null) {
  if (!item) return 0;
  const rect = item.getBoundingClientRect();
  const style = window.getComputedStyle(item);

  return rect.width + parseFloat(style.marginLeft) + parseFloat(style.marginRight);
}

function checkMultiline() {
  if (multiple.value && allowNull.value && selected.value != null && selected.value.length > 0 && dfSelectRef.value) {
    const dfSelect = dfSelectRef.value.$el;
    const inputWidth = dfSelect.querySelector('.v-input__control')?.clientWidth;
    const container = dfSelect.querySelector('.v-field__input');
    const items = container.querySelectorAll('.v-autocomplete__selection, .v-combobox__selection');

    const style = window.getComputedStyle(container);
    let selectedWidth = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);

    items.forEach((item: HTMLElement) => {
      selectedWidth += getFullWidth(item);
    });

    const clearableWidth = getFullWidth(dfSelect.querySelector('.v-field .v-field__clearable'));
    const appendWidth = getFullWidth(dfSelect.querySelector('.v-field .v-field__append-inner'));
    const chipGap = 2;
    isMultiline.value = inputWidth - selectedWidth - items.length * chipGap - appendWidth < clearableWidth;
  } else {
    isMultiline.value = false;
  }
}

function onMouseDown(event: MouseEvent) {
  keptClosed.value = false;
  // a mousedown on a chip's close button or inside it
  const target = event.target;
  if (target instanceof HTMLElement && target.closest('.v-chip__close')) {
    event.stopPropagation();
    event.preventDefault();
  }
}

// the keys the autocomplete ignores during an IME composition
const COMPOSITION_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Enter', 'Escape', 'Tab', ' '];

// Without allowNull, Backspace and Delete on the search input do not reach the autocomplete while they would remove
// the last choice: the only chip of a multiple select, or a single select's choice while no text is typed. The key
// still edits the typed text. Returns whether the key was kept from the autocomplete.
function keepsLastChoice(event: KeyboardEvent): boolean {
  if (allowNull.value || (event.key !== 'Backspace' && event.key !== 'Delete')) return false;
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.type === 'hidden') return false;
  if (chipCount() > 1 || (!multiple.value && target.value !== '')) return false;
  event.stopPropagation();
  return true;
}

// Set from the end of an IME composition until the next task.
let compositionEnded = false;
function onCompositionEnd() {
  compositionEnded = true;
  setTimeout(() => {
    compositionEnded = false;
  });
}

// Keys of an IME composition are left to the input.
function onKeydownCapture(event: KeyboardEvent) {
  if (keepsLastChoice(event) || event.isComposing) return;
  if (event.keyCode === 229 && compositionEnded) {
    // The autocomplete reads isComposing only: a key that ends a composition, e.g. Safari's Enter, does not reach it.
    if (COMPOSITION_KEYS.includes(event.key)) event.stopPropagation();
    return;
  }
  if (onKeyBeforeLanding(event, false) || onMenuKey(event, false)) return;
  onClosedMenuKey(event);
}

// Keys pressed while the menu opens act as they do once it has opened: Vuetify focuses an option only after the menu
// has entered (and drops a key pressed while it is hidden), so navigation keys are held until then and Tab/Enter act
// on the option those keys reach.
// the step of the arrow key that opens the menu, until the next task: 1 for ArrowDown, -1 for ArrowUp
let openingStep = 0;
// from the menu's opening until it has entered
let landingPending = false;
// the step of the arrow key that opened the menu; 0 for a menu without a landing
let landingStep = 0;
// the option the landing focuses instead of Vuetify's: the option toggled with Enter before the landing
let landingTarget: { value: any } | null = null;
let heldKeys: string[] = [];
// set by a key other than a held or dropped key while the landing is pending
let keysAfterOpening = false;
let userFocus: Element | null = null;
// set from the menu's entering until the held keys have been sent
let releasing = false;
// set while a held key is sent: the key is not held again
let sendingKey = false;
// counts the menu's openings and closes; a release of held keys stops once the count changes
let landingGeneration = 0;

const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'];
// the keys that move the focus among the options; held while an option is to hold the focus
const NAVIGATION_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
// keys an option that holds the focus ignores; dropped while an option is to hold the focus
const OPTION_INERT_KEYS = ['ArrowLeft', 'ArrowRight', 'Delete'];
// ms Vuetify waits for the virtual scroll to mount an option it focuses
const OPTION_FOCUS_TIMEOUT = 500;

function awaitLanding(pending: boolean, step = 0) {
  landingGeneration++;
  releasing = false;
  landingPending = pending;
  landingStep = step;
  landingTarget = null;
  heldKeys = [];
  keysAfterOpening = false;
  userFocus = null;
}

// Resolves once the focus has left `from`, or after Vuetify's limit for focusing an option the virtual scroll has yet
// to mount.
function focusLeaves(from: Element | null): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      document.removeEventListener('focusin', done, true);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, OPTION_FOCUS_TIMEOUT);
    document.addEventListener('focusin', done, true);
    if (document.activeElement !== from) done();
  });
}

// whether Vuetify is still to focus an option: the focus is on `from` while the option the held keys reach is another
function focusPending(from: Element | null, count: number): boolean {
  const state = selectState();
  const item = state?.menu ? reachedItem(state, count) : null;
  return !!item && document.activeElement === from && focusedItem()?.value !== item.value;
}

/** Sends the held keys one at a time, each once Vuetify has moved the focus for the one before (virtual scroll). */
async function releaseHeldKeys() {
  const generation = landingGeneration;
  releasing = true;
  const landing = document.activeElement;
  if (focusPending(landing, 0)) await focusLeaves(landing);
  while (generation === landingGeneration && heldKeys.length) {
    const key = heldKeys[0];
    const from = document.activeElement;
    sendingKey = true;
    try {
      from?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    } finally {
      sendingKey = false;
    }
    if (focusPending(from, 1)) await focusLeaves(from);
    if (generation === landingGeneration && heldKeys[0] === key) heldKeys.shift();
  }
  if (generation === landingGeneration) awaitLanding(false);
}

// Records where the user's key has left the focus, once the key's handlers have run.
function trackUserFocus() {
  queueMicrotask(() => {
    if (landingPending) userFocus = document.activeElement;
  });
}

// A key while the landing is pending, on the input or in the menu. Returns whether the key was taken.
function onKeyBeforeLanding(event: KeyboardEvent, fromMenu: boolean): boolean {
  if (!landingPending || sendingKey || MODIFIER_KEYS.includes(event.key)) return false;
  // while held keys are sent, the focus moves from the input to the options
  const onInput = (!fromMenu && event.target === searchInput()) || releasing;
  const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
  const navigation = NAVIGATION_KEYS.includes(event.key);
  const plain = !event.altKey && !event.ctrlKey && !event.metaKey;
  const holding = heldKeys.length > 0 || landingTarget !== null;
  // without a landing, an option holds the focus from the first arrow key on
  const holds = landingStep !== 0 ? !keysAfterOpening : holding || (arrow && menuHidden());
  if (onInput && (navigation || OPTION_INERT_KEYS.includes(event.key)) && plain && holds) {
    event.preventDefault();
    event.stopPropagation();
    if (navigation) heldKeys.push(event.key);
    return true;
  }
  if (landingStep === 0 && !holding) return false;
  if (landingStep !== 0) trackUserFocus();
  if (keysAfterOpening) return false;
  const confirms = (event.key === 'Tab' || event.key === 'Enter') && !event.shiftKey;
  const state = selectState();
  const item = onInput && confirms && state?.menu && plain ? reachedItem(state) : null;
  if (!state || !item) {
    // without a landing no focus is to be restored
    if (landingStep !== 0) keysAfterOpening = true;
    heldKeys = [];
    landingTarget = null;
    return false;
  }
  event.stopPropagation();
  if (event.key === 'Tab') {
    if (!isChosen(item)) state.select(item, true);
    state.search = '';
    tabOnFromInput(event, state);
  } else if (multiple.value) {
    event.preventDefault();
    state.select(item, !isChosen(item));
    state.search = '';
    // the landing focuses the toggled option; keys held until then move on from it
    heldKeys = [];
    landingTarget = { value: item.value };
  } else {
    event.preventDefault();
    if (!isChosen(item)) state.select(item, true);
    state.search = '';
    closeMenu(state);
  }
  return true;
}

// the index of the first option from `from` on in the direction of `step` that takes the focus, past the list's ends
function navigableIndex(items: any[], from: number, step: number): number {
  for (let offset = 0; offset < items.length; offset += 1) {
    const index = (((from + offset * step) % items.length) + items.length) % items.length;
    const item = items[index];
    if (item && item.type !== 'divider' && item.type !== 'subheader' && !item.props?.disabled) return index;
  }
  return -1;
}

/** The option the first `count` held keys reach, following Vuetify's keyboard model; null without options. */
function reachedItem(state: SelectState, count = heldKeys.length): any {
  const items = state.filteredItems;
  const target = landingTarget;
  const focused = focusedItem();
  const keys = heldKeys.slice(0, count);
  if (!landingStep && !target && !focused && !keys.length) return null;
  let index = focused ? items.findIndex((item) => item.value === focused.value) : -1;
  if (index < 0 && target) index = items.findIndex((item) => item.value === target.value);
  if (index < 0) index = state.isPristine ? items.findIndex((item) => isChosen(item)) : -1;
  if (index < 0) {
    if (landingStep) index = movedIndex(items, -1, landingStep > 0 ? 'ArrowDown' : 'ArrowUp');
    else if (keys.length) index = movedIndex(items, -1, keys.shift()!);
  }
  if (index < 0) return null;
  keys.forEach((key) => {
    index = movedIndex(items, index, key);
  });
  return items[index] ?? null;
}

// the index of the option a navigation key moves the focus to from `index`; from -1 it lands on the first or last one
function movedIndex(items: any[], index: number, key: string): number {
  const step = key === 'ArrowDown' || key === 'Home' ? 1 : -1;
  if (index < 0 || key === 'Home' || key === 'End') return navigableIndex(items, step > 0 ? 0 : items.length - 1, step);
  return navigableIndex(items, index + step, step);
}

// the item of the option in the menu that holds the focus
function focusedItem(): any {
  const option = document.activeElement?.closest('.v-list-item');
  return option && menuContent?.contains(option) ? (optionItems.get(option) ?? null) : null;
}

// whether the menu is mounted and not shown yet: its options take no focus
function menuHidden(): boolean {
  return menuContent?.style.visibility === 'hidden';
}

// once the menu has entered, after Vuetify's landing
function onMenuAfterEnter() {
  if (!landingPending || releasing) return;
  const focus = userFocus;
  const target = landingTarget;
  if (keysAfterOpening) {
    awaitLanding(false);
    if (focus instanceof HTMLElement && focus.isConnected && focus !== document.activeElement) focus.focus();
    return;
  }
  if (target) {
    const option = Array.from(menuContent?.querySelectorAll('.v-list-item') ?? []).find(
      (el) => optionItems.get(el)?.value === target.value,
    );
    if (option instanceof HTMLElement) option.focus();
  }
  void releaseHeldKeys();
}

// a value set from outside the component: its choices are resolved and the select shows it
watch(
  resultingValue,
  (newValue: any) => {
    if (setResultingValueGuard.value) return;
    const mcVal = multipleCompliantValue(newValue, multiple.value);
    resolveValueChoices(mcVal);
    syncSelected(mcVal);
  },
  { deep: true },
);
// Number of selections onSelect() has yet to write. Until then the select shows the selection, not the value.
let selectsPending = 0;
// choices loaded, replaced or resolved for the value: the select shows the value against them
watch(displayChoices, () => {
  if (!selectsPending) syncSelected(currentValue());
});
watch([displayChoices, valueChoicesPending, resultingValue], emitModelValueDisplay, { deep: true });

watch(selected, () => nextTick(checkMultiline), { deep: true });

// the chips wrap differently once the field's width changes; a change of its height alone leaves the layout as it is
let observedWidth = 0;
const resizeObserver =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (width === observedWidth) return;
        observedWidth = width;
        checkMultiline();
      });

function searchInput(): HTMLInputElement | null {
  const root: Element | undefined = dfSelectRef.value?.$el;
  return root instanceof Element ? root.querySelector<HTMLInputElement>('input:not([type="hidden"])') : null;
}

// Vuetify's item of every option element in the menu
const optionItems = new WeakMap<Element, any>();
// the option elements in the menu by their id; the virtual scroll mounts only the options in view
const renderedOptions = shallowReactive(new Map<string, Element>());
const renderedIds = new WeakMap<Element, string>();
function trackOption(el: HTMLElement, item: any) {
  optionItems.set(el, item);
  const previous = renderedIds.get(el);
  if (previous === el.id) return;
  if (previous !== undefined && renderedOptions.get(previous) === el) renderedOptions.delete(previous);
  renderedIds.set(el, el.id);
  renderedOptions.set(el.id, el);
}
function untrackOption(el: HTMLElement) {
  const id = renderedIds.get(el);
  if (id !== undefined && renderedOptions.get(id) === el) renderedOptions.delete(id);
  renderedIds.delete(el);
}
const vOptionItem: Directive<HTMLElement, any> = {
  mounted: (el, { value }) => trackOption(el, value),
  updated: (el, { value }) => trackOption(el, value),
  unmounted: (el) => untrackOption(el),
};
const optionId = (index: number) => `${fieldId()}-option-${index}`;

// the autocomplete's or combobox's exposed state
interface SelectState {
  menu: boolean;
  isPristine: boolean;
  search: string;
  filteredItems: any[];
  select: (item: any, set?: boolean | null) => void;
}

function selectState(): SelectState | null {
  return (dfSelectRef.value as unknown as SelectState | null) ?? null;
}

// Whether the menu is open. After a key closes it, it opens again only on the user's action (typing, a click, a key
// that opens it): choices that arrive later do not open it.
const menuOpen = ref(false);
const keptClosed = ref(false);
function onUpdateMenu(open: boolean) {
  if (open && keptClosed.value) return;
  const opening = open && !menuOpen.value;
  menuOpen.value = open;
  if (opening) awaitLanding(true, openingStep);
  if (!open) awaitLanding(false);
  if (opening) loadOnOpen();
}

// An opening menu loads the choices for the search text again, unless they are being fetched, wait for fetchDebounce or
// have just been loaded: the loaded choices may be the value's choices only, or out of date.
function loadOnOpen() {
  if (!fetchesChoices() || searching.value > 0 || debouncePending.value || justLoaded) return;
  queryOptions(searchText.value, undefined, true);
}

// the option that holds the focus in the menu, moved there with the arrow keys
const focusedOption = ref<any>(null);
function onMenuFocusin(event: FocusEvent) {
  const option = event.target instanceof Element ? event.target.closest('.v-list-item') : null;
  focusedOption.value = option ? (optionItems.get(option) ?? null) : null;
}
function onMenuFocusout(event: FocusEvent) {
  const next = event.relatedTarget;
  if (!(next instanceof Element) || !next.closest('.v-list-item')) focusedOption.value = null;
}

// the first option that is not disabled, while text is typed into the input
function firstMatch(state: SelectState): any {
  if (state.isPristine) return null;
  return state.filteredItems.find((item) => item.type === 'item' && !item.props?.disabled) ?? null;
}

/**
 * The option the keyboard highlights in the open menu: the option that holds the focus, else, while text is typed into
 * the input, the first match. Tab and Enter act on it.
 */
function highlightedItem(state: SelectState, target: EventTarget | null): any {
  if (target instanceof Element && target !== searchInput()) {
    const option = target.closest('.v-list-item');
    return option ? (optionItems.get(option) ?? null) : null;
  }
  return firstMatch(state);
}

// highlightedItem() for the rendered menu
const highlighted = computed(() => {
  const state = selectState();
  if (!state?.menu) return null;
  return focusedOption.value ?? firstMatch(state);
});
const isHighlighted = (item: any) => highlighted.value != null && highlighted.value.value === item.value;
// the highlighted option's id while the input has the focus and the option is rendered
const inputFocused = ref(false);
const activeDescendant = computed(() => {
  const item = highlighted.value;
  const state = selectState();
  if (!inputFocused.value || item == null || !state) return undefined;
  const index = state.filteredItems.findIndex((it) => it.value === item.value);
  if (index < 0) return undefined;
  const id = optionId(index);
  return renderedOptions.has(id) ? id : undefined;
});

// Vuetify marks the first match as active, as it does a chosen option: the first match is marked as highlighted instead
function optionProps(props: Record<string, any>): Record<string, any> {
  if (!('active' in props)) return props;
  const rest = { ...props };
  delete rest.active;
  return rest;
}

function isChosen(item: any): boolean {
  const shown = selected.value;
  return Array.isArray(shown) ? shown.includes(item.value) : shown === item.value;
}

// closes the menu with the focus in the input; it stays closed until the user opens it
function closeMenu(state: SelectState) {
  searchInput()?.focus();
  keptClosed.value = true;
  state.menu = false;
}

// Set from a Tab that closes the menu until the next task: the browser moves the focus after the field has re-rendered.
const closingByTab = ref(false);
// the clear button is out of the tab order while the menu is open, so that Tab moves past the field
const clearTabindex = computed(() => (menuOpen.value || closingByTab.value ? -1 : undefined));

// the menu's overlay content element while it is mounted
let menuContent: HTMLElement | null = null;

// Closes the menu on Tab or Shift+Tab; the browser then moves the focus from the input. The close counts as a mousedown
// outside the menu: otherwise Vuetify focuses the input once the menu has closed, also after a browser that moves the
// focus first (Firefox) has moved it to an element of the field, such as a chip's close button.
function closeOnTab(state: SelectState) {
  const clickOutside = (menuContent as any)?._clickOutside;
  if (clickOutside) clickOutside.lastMousedownWasOutside = true;
  keptClosed.value = true;
  closingByTab.value = true;
  setTimeout(() => {
    closingByTab.value = false;
  });
  state.menu = false;
}

// A Tab that has picked its option goes on from the input. Neither the menu nor the select sees it: the select would
// pick its first match of the typed text. The page does (a dialog's focus trap).
function tabOnFromInput(event: KeyboardEvent, state: SelectState) {
  event.stopPropagation();
  searchInput()?.focus();
  closeOnTab(state);
  const root: Element | undefined = dfSelectRef.value?.$el;
  const relayed = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
  root?.parentElement?.dispatchEvent(relayed);
  if (relayed.defaultPrevented) event.preventDefault();
}

/**
 * Tab, Shift+Tab, Enter and Escape while the menu is open, from the input or from an option. Tab picks the highlighted
 * option (a multiple select only adds it) and closes the menu; the browser moves the focus on from the input.
 * Shift+Tab closes the menu without a pick. Enter toggles the highlighted option of a multiple select, and picks it and
 * closes the menu of a single select. A key that confirms an option clears the typed text. After Tab, Shift+Tab, Enter
 * or Escape the menu stays closed until the user opens it. Returns whether the key was taken.
 */
function onMenuKey(event: KeyboardEvent, fromMenu: boolean): boolean {
  const state = selectState();
  if (!state?.menu || event.altKey || event.ctrlKey || event.metaKey) return false;
  if (!fromMenu && event.target !== searchInput()) return false;
  if (event.key === 'Escape') {
    keptClosed.value = true;
    return false;
  }
  if (event.key === 'Tab') {
    if (event.shiftKey) {
      event.stopPropagation();
      searchInput()?.focus();
      closeOnTab(state);
      return true;
    }
    const item = highlightedItem(state, event.target);
    if (item) {
      if (!isChosen(item)) state.select(item, true);
      state.search = '';
    }
    if (!fromMenu) {
      closeOnTab(state);
      return true;
    }
    tabOnFromInput(event, state);
    return true;
  }
  if (event.key !== 'Enter' || event.shiftKey) return false;
  const item = highlightedItem(state, event.target);
  if (!item) return false;
  event.preventDefault();
  event.stopPropagation();
  if (multiple.value) {
    state.select(item, !isChosen(item));
    state.search = '';
    if (fromMenu && event.currentTarget instanceof Element) focusOption(event.currentTarget, item.value);
  } else {
    if (!isChosen(item)) state.select(item, true);
    state.search = '';
    closeMenu(state);
  }
  return true;
}

function onInputBlur() {
  touched.value = true;
  inputFocused.value = false;
}

// A key on the input that opens the closed menu lets it open again after a key closed it.
function onClosedMenuKey(event: KeyboardEvent) {
  const state = selectState();
  if (!state || state.menu || event.target !== searchInput()) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter') keptClosed.value = false;
  if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !event.altKey && !event.ctrlKey && !event.metaKey) {
    // the menu opens on this key, and Vuetify lands the focus in it once it has entered
    openingStep = event.key === 'ArrowDown' ? 1 : -1;
    setTimeout(() => {
      openingStep = 0;
    });
  }
}

// Focuses the option of `value` in `menu` once the menu shows the options for the emptied search text, if rendered.
function focusOption(menu: Element, value: any) {
  setTimeout(() => {
    const options = menu.querySelectorAll('.v-list-item');
    const option = Array.from(options).find((el) => optionItems.get(el)?.value === value);
    if (option instanceof HTMLElement) option.focus();
  });
}

const menuProps = {
  maxHeight: '400',
  contentClass: 'df-component',
  contentProps: {
    onKeydownCapture: (event: KeyboardEvent) => onKeyBeforeLanding(event, true) || onMenuKey(event, true),
    onFocusin: onMenuFocusin,
    onFocusout: onMenuFocusout,
    onVnodeMounted: (vnode: VNode) => {
      menuContent = vnode.el as HTMLElement;
    },
    onVnodeUnmounted: () => {
      menuContent = null;
    },
  },
  transition: { component: DfSelectMenuTransition },
  onAfterEnter: onMenuAfterEnter,
};

watch(
  () => dfSelectRef.value?.$el as Element | undefined,
  (el) => {
    resizeObserver?.disconnect();
    observedWidth = 0;
    if (el instanceof Element) resizeObserver?.observe(el);
  },
);
onBeforeUnmount(() => {
  awaitLanding(false);
  resizeObserver?.disconnect();
  cancelDebounce();
});
watch(
  () => vuetifyBindings.value.readonly,
  (readonly) => {
    if (readonly) cancelDebounce();
  },
);

// a changed minQueryLength applies to the search text as it is
watch(
  () => propsWithDefaults.minQueryLength,
  () => {
    if (inBrowser) queryOptions(searchText.value, undefined, true);
  },
);

// The search text the select reports. One that equals the current search text is no new query: Vuetify reports an
// empty search text on mount and after a selection, and null and '' are both no search text.
function onSearch(query: any) {
  if (String(query ?? '') === String(searchText.value ?? '')) return;
  queryOptions(query, undefined);
}

function resetQuery() {
  if (searchText.value != null && searchText.value.length > 0) {
    searchText.value = null;
    queryOptions();
  }
}

// Vuetify reports a clear as a selection of nothing and emits click:clear after it: the write waits a tick, and
// onClear() writes in its place. A taggable select keeps the search text: a single combobox selects as it is typed.
function onSelect(/* val: any */) {
  if (vuetifyBindings.value.readonly) return;
  selectsPending++;
  if (!taggable.value) resetQuery();
  const writesBefore = writeCount;
  nextTick(() => {
    selectsPending--;
    if (writeCount !== writesBefore) return;
    const mcVal = multipleCompliantValue(
      multiple.value && Array.isArray(selected.value) ? withHiddenIds(selected.value) : selected.value,
      multiple.value,
    );
    if (keepsValue(mcVal)) {
      syncSelected(currentValue());
      return;
    }
    setResultingValue(mcVal);
  });
}

// the clear button is offered under allowNull only
function onClear() {
  if (vuetifyBindings.value.readonly) return;
  setResultingValue(null);
}

// closing the last chip of a multiple select leaves an empty array; returns whether the chip was removed
function chipClose(event: Event, itemValue: any): boolean {
  event.stopPropagation();
  if (vuetifyBindings.value.readonly) return false;
  const remaining =
    multiple.value && Array.isArray(selected.value) ? selected.value.filter((v) => v !== itemValue) : [];
  if (!allowNull.value && !remaining.length) return false;
  const mcVal = multipleCompliantValue(withHiddenIds(remaining), multiple.value);
  setResultingValue(mcVal);
  return true;
}

function chipCloseClick(event: MouseEvent, itemValue: any) {
  event.preventDefault();
  chipClose(event, itemValue);
}

// Enter and Space on a chip's close button remove the chip; the autocomplete does not see the key, as its Enter opens
// the menu. A held Space removes one chip only. Focus moves to the close button of the chip that takes the removed
// one's place, else to the input.
function chipCloseKeydown(event: KeyboardEvent, itemValue: any) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const button = event.currentTarget as Element;
  event.preventDefault();
  if (event.key === ' ' && event.repeat) {
    event.stopPropagation();
    return;
  }
  const root: Element | undefined = dfSelectRef.value?.$el;
  const buttons = root ? Array.from(root.querySelectorAll('.v-chip__close')) : [];
  const index = buttons.indexOf(button);
  if (!chipClose(event, itemValue)) return;
  nextTick(() => {
    const remaining = root ? Array.from(root.querySelectorAll<HTMLElement>('.v-chip__close')) : [];
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next) next.focus();
    else dfSelectRef.value?.focus();
  });
}

function cancelDebounce() {
  if (debounceTimer !== null) clearTimeout(debounceTimer);
  debounceTimer = null;
  debouncePending.value = false;
}

// Without allowNull, a selection of a multiple select keeps its last choice: the menu toggles a selected option off.
// onSelect() does not write such a selection.
function keepsValue(selection: any): boolean {
  return !allowNull.value && multiple.value && isEmptyValue(selection);
}

// The ids of the chosen choices: of the selection while onSelect() has yet to write it, unless the value is kept,
// else of the value and the selection.
function chosenIds(): any[] {
  const sources = selectsPending && !keepsValue(selected.value) ? [selected.value] : [currentValue(), selected.value];
  return sources.flatMap((val) => (val == null ? [] : castArray(val)));
}

// The loaded choices reduced to the chosen ones; a query fetch in flight is dropped.
function keepChosenChoices() {
  fetchCounterGlobal.value++;
  fetchedPage.value = null;
  answeredQuery.value = null;
  const ids = chosenIds();
  setLoaded(loadedChoices.value.filter((choice) => ids.includes(choice.id)));
}

function isEmptyValue(value: any): boolean {
  return value == null || (Array.isArray(value) && !value.length);
}

/**
 * Sets the search text and loads the choices for it. A query shorter than minQueryLength is not fetched: the loaded
 * choices are reduced to the chosen ones, and a non-empty `idValue` is fetched at once for its choices only. With
 * fetchDebounce, the fetch of a non-empty query waits until the query has not changed for that long, unless
 * `immediate` is set.
 */
function queryOptions(queryValue?: any, idValue?: any, immediate = false): void {
  if (vuetifyBindings.value.readonly) return;
  searchText.value = queryValue;
  if (!fetchesChoices()) return;
  cancelDebounce();
  if (isShortQuery(queryValue)) {
    keepChosenChoices();
    if (!isEmptyValue(idValue)) fetchQuery(queryValue, idValue, true);
    return;
  }
  const delay = propsWithDefaults.fetchDebounce;
  // an emptied search text is one action, not typing: it is fetched at once
  if (immediate || !(delay > 0) || String(queryValue ?? '') === '') {
    fetchQuery(queryValue, idValue);
    return;
  }
  debouncePending.value = true;
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    debouncePending.value = false;
    fetchQuery(queryValue, idValue);
  }, delay);
}

// With `chosenOnly`, only the fetched choices of the value are taken.
async function fetchQuery(queryValue: any, idValue: any, chosenOnly = false): Promise<void> {
  const fetchChoices = propsWithDefaults.fetchChoices;
  if (fetchChoices === undefined) return;
  const fetchCounter = ++fetchCounterGlobal.value;
  searching.value++;
  try {
    const answer = await fetchChoices(queryValue, idValue);
    if (fetchCounter !== fetchCounterGlobal.value) return;
    const fetched = fetchedChoices(answer);
    // an answer for the ids of the value is not a page of the matches
    const searchAnswer = !chosenOnly && isEmptyValue(idValue);
    fetchedPage.value = searchAnswer ? fetchedCounts(answer) : null;
    if (!chosenOnly) {
      answeredQuery.value = String(queryValue ?? '');
      answeredIds.value = new Set(fetched.map((choice) => choice.id));
    }
    const ids = chosenOnly ? chosenIds() : [];
    const newChoices = chosenOnly ? fetched.filter((choice) => ids.includes(choice.id)) : fetched;
    // Taken after the fetch, from the chosen ids: choices resolveValueChoices() loaded while this call was in flight
    // and the choice of a selection onSelect() has yet to write must survive the search results replacing the rest.
    // The fetched choices keep their order, so that a list loaded again while the menu is open does not move its
    // options; the chosen choices the fetch did not return lead.
    const missing = uncoveredIds(newChoices, chosenIds());
    const selectedChoices = getSelectedChoices(loadedChoices.value, missing);
    setLoaded(unionBy([...selectedChoices, ...newChoices], 'id'));
    justLoaded = true;
    nextTick(() => {
      justLoaded = false;
    });
  } catch (error) {
    // a failed fetch leaves the choices as they are; a rejection out of here would be unhandled
    console.error(error);
  } finally {
    searching.value--;
  }
}

/**
 * Loads the choices for the ids in `mcVal` that loadedChoices has none for, through fetchChoices' idValue. Returns
 * null when there is nothing to load: no fetchChoices, a taggable select (its value is not limited to choices), or
 * every id already has its choice. An id fetchChoices returns no choice for is shown with a choice whose text is the
 * id (displayChoices).
 */
function resolveValueChoices(mcVal: any): Promise<void> | null {
  const fetchChoices = propsWithDefaults.fetchChoices;
  if (fetchChoices === undefined || taggable.value || mcVal == null) return null;
  const unresolved = uncoveredIds(loadedChoices.value, mcVal);
  if (!unresolved.length) return null;
  resolvingValue.value++;
  return (async () => {
    try {
      const newChoices = fetchedChoices(await fetchChoices(undefined, multiple.value ? unresolved : unresolved[0]));
      setLoaded(unionBy([...loadedChoices.value, ...newChoices], 'id'));
    } catch (error) {
      console.error(error);
    } finally {
      resolvingValue.value--;
    }
  })();
}

// Starting settings: with fetchChoices, the ids of the value are resolved into their choices. Anything else - an
// empty value, a taggable select - goes through queryOptions() with the value as idValue, `null` for an empty value.
// On the server nothing is fetched: the server does not wait for a fetch, so its result would not reach the HTML.
if (propsWithDefaults.fetchChoices !== undefined && inBrowser) {
  const startValue = currentValue();
  if (!resolveValueChoices(startValue)) queryOptions(undefined, isEmptyValue(startValue) ? null : startValue, true);
}
syncSelected(currentValue());
emitModelValueDisplay();
</script>

<style scoped>
/* Vuetify gives the search input a minimum width of 64px, which wraps it under a long chip of a single select before
   anything is typed. The input's minimum width is the text typed into it plus a character, up to the width of the
   field, and the caret's 2px while it is empty: it stays beside the chip while the text fits there, and wraps to a line
   of its own when it does not */
.df-select-single :deep(.v-field__input > input) {
  min-width: min(var(--df-select-search-width), 100%);
}

/* The highlighted option, which Tab and Enter act on: a ring in the theme's primary colour and the focus overlay. A
   chosen option is shown by the activated overlay alone. */
.v-list-item.df-select-option--highlighted {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.v-list-item.df-select-option--highlighted > :deep(.v-list-item__overlay) {
  opacity: calc(var(--v-focus-opacity) * var(--v-theme-overlay-multiplier));
}

.v-list-item--active.df-select-option--highlighted > :deep(.v-list-item__overlay) {
  opacity: calc((var(--v-activated-opacity) + var(--v-focus-opacity)) * var(--v-theme-overlay-multiplier));
}

/* the notice after the options, in the muted text colour */
.df-select-choices-notice {
  padding: 8px 16px;
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  cursor: default;
  user-select: none;
}

.v-chip.df-select-rich-chip {
  height: auto;
  min-height: var(--v-chip-height);
  padding-block: 2px;
  white-space: normal;
}

.df-select-multirow :deep(.v-field__clearable) {
  position: absolute;
}

.df-select-multirow :deep(.v-field__append-inner) {
  margin-top: 24px;
}

.df-select-multirow :deep(.v-autocomplete .v-field:not(.v-field--focused) input) {
  min-width: 24px;
}
</style>
