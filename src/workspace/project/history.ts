import { flushPendingSave } from '../core/state';
import { $, esc } from '../core/util';
import { language, locale, translateText } from '../../lib/i18n';
import { S, STORE, saveT } from '../core/state';
/* ---------- sample history ---------- */
/* One row of GET /api/samples/:id/history. */
type HistoryChange = { field: string; before: string; after: string };
type HistoryEntry = {
  created_at: string;
  actor_id: string | null;
  actor_name: string;
  type: string;
  changes: HistoryChange[];
};
type HistoryGroup = {
  actorId: string | null;
  actor: string;
  newest: number;
  oldest: number;
  entries: HistoryEntry[];
};
var historyFocus: HTMLElement | null = null;
var historyRequest = 0;
function closeHistory() {
  var shade = $('historyShade');
  if (!shade.classList.contains('on')) return;
  historyRequest++;
  shade.classList.remove('on');
  $('historyPanel').innerHTML = '';
  historyFocus?.focus();
  historyFocus = null;
}
function historyGroups(entries: HistoryEntry[]) {
  var groups: HistoryGroup[] = [];
  entries.forEach(function (entry) {
    var prior = groups[groups.length - 1],
      time = new Date(entry.created_at).getTime();
    if (
      prior &&
      prior.actorId === entry.actor_id &&
      prior.actor === entry.actor_name &&
      prior.newest - time <= 4 * 60 * 60 * 1000
    ) {
      prior.oldest = time;
      prior.entries.push(entry);
    } else
      groups.push({
        actorId: entry.actor_id,
        actor: entry.actor_name,
        newest: time,
        oldest: time,
        entries: [entry],
      });
  });
  return groups;
}
function historyChanges(entries: HistoryEntry[]) {
  var changes = new Map<string, { field: string; before: string; after: string }>();
  entries
    .slice()
    .reverse()
    .forEach(function (entry) {
      entry.changes.forEach(function (change) {
        var old = changes.get(change.field);
        if (old) old.after = change.after;
        else
          changes.set(change.field, {
            field: change.field,
            before: change.before,
            after: change.after,
          });
      });
    });
  return Array.from(changes.values()).filter(function (change) {
    return change.before !== change.after;
  });
}
function historyTime(time: number | string) {
  return new Date(time).toLocaleString(locale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
function historyField(field: string) {
  return field
    .split(' · ')
    .map(function (part) {
      var step = /^Bước (\d+)$/.exec(part);
      if (step) return (language() === 'en' ? 'Step' : 'Bước') + ' ' + step[1];
      var chem = /^Hóa chất (\d+)$/.exec(part);
      if (chem) return (language() === 'en' ? 'Chemical' : 'Hóa chất') + ' ' + chem[1];
      return translateText(part);
    })
    .join(' · ');
}
/** A custom field: its name, unit and values are the user's own text, so English leaves them alone. */
function customField(field: string): { label: string; name: string } | null {
  const match = /^(Bước \d+) · Trường riêng · ([^]*)$/.exec(field);
  if (!match) return null;
  const kind = language() === 'en' ? 'Custom field' : 'Trường riêng';
  return { label: historyField(match[1]) + ' · ' + kind + ' · ', name: match[2] };
}
async function openHistory(id: string, trigger: HTMLElement) {
  var request = ++historyRequest;
  historyFocus = trigger;
  $('historyShade').classList.add('on');
  var panel = $('historyPanel');
  panel.innerHTML =
    '<div class="history-head"><div><small>' +
    esc(translateText('Lịch sử chỉnh sửa')) +
    '</small><h2>' +
    (language() === 'en' ? 'Sample' : 'Mẫu') +
    ' ' +
    esc(trigger.closest('td')!.querySelector('input')!.value) +
    '</h2></div><button class="history-close" data-close-history aria-label="' +
    esc(translateText('Đóng lịch sử')) +
    '">×</button></div><div class="history-body">' +
    esc(translateText('Đang tải…')) +
    '</div>';
  (panel.querySelector('[data-close-history]') as HTMLElement | null)?.focus();
  try {
    flushPendingSave();
    if (!(await STORE.flush()))
      throw new Error('Dữ liệu chưa lưu. Hãy thử lại trước khi xem lịch sử mới nhất.');
    var entries = await STORE.sampleHistory(id);
    if (request !== historyRequest || !$('historyShade').classList.contains('on')) return;
    var body = panel.querySelector('.history-body');
    if (!entries.length) {
      body.innerHTML =
        '<p class="mt">' +
        esc(translateText('Chưa có lịch sử kể từ khi tính năng này được bật.')) +
        '</p>';
      return;
    }
    var hgs = historyGroups(entries),
      lastAt = Math.max.apply(
        null,
        hgs.map(function (g) {
          return g.newest;
        }),
      );
    body.innerHTML =
      '<p class="history-last">' +
      esc(translateText('Cập nhật lần cuối')) +
      ': <b>' +
      historyTime(lastAt) +
      '</b></p>' +
      hgs
        .map(function (group) {
          var changes = historyChanges(group.entries),
            created = group.entries.some(function (x) {
              return x.type === 'created';
            });
          return (
            '<section class="history-event"><h3>' +
            esc(group.actor || translateText('Người dùng đã xóa')) +
            (created
              ? ' · ' + esc(translateText('Tạo mẫu'))
              : ' · ' + esc(translateText('Chỉnh sửa'))) +
            '</h3><time>' +
            historyTime(group.oldest) +
            (historyTime(group.oldest) !== historyTime(group.newest)
              ? ' – ' + historyTime(group.newest)
              : '') +
            '</time>' +
            (changes.length
              ? changes
                  .map(function (change) {
                    const own = customField(change.field);
                    const value = (text: string) =>
                      own ? '<bdi translate="no">' + esc(text) + '</bdi>' : esc(text);
                    return (
                      '<div class="history-change"><b>' +
                      (own
                        ? esc(own.label) + '<bdi translate="no">' + esc(own.name) + '</bdi>'
                        : esc(historyField(change.field))) +
                      '</b><span>' +
                      esc(translateText('Trước')) +
                      ': ' +
                      value(change.before || '—') +
                      '</span><strong>' +
                      esc(translateText('Sau')) +
                      ': ' +
                      value(change.after || '—') +
                      '</strong></div>'
                    );
                  })
                  .join('')
              : '<p>' + esc(translateText('Đã tạo mẫu.')) + '</p>') +
            '</section>'
          );
        })
        .join('');
  } catch (error) {
    if (request === historyRequest)
      panel.querySelector('.history-body')!.textContent =
        (error as Error).message || 'Không tải được lịch sử.';
  }
}

export { closeHistory, openHistory };
