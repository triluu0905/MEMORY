import { cardHead } from '../../ui/card-head';
import { iconSvg } from '../../ui/icon';
import { iptClass, selClass } from '../../ui/field';
import { btnClass, xClass } from '../../ui/button';
import { pageHead } from '../../ui/page-head';
import { go, href, route } from '../core/route';
import { E, chartSVG, charts, findC } from './chart-plot';
import { crumb, spaceName } from '../shell/topbar';
import { PAL, TPL } from './chart-engine';
import type { Chart } from './chart-types';
import { all, codeOf, findP } from '../core/tree';
import { $, emptyBlock, esc } from '../core/util';
import { save } from '../core/state';
/* --- chart views --- */
function vChart() {
  var ch = route.id ? findC(route.id) : null;
  if (route.id && !ch) {
    go('chart');
    return '<div class="view"></div>';
  }
  return ch ? vChartEd(ch) : vChartLib();
}
function vChartLib() {
  crumb([spaceName(), 'Biểu đồ']);
  var grp: string[] = [];
  Object.keys(TPL).forEach(function (k) {
    if (grp.indexOf(TPL[k].grp) < 0) grp.push(TPL[k].grp);
  });
  var cs = charts();
  return (
    '<div class="view chv">' +
    pageHead('Biểu đồ', 'Chọn mẫu, nhập dữ liệu. Biểu đồ tự cập nhật.') +
    '<div class="card">' +
    cardHead({ title: 'Biểu đồ của bạn', note: cs.length + ' biểu đồ' }) +
    '<div class="clib">' +
    (cs.length
      ? cs
          .map(function (c) {
            var p = c.project ? findP(c.project) : null;
            return (
              '<a class="cthumb" href="' +
              esc(href('chart', c.id)) +
              '"><div class="tsvg">' +
              chartSVG(c, 320, 190, true).svg +
              '</div><div class="tm"><span class="cs">' +
              TPL[c.tpl].sym +
              '</span><div><b>' +
              esc(c.name) +
              '</b><small>' +
              (p ? codeOf(p) + ' · ' + esc(p.name) : 'Chưa gắn dự án') +
              '</small></div></div></a>'
            );
          })
          .join('')
      : emptyBlock('chart', 'Chưa có biểu đồ', 'Chọn mẫu bên dưới để tạo.', undefined, true)) +
    '</div></div>' +
    grp
      .map(function (g) {
        return (
          '<div><div class="tagm" style="margin:0 0 8px">' +
          g +
          '</div><div class="tgal">' +
          Object.keys(TPL)
            .filter(function (k) {
              return TPL[k].grp === g;
            })
            .map(function (k) {
              var t = TPL[k];
              return (
                '<button class="tcard" data-act="newChart" data-k="' +
                k +
                '"><span class="cs big2">' +
                t.sym +
                '</span><b>' +
                t.name +
                '</b><small>' +
                t.desc +
                '</small><span class="go">Tạo biểu đồ ' +
                iconSvg('right') +
                '</span></button>'
              );
            })
            .join('') +
          '</div></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function sheetHTML(ch: Chart) {
  var e = E(ch);
  return (
    e
      .tables(ch)
      .map(function (t) {
        var rows = (ch.data[t.k] = ch.data[t.k] || []);
        return (
          '<div class="sheet"><div class="shh"><b>' +
          t.name +
          '</b><span class="sp"></span>' +
          (t.dyn
            ? '<button ' +
              btnClass(['sm']) +
              ' data-act="addSer">' +
              iconSvg('plus') +
              'Cột</button>'
            : '') +
          '<button ' +
          btnClass(['sm']) +
          ' data-act="addRow" data-t="' +
          t.k +
          '">' +
          iconSvg('plus') +
          'Dòng</button><button ' +
          btnClass(['sm', 'dg']) +
          ' data-act="clrSheet" data-t="' +
          t.k +
          '">' +
          iconSvg('trash') +
          'Xóa</button></div><div class="shw"><table class="grid"><thead><tr><th class="rn">#</th>' +
          t.cols
            .map(function (c, j) {
              return (
                '<th>' +
                (t.dyn
                  ? '<input class="hdr" data-hdr="' +
                    j +
                    '" value="' +
                    esc(c[1]) +
                    '">' +
                    (j > 1
                      ? '<button ' +
                        xClass() +
                        ' data-act="delSer" data-j="' +
                        (j - 1) +
                        '" aria-label="Xóa cột">×</button>'
                      : '')
                  : esc(c[1])) +
                '<span class="cl">' +
                String.fromCharCode(65 + j) +
                '</span></th>'
              );
            })
            .join('') +
          '<th class="rn"></th></tr></thead><tbody>' +
          rows
            .map(function (r, i) {
              return (
                '<tr><td class="rn">' +
                (i + 1) +
                '</td>' +
                t.cols
                  .map(function (c, j) {
                    return (
                      '<td><input data-sh="' +
                      t.k +
                      '|' +
                      i +
                      '|' +
                      j +
                      '" value="' +
                      esc(r[j] == null ? '' : r[j]) +
                      '"' +
                      (c[0] === 'n' ? ' class="txt"' : ' inputmode="decimal"') +
                      '></td>'
                    );
                  })
                  .join('') +
                '<td class="rn"><button ' +
                xClass() +
                ' data-act="delRow" data-t="' +
                t.k +
                '" data-i="' +
                i +
                '" aria-label="Xóa dòng">×</button></td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div></div>'
        );
      })
      .join('') +
    '<p class="mt">Mẹo: sao chép vùng dữ liệu từ Excel rồi dán (Ctrl+V) vào một ô bất kỳ. Enter để xuống dòng.</p>'
  );
}
function setHTML(ch: Chart) {
  var s = ch.set,
    e = E(ch),
    t = TPL[ch.tpl],
    o = E(ch).run(ch, t);
  var f = function (k: string, l: string, ph?: string) {
      return (
        '<label class="sf"><span>' +
        l +
        '</span><input ' +
        iptClass() +
        ' data-set="' +
        k +
        '" value="' +
        esc(s[k]) +
        '" placeholder="' +
        esc(ph || '') +
        '"></label>'
      );
    },
    cb = function (k: string, l: string) {
      return (
        '<label class="sw2"><input type="checkbox" data-set="' +
        k +
        '"' +
        (s[k] ? ' checked' : '') +
        '><span>' +
        l +
        '</span></label>'
      );
    };
  var sel = function (k: string, l: string, op: string[][]) {
    return (
      '<label class="sf"><span>' +
      l +
      '</span><select data-menu="1" ' +
      selClass() +
      ' data-set="' +
      k +
      '">' +
      op
        .map(function (x) {
          return (
            '<option value="' +
            x[0] +
            '"' +
            (s[k] === x[0] ? ' selected' : '') +
            '>' +
            x[1] +
            '</option>'
          );
        })
        .join('') +
      '</select></label>'
    );
  };
  var h =
    '<div class="sgrp"><small>Tiêu đề & nhãn</small>' +
    f('title', 'Tiêu đề', ch.name) +
    f('sub', 'Phụ đề', 'VD: n = 3, 25 °C') +
    f('xl', 'Nhãn trục X', o.xl) +
    f('yl', 'Nhãn trục Y', o.yl) +
    '</div>';
  h += '<div class="sgrp"><small>Kiểu & mô hình</small>';
  if (ch.tpl === 'xy')
    h +=
      sel('type', 'Dạng biểu đồ', [
        ['scatter', 'Điểm'],
        ['line', 'Đường nối'],
        ['bar', 'Cột'],
      ]) +
      sel('trend', 'Đường xu hướng', [
        ['none', 'Không'],
        ['linear', 'Tuyến tính'],
        ['poly2', 'Đa thức bậc 2'],
        ['exp', 'Hàm mũ'],
        ['log', 'Logarit'],
      ]);
  if (t.eng === 'inh')
    h += sel('fit', 'Mô hình IC₅₀', [
      ['linear', '%I theo C'],
      ['log', '%I theo log C'],
    ]);
  if (t.eng === 'kin')
    h += sel('view', 'Hiển thị', [
      ['lin', 'Đồ thị tuyến tính hóa'],
      ['raw', '[A] theo t + mô hình'],
    ]);
  if (t.eng === 'lb')
    h += sel('view', 'Hiển thị', [
      ['lin', 'Lineweaver–Burk (1/v theo 1/[S])'],
      ['raw', 'Michaelis–Menten (v theo [S])'],
    ]);
  if (ch.tpl !== 'xy')
    h += sel('marker', 'Kiểu điểm', [
      ['circle', 'Tròn'],
      ['square', 'Vuông'],
      ['triangle', 'Tam giác'],
      ['diamond', 'Thoi'],
    ]);
  h +=
    '<div class="sf2"><label class="sf"><span>Cỡ điểm</span><input type="range" min="2" max="12" data-set="ms" value="' +
    s.ms +
    '"></label><label class="sf"><span>Độ dày đường</span><input type="range" min="1" max="5" data-set="lw" value="' +
    s.lw +
    '"></label><label class="sf"><span>Cỡ chữ</span><input type="range" min="10" max="18" data-set="font" value="' +
    s.font +
    '"></label></div></div>';
  h +=
    '<div class="sgrp"><small>Màu sắc</small><div class="colors">' +
    o.series
      .map(function (se, i) {
        var ci = se.ci != null ? se.ci : i;
        return (
          '<label><input type="color" data-sc="' +
          ci +
          '" value="' +
          (s.colors[ci] || PAL[ci % 8]) +
          '"><span>' +
          esc(se.name) +
          '</span></label>'
        );
      })
      .join('') +
    '</div></div>';
  h +=
    '<div class="sgrp"><small>Trục</small><div class="sf2">' +
    f('xmin', 'X min', 'tự động') +
    f('xmax', 'X max', 'tự động') +
    f('ymin', 'Y min', 'tự động') +
    f('ymax', 'Y max', 'tự động') +
    '</div></div>';
  h +=
    '<div class="sgrp"><small>Hiển thị</small>' +
    cb('grid', 'Lưới') +
    cb('legend', 'Chú thích') +
    cb('eq', 'Phương trình & R²') +
    cb('err', 'Thanh sai số (SD)') +
    cb('lab', 'Nhãn điểm') +
    '</div>';
  if (e.params)
    h +=
      '<div class="sgrp"><small>Tham số</small>' +
      e.params
        .filter(function (p) {
          return p[0] !== 'xn';
        })
        .map(function (p) {
          return (
            '<label class="sf"><span>' +
            p[1] +
            '</span><input ' +
            iptClass('mono') +
            ' data-par="' +
            p[0] +
            '" value="' +
            esc(ch.params[p[0]] || '') +
            '"></label>'
          );
        })
        .join('') +
      (ch.tpl === 'xy'
        ? '<label class="sf"><span>Nhãn trục Y mặc định</span><input ' +
          iptClass() +
          ' data-par="yn" value="' +
          esc(ch.params.yn || '') +
          '" placeholder="Y"></label>'
        : '') +
      '</div>';
  return (
    h +
    '<button ' +
    btnClass() +
    ' data-act="resetSet" style="width:100%">' +
    iconSvg('reset') +
    'Khôi phục mặc định</button>'
  );
}
function vChartEd(ch: Chart) {
  var t = TPL[ch.tpl],
    ps = all();
  crumb(['Biểu đồ', ch.name]);
  return (
    '<div class="view chv"><div class="phead"><div class="phmain"><div class="tagm"><a href="' +
    esc(href('chart')) +
    '" class="back">← Thư viện biểu đồ</a><span class="code">' +
    t.sym +
    '</span><span>' +
    t.name +
    '</span></div><input class="ptitle" id="ctitle" value="' +
    esc(ch.name) +
    '" aria-label="Tên biểu đồ"><div class="pmeta"><span>' +
    t.desc +
    '</span></div></div>' +
    '<div class="pact"><select data-menu="1" ' +
    selClass() +
    ' id="cproj" aria-label="Gắn với dự án"><option value="">Chưa gắn dự án</option>' +
    ps
      .map(function (p) {
        return (
          '<option value="' +
          esc(p.id) +
          '"' +
          (ch.project === p.id ? ' selected' : '') +
          '>' +
          codeOf(p) +
          ' · ' +
          esc(p.name) +
          '</option>'
        );
      })
      .join('') +
    '</select>' +
    (ch.tpl === 'xy'
      ? '<button ' +
        btnClass() +
        ' data-act="fromProj">' +
        iconSvg('flask') +
        'Lấy dữ liệu dự án</button>'
      : '') +
    '<button ' +
    btnClass() +
    ' data-act="chartPng">' +
    iconSvg('down') +
    'PNG</button><button ' +
    btnClass() +
    ' data-act="chartSvg">' +
    iconSvg('down') +
    'SVG</button><button ' +
    btnClass(['dg']) +
    ' data-act="delChart">' +
    iconSvg('trash') +
    '</button></div></div>' +
    '<div class="ced"><div class="card cplot"><div id="plot"></div></div><aside class="card cset">' +
    cardHead({ title: 'Tùy chỉnh', note: 'Chỉnh biểu đồ sau khi dựng' }) +
    '<div class="sbody" id="cset">' +
    setHTML(ch) +
    '</div></aside></div>' +
    '<div class="ced2"><div class="card">' +
    cardHead({
      title: 'Bảng số liệu',
      note: 'Nhập hoặc dán dữ liệu như trên Excel',
      end: '<span class="tagm">sheet</span>',
    }) +
    '<div class="sbody" id="sheets">' +
    sheetHTML(ch) +
    '</div></div><div class="card">' +
    cardHead({
      title: 'Kết quả phân tích',
      note: 'Tự tính từ bảng số liệu',
      end: '<span class="tagm">auto</span>',
    }) +
    '<div class="sbody" id="cres2"></div></div></div></div>'
  );
}
function drawChart() {
  var ch = findC(route.id);
  if (!ch || !$('plot')) return;
  var sm = innerWidth < 700,
    r = chartSVG(ch, sm ? 560 : 860, sm ? 440 : 520);
  $('plot').innerHTML = r.svg;
  $('cres2').innerHTML = r.o.res || '';
}
var dct: ReturnType<typeof setTimeout> | undefined;
function redraw(full = false) {
  clearTimeout(dct);
  dct = setTimeout(function () {
    var ch = findC(route.id);
    if (!ch) return;
    ch.updated = Date.now();
    save();
    drawChart();
    if (full) {
      var c = $('cset');
      if (c) c.innerHTML = setHTML(ch);
    }
  }, 90);
}
function svgPng(svg: string, name: string, scale?: number) {
  var img = new Image(),
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  img.onload = function () {
    var c = document.createElement('canvas');
    c.width = img.width * (scale || 2);
    c.height = img.height * (scale || 2);
    var x = c.getContext('2d')!;
    x.scale(scale || 2, scale || 2);
    x.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    c.toBlob(function (b) {
      if (!b) return;
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        a.remove();
      }, 300);
    }, 'image/png');
  };
  img.src = url;
}
function chartEvents(e: Event) {
  var t = e.target as HTMLInputElement,
    ch = findC(route.id);
  if (!ch) return false;
  if (t.dataset.sh) {
    var p = t.dataset.sh.split('|'),
      rows = ch.data[p[0]];
    while (rows.length <= +p[1]) rows.push([]);
    rows[+p[1]][+p[2]] = t.value;
    redraw();
    return true;
  }
  if (t.dataset.set) {
    var k = t.dataset.set;
    ch.set[k] = t.type === 'checkbox' ? t.checked : t.value;
    redraw(t.tagName === 'SELECT');
    return true;
  }
  if (t.dataset.sc != null && t.dataset.sc !== undefined) {
    ch.set.colors[+t.dataset.sc] = t.value;
    redraw();
    return true;
  }
  if (t.dataset.par) {
    ch.params[t.dataset.par] = t.value;
    redraw();
    if (t.dataset.par === 'cu' || t.dataset.par === 'tu') {
    }
    return true;
  }
  if (t.dataset.hdr) {
    var j = +t.dataset.hdr;
    if (j === 0) ch.params.xn = t.value;
    else ch.params.sn[j - 1] = t.value;
    redraw();
    return true;
  }
  if (t.id === 'ctitle') {
    ch.name = t.value;
    redraw();
    return true;
  }
  if (t.id === 'cproj') {
    ch.project = t.value || null;
    save();
    return true;
  }
  return false;
}
document.addEventListener('paste', function (e) {
  var t = e.target as HTMLInputElement;
  if (!t.dataset || !t.dataset.sh) return;
  var tx = e.clipboardData?.getData('text') || '';
  if (!/[\t\n]/.test(tx)) return;
  e.preventDefault();
  var ch = findC(route.id),
    p = t.dataset.sh.split('|'),
    rows = ch.data[p[0]],
    r0 = +p[1],
    c0 = +p[2];
  tx.replace(/\r/g, '')
    .replace(/\n$/, '')
    .split('\n')
    .forEach(function (line, i) {
      while (rows.length <= r0 + i) rows.push([]);
      line.split('\t').forEach(function (v, j) {
        rows[r0 + i][c0 + j] = v.trim().replace(',', '.');
      });
    });
  $('sheets').innerHTML = sheetHTML(ch);
  redraw(true);
});
document.addEventListener('keydown', function (e) {
  var t = e.target as HTMLInputElement;
  if (!t.dataset || !t.dataset.sh) return;
  var p = t.dataset.sh.split('|'),
    r = +p[1];
  var mv = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (!mv) return;
  e.preventDefault();
  var nx = document.querySelector<any>('[data-sh="' + p[0] + '|' + (r + mv) + '|' + p[2] + '"]');
  if (!nx && mv > 0) {
    var ch = findC(route.id);
    ch.data[p[0]].push([]);
    $('sheets').innerHTML = sheetHTML(ch);
    nx = document.querySelector<any>('[data-sh="' + p[0] + '|' + (r + 1) + '|' + p[2] + '"]');
  }
  if (nx) {
    nx.focus();
    nx.select();
  }
});

export { vChart, sheetHTML, drawChart, redraw, svgPng, chartEvents };
