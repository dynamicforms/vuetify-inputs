export interface SelectChoice {
  id: any;
  /** `RenderContent`, or a function answering it, so that it can follow the locale. Any other value is shown as
   * `String(value)`. */
  text: any;
  icon?: string;
}

/** One page of the choices matching a query: `choices` are shown, `total` is the number of all matches. With
 * `totalCapped`, `total` is a lower bound: the server stopped counting there. */
export interface SelectChoicesPage {
  choices: SelectChoice[];
  total: number;
  totalCapped?: boolean;
}

export type SelectFetchChoices<T1 = any, T2 = any> = (
  queryValue?: T1,
  idValue?: T2,
) => Promise<SelectChoice[] | SelectChoicesPage>;
