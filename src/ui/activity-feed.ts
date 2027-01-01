/* The change log as a list: used by the project Overview tab and the main overview. */
import { esc } from '../workspace/core/util';
import { showDate } from './date';

export function feedList(entries: { m?: string; t?: number }[]): string {
  return (
    '<ul class="feed">' +
    entries
      .map(function (l) {
        return (
          '<li>' +
          esc(
            String(l.m || '')
              .replace(/<\/?b>/g, '')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>'),
          ) +
          '<span class="t">' +
          showDate(l.t || null) +
          '</span></li>'
        );
      })
      .join('') +
    '</ul>'
  );
}
