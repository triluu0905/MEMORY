import { COND } from '../core/constants';
import { codeOf, finalYield } from '../core/tree';
import { language } from '../../lib/i18n';
import { esc, fdate, fmt } from '../core/util';
import { isPresent } from '../../lib/trial-progress';
import { fileUrl, isImage, linkText, typeLabel } from '../analysis/analysis';
import { SPECTRUM_FILE } from '../analysis/analysis-spectrum';
import { XO, chemRows } from './report';
/* ---------- REPORT BLOCKS: text helpers, procedures, chemicals, analysis results, sample entries ---------- */

/** Numbers follow the report language: 78,2 in Vietnamese, 78.2 in English. */
function dec(v) {
  var s = esc(v);
  return language() === 'en' ? s : s.replace(/(\d)\.(\d)/g, '$1,$2');
}
/** Unicode subscripts are missing from the report fonts, so H₂O becomes H<sub>2</sub>O. */
function tx(v) {
  return esc(v)
    .replace(/(\d) %/g, '$1\u00a0%')
    .replace(/[₀-₉]+/g, function (m) {
      return (
        '<sub>' +
        m.replace(/./g, function (c) {
          return String(c.charCodeAt(0) - 0x2080);
        }) +
        '</sub>'
      );
    });
}
function paras(v) {
  return String(v || '')
    .split('\n')
    .filter(function (x) {
      return x.trim();
    })
    .map(function (x) {
      return '<p>' + tx(x) + '</p>';
    })
    .join('');
}
function qty(o) {
  return o && o.v != null && o.v !== '' ? dec(o.v) + ' ' + esc(o.u || '') : '';
}
function condOf(st, k) {
  var c = st.cond || {};
  if (k[0] === 'pH') return c.pH != null && c.pH !== '' ? 'pH ' + dec(c.pH) : '';
  var x = c[k[0]];
  return x && x.v != null && x.v !== ''
    ? dec(x.v) + ' ' + (k[2] === '%' || k[2] === 'rpm' ? k[2] : esc(x.u || ''))
    : '';
}
function named(st) {
  return st.chems.filter(function (c) {
    return c.name;
  });
}
function amount(c) {
  return c.amount ? dec(c.amount) + ' ' + esc(c.unit || '') : '';
}
function finalMass(s) {
  for (var i = s.steps.length - 1; i >= 0; i--) {
    var m = isPresent(s.steps[i]) && qty((s.steps[i].res || {}).m1);
    if (m) return m;
  }
  return '';
}
/** A procedure is printed only when at least one step says something. */
function written(pr) {
  return pr.steps.some(function (st) {
    return st.title || st.detail;
  });
}
function procedures(list) {
  var h = '';
  list.forEach(function (p) {
    (p.processes || []).forEach(function (pr) {
      if (!written(pr)) return;
      h += '<h3>' + (list.length > 1 ? codeOf(p) + ' · ' : '') + tx(pr.name) + '</h3>';
      // One grid per row of three, so a page break can fall between rows.
      for (var i = 0; i < pr.steps.length; i += 3)
        h +=
          '<div class="rp-steps">' +
          pr.steps
            .slice(i, i + 3)
            .map(function (st, k) {
              return (
                '<div><b><i>' +
                (i + k + 1) +
                '</i>' +
                (tx(st.title) || 'Chưa đặt tên') +
                '</b>' +
                paras(st.detail) +
                '</div>'
              );
            })
            .join('') +
          '</div>';
    });
  });
  return h;
}
function chemicals(list) {
  var rows = chemRows(list);
  if (!rows.length) return '';
  return (
    '<table class="rp-tb"><thead><tr><th>Hóa chất</th><th class="n">Tổng định lượng</th><th class="n">Số bước dùng</th></tr></thead><tbody>' +
    rows
      .map(function (e) {
        var t = Object.keys(e.tot)
          .map(function (u) {
            return dec(fmt(e.tot[u], 2)) + (u ? ' ' + esc(u) : '');
          })
          .join(' + ');
        return (
          '<tr><td>' +
          tx(e.name) +
          '</td><td class="n">' +
          (t || '—') +
          '</td><td class="n">' +
          e.n +
          '</td></tr>'
        );
      })
      .join('') +
    '</tbody></table>'
  );
}
function figures(images) {
  return images.length
    ? '<div class="rp-imgs">' +
        images
          .map(function (im) {
            return (
              '<figure><img src="' +
              esc(im.src) +
              '" alt="' +
              esc(im.name) +
              '"><figcaption>' +
              esc(im.name) +
              '</figcaption></figure>'
            );
          })
          .join('') +
        '</div>'
    : '';
}
function analysisBlock(p, a) {
  var files = a.files || [],
    spec = files.find(function (f) {
      return SPECTRUM_FILE.test(f.name);
    }),
    rows = [
      [
        'Mẫu',
        (a.links || [])
          .map(function (l) {
            return linkText(p, l);
          })
          .filter(Boolean)
          .join(', '),
      ],
      ['Ngày đo', a.date ? fdate(a.date) : ''],
      ['Thiết bị', a.inst],
      ['Người đo', a.by],
      ['Thông số đo', a.params],
      [
        'Tệp gốc',
        files
          .map(function (f) {
            return f.name;
          })
          .join(', '),
      ],
    ].filter(function (r) {
      return r[1];
    });
  return (
    '<div class="rp-an"><h3>' +
    // Titles often start with the method already ("XRD mẫu A1"); the tag would only repeat it.
    (String(a.title || '')
      .toLowerCase()
      .startsWith(typeLabel(a).toLowerCase())
      ? ''
      : '<span class="rp-tag">' + esc(typeLabel(a)) + '</span>') +
    (tx(a.title) || 'Chưa đặt tên') +
    '</h3><dl>' +
    rows
      .map(function (r) {
        return '<div><dt>' + r[0] + '</dt><dd>' + tx(r[1]) + '</dd></div>';
      })
      .join('') +
    '</dl>' +
    (spec
      ? '<div class="rp-spec" data-spec="' +
        esc(spec.id) +
        '" data-name="' +
        esc(spec.name) +
        '" data-type="' +
        esc(a.type) +
        '"></div>'
      : '') +
    figures(
      files
        .filter(function (f) {
          return isImage(f.name);
        })
        .map(function (f) {
          return { src: fileUrl(f.id, true), name: f.name };
        }),
    ) +
    (a.note ? '<div class="rp-note">' + paras(a.note) + '</div>' : '') +
    '</div>'
  );
}
/** One sample in the appendix, written like a notebook entry. */
function entry(p, s) {
  var pr = (p.processes || []).find(function (x) {
      return x.id === s.processId;
    }),
    y = finalYield(s),
    m = finalMass(s),
    notes = '',
    pics = [];
  var rows = s.steps
    .map(function (st, i) {
      if (!isPresent(st)) return '';
      var title = pr && pr.steps[i] && pr.steps[i].title,
        ch = named(st),
        conc = (st.cond || {}).conc || {},
        r = st.res || {},
        res = [];
      if (qty(r.m0)) res.push('m<sub>0</sub> ' + qty(r.m0));
      if (qty(r.m1)) res.push('m<sub>1</sub> ' + qty(r.m1));
      if (r.yield) res.push('η ' + dec(r.yield) + ' %');
      if (st.note) notes += '<div><b>' + (i + 1) + '</b>' + paras(st.note) + '</div>';
      st.images.forEach(function (im) {
        if (im.src) pics.push(im);
      });
      return (
        '<tr><td class="rp-mono">' +
        (i + 1) +
        '</td><td>' +
        (title ? '<b>' + tx(title) + '</b>' : '') +
        paras(st.procText) +
        (st.procFile ? '<p class="rp-file">' + esc(st.procFile.name) + '</p>' : '') +
        '</td><td>' +
        ch
          .map(function (c) {
            return (
              '<p class="rp-ch"><span>' +
              tx(c.name) +
              (qty(conc[c.id]) ? ' <em>' + qty(conc[c.id]) + '</em>' : '') +
              '</span><span>' +
              amount(c) +
              '</span></p>'
            );
          })
          .join('') +
        '</td><td class="rp-mono">' +
        COND.map(function (k) {
          return condOf(st, k);
        })
          .filter(Boolean)
          .join('<br>') +
        '</td><td class="rp-mono">' +
        res.join('<br>') +
        '</td><td>' +
        (st.done ? '<span class="rp-ok">Xong</span>' : '<span class="rp-wait">Chưa xong</span>') +
        '</td></tr>'
      );
    })
    .join('');
  return (
    '<div class="rp-en"><div class="rp-eh"><b>' +
    esc(s.code) +
    '</b><span>' +
    (pr ? tx(pr.name) : '') +
    '</span><em>' +
    fdate(s.date) +
    '</em>' +
    (m ? '<strong><small>Khối lượng sản phẩm</small> ' + m + '</strong>' : '') +
    (y != null ? '<strong><small>Hiệu suất</small> ' + dec(fmt(y, 1)) + ' %</strong>' : '') +
    '</div><table class="rp-tb rp-et"><thead><tr><th>Bước</th><th>Cách thực hiện</th><th>Hóa chất</th><th>Điều kiện</th><th>Kết quả</th><th>Trạng thái</th></tr></thead><tbody>' +
    rows +
    '</tbody></table>' +
    (notes ? '<div class="rp-obs">' + notes + '</div>' : '') +
    (XO.img ? figures(pics) : '') +
    '</div>'
  );
}
export {
  dec,
  tx,
  paras,
  condOf,
  named,
  amount,
  finalMass,
  procedures,
  written,
  chemicals,
  analysisBlock,
  entry,
};
