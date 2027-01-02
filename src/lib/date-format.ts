/** How the open lab writes dates. No imports here, so the save code can set it without a page. */
export type DateFormat = 'dd/mm/yyyy' | 'mm/dd/yyyy' | 'yyyy-mm-dd';
export const DATE_FORMATS: DateFormat[] = ['dd/mm/yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd'];
let format: DateFormat = 'dd/mm/yyyy';
/** The open lab's choice; anything else (a personal project) means DD/MM/YYYY. */
export const setDateFormat = (value?: string | null): void => {
  format = DATE_FORMATS.find((item) => item === value) ?? 'dd/mm/yyyy';
};
export const dateFormat = (): DateFormat => format;
