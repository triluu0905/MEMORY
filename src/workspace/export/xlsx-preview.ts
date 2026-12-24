import { $, esc } from '../core/util';
import { xlsxSheets } from './zip-xlsx';
/* ---------- EXCEL PREVIEW: the sheets of the workbook, each with its first rows ---------- */
var ROWS = 4;
var ticket = 0;
async function paintSheets(): Promise<void> {
  var host = $('xsheets') as HTMLElement | null;
  if (!host) return;
  var mine = ++ticket,
    sheets: any[];
  try {
    sheets = await xlsxSheets();
  } catch (e) {
    if (mine === ticket) host.innerHTML = '<p class="xs-n">Không xem trước được tệp Excel.</p>';
    return;
  }
  if (mine !== ticket || !host.isConnected) return;
  $('xinfo').textContent = sheets.length + ' trang tính';
  host.innerHTML = sheets
    .map(function (s) {
      if (s.raw)
        return (
          '<section class="xs"><h3>' +
          esc(s.name) +
          '</h3><p class="xs-n">Bảng trình bày đầy đủ từng bước, từng mẫu, kèm ảnh nếu có.</p></section>'
        );
      var head = s.head ? s.rows[0] : null,
        body = head ? s.rows.slice(1) : s.rows;
      function row(r, tag) {
        return (
          '<tr>' +
          r
            .map(function (v) {
              return '<' + tag + '>' + esc(v == null ? '' : v) + '</' + tag + '>';
            })
            .join('') +
          '</tr>'
        );
      }
      return (
        '<section class="xs"><h3>' +
        esc(s.name) +
        '</h3><p class="xs-n">' +
        body.length +
        ' dòng</p><div class="xs-t" tabindex="0" role="region" aria-label="' +
        esc(s.name) +
        '"><table>' +
        (head ? '<thead>' + row(head, 'th') + '</thead>' : '') +
        '<tbody>' +
        body
          .slice(0, ROWS)
          .map(function (r) {
            return row(r, 'td');
          })
          .join('') +
        '</tbody></table></div></section>'
      );
    })
    .join('');
}
export { paintSheets };
