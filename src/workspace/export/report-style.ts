import { selClass } from '../../ui/field';
/* Template, font and text size of the report. Preview, PDF and PNG all copy the wrapper, so they match. */
const FONTS: [string, string][] = [
  ['app', 'Mặc định'],
  ['times', 'Times New Roman'],
  ['arial', 'Arial'],
];
const TEMPLATES: [string, string][] = [
  ['std', 'Tiêu chuẩn'],
  ['art', 'Bài báo khoa học'],
  ['biz', 'Thống kê số liệu'],
];
const SIZES: [string, string][] = [
  ['s', 'Nhỏ'],
  ['m', 'Vừa'],
  ['l', 'Lớn'],
];

function select(key: string, label: string, options: [string, string][], value: string) {
  return (
    '<label><span>' +
    label +
    '</span><select data-menu="1" ' +
    selClass() +
    ' data-xy="' +
    key +
    '" style="width:100%">' +
    options
      .map(
        ([k, name]) =>
          '<option value="' + k + '"' + (k === value ? ' selected' : '') + '>' + name + '</option>',
      )
      .join('') +
    '</select></label>'
  );
}

/** The two pickers on the export page. */
function styleHTML(font: string, size: string) {
  return select('font', 'Font chữ', FONTS, font) + select('size', 'Cỡ chữ', SIZES, size);
}

/** The template picker. */
function tplHTML(tpl: string) {
  return select('tpl', 'Mẫu báo cáo', TEMPLATES, tpl);
}

function styled(html: string, font: string, size: string, tpl = 'std') {
  // An article is set in a serif face until the writer picks another.
  var face = tpl === 'art' && font === 'app' ? 'times' : font;
  return '<div class="rp-z rp-' + tpl + ' rp-f-' + face + ' rp-s-' + size + '">' + html + '</div>';
}

export { styled, styleHTML, tplHTML };
