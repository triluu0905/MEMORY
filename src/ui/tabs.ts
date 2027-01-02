import { iconSvg } from './icon.js';

/** The tab row under a screen title: the project screen and the lab page draw the same one.
    text, label and hint are HTML or attribute text written by the caller; href must be safe. */
export type Tab = {
  href: string;
  icon: string;
  text: string;
  on: boolean;
  hint?: string;
  count?: number;
};

export const tabsBar = (label: string, tabs: Tab[]) =>
  '<nav class="ptabs" role="tablist" aria-label="' +
  label +
  '">' +
  tabs
    .map(
      (tab) =>
        '<a role="tab" aria-selected="' +
        tab.on +
        '" class="ptab' +
        (tab.on ? ' on' : '') +
        (tab.hint ? '" title="' + tab.hint : '') +
        '" href="' +
        tab.href +
        '">' +
        iconSvg(tab.icon) +
        '<span class="pl"><b>' +
        tab.text +
        '</b>' +
        (tab.hint ? '<small>' + tab.hint + '</small>' : '') +
        '</span>' +
        (tab.count === undefined ? '' : '<span class="cnt">' + tab.count + '</span>') +
        '</a>',
    )
    .join('') +
  '</nav>';
