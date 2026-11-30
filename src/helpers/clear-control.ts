import { nextTick } from 'vue';

import { translate } from './translations';

/** The `props` of Vuetify's `clear` slot: the field's handlers for its clear control. */
export interface FieldClearProps {
  onClick?: (event: Event) => void;
  onFocus?: (event: FocusEvent) => void;
  onBlur?: (event: FocusEvent) => void;
  tabindex?: number;
}

/** The attributes of a clear control that is a button in the tab order. */
export interface ClearControlProps {
  /** `Clear {label}` (translatable key `ClearField`) */
  'aria-label': string;
  onClick: (event: Event) => void;
  /** Enter and Space clear the field; the field does not see the key */
  onKeydown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
}

// whether the focus moves between the clear control and the input of the same field
function fromOwnControl(event: FocusEvent): boolean {
  const other = event.relatedTarget;
  const field = event.currentTarget instanceof Element ? event.currentTarget.closest('.v-field') : null;
  return other instanceof HTMLElement && other.matches('input, textarea') && !!field?.contains(other);
}

/**
 * The attributes of a field's clear button, named `Clear {label}`. Enter and Space clear the field and do not reach the
 * field, whose Enter opens a select's menu; a held Space clears once. Called while a component renders.
 */
export function clearControlProps(field: FieldClearProps, label: string): ClearControlProps {
  const onClick = (event: Event) => field.onClick?.(event);
  return {
    'aria-label': translate('ClearField', { label }).trim(),
    onClick,
    onKeydown: (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onClick(event);
    },
    onFocus: (event: FocusEvent) => {
      if (!fromOwnControl(event)) {
        field.onFocus?.(event);
        return;
      }
      // from the field's own input the field reports the input's blur first: the focus waits for that render
      const button = event.currentTarget;
      nextTick(() => {
        if (button === document.activeElement) field.onFocus?.(event);
      });
    },
    onBlur: (event: FocusEvent) => {
      // to the field's own input the field stays focused
      if (!fromOwnControl(event)) field.onBlur?.(event);
    },
  };
}
