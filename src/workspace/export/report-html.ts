import { COND } from '../core/constants';
import { codeOf, finalYield } from '../core/tree';
import { locale } from '../../lib/i18n';
import { esc, fdate, fmt } from '../core/util';
import { S } from '../core/state';
import { chartSVG, charts } from '../calc/chart-plot';
import { isPresent, trialProgress } from '../../lib/trial-progress';
import { XO, xList } from './report';
import {
  amount,
  analysisBlock,
  chemicals,
  condOf,
  dec,
  entry,
  finalMass,
  named,
  paras,
  procedures,
  tx,
} from './report-blocks';
/* ---------- REPORT: the document shown in the preview and written to PDF, PNG and HTML ---------- */

function state(s) {
  var p = trialProgress([s]);
  return p.total && p.done === p.total
    ? '<span class="rp-ok">Hoàn thành</span>'
    : '<span class="rp-wait">' + p.done + '/' + p.total + ' xong</span>';
}
function reportNo(p) {
  var d = new Date();
  return (
    codeOf(p) +
    '-' +
    d.getFullYear() +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0')
  );
}

/** Columns worth comparing: only the chemicals, amounts and conditions that differ between these samples. */
function differences(ss) {
  var cols = [],
    n = Math.max.apply(
      null,
      ss.map(function (s) {
        return s.steps.length;
      }),
    );
  function add(h, i, f) {
    var v = ss.map(function (s) {
      return isPresent(s.steps[i]) ? f(s.steps[i]) || '' : '';
    });
    if (
      v.some(function (x) {
        return x !== v[0];
      })
    )
      cols.push({ h: h + ' (bước ' + (i + 1) + ')', v: v });
  }
  for (var i = 0; i < n; i++) {
    var most = Math.max.apply(
      null,
      ss.map(function (s) {
        return isPresent(s.steps[i]) ? named(s.steps[i]).length : 0;
      }),
    );
    for (var j = 0; j < most; j++)
      (function (j) {
        add('Hóa chất', i, function (st) {
          return named(st)[j] && tx(named(st)[j].name);
        });
        add('Định lượng', i, function (st) {
          return named(st)[j] && amount(named(st)[j]);
        });
      })(j);
    COND.forEach(function (k) {
      add(k[1], i, function (st) {
        return condOf(st, k);
      });
    });
  }
  return cols.slice(0, 3); // shortcut: three columns fit A4 beside mass and yield; the appendix holds every value
}
/** Samples of one project, grouped by procedure. */
function groups(p) {
  var out = [];
  p.samples.forEach(function (s) {
    var g = out.find(function (x) {
      return x.id === s.processId;
    });
    if (!g) {
      g = {
        id: s.processId,
        list: [],
        pr: (p.processes || []).find(function (x) {
          return x.id === s.processId;
        }),
      };
      out.push(g);
    }
    g.list.push(s);
  });
  return out;
}
function resultTable(p, g) {
  var ss = g.list,
    cols = differences(ss),
    mass = ss.some(finalMass),
    ys = ss.map(finalYield),
    hasY = ys.some(function (y) {
      return y != null;
    }),
    best = Math.max.apply(null, ys.map(Number));
  return (
    '<table class="rp-tb"><thead><tr><th>Mẫu</th><th>Ngày</th>' +
    cols
      .map(function (c) {
        return '<th>' + c.h + '</th>';
      })
      .join('') +
    (mass ? '<th class="n">Khối lượng sản phẩm</th>' : '') +
    (hasY ? '<th class="n">Hiệu suất</th>' : '') +
    (hasY && XO.yield ? '<th class="rp-barh"></th>' : '') +
    '<th>Trạng thái</th></tr></thead><tbody>' +
    ss
      .map(function (s, i) {
        var y = ys[i];
        return (
          '<tr><td><b class="rp-mono">' +
          esc(s.code) +
          '</b></td><td class="rp-mono">' +
          fdate(s.date) +
          '</td>' +
          cols
            .map(function (c) {
              return '<td>' + (c.v[i] || '—') + '</td>';
            })
            .join('') +
          (mass ? '<td class="n">' + (finalMass(s) || '—') + '</td>' : '') +
          (hasY
            ? '<td class="n' +
              (y != null && y === best ? ' rp-best' : '') +
              '">' +
              (y != null ? dec(fmt(y, 1)) + ' %' : '—') +
              '</td>'
            : '') +
          (hasY && XO.yield
            ? '<td class="rp-barc">' +
              (y != null
                ? '<i><b style="width:' + Math.max(0, Math.min(100, y)) + '%"></b></i>'
                : '') +
              '</td>'
            : '') +
          '<td>' +
          state(s) +
          '</td></tr>'
        );
      })
      .join('') +
    '</tbody></table>'
  );
}

/** The overview: key figures, then what a reader should take from them. */
function summary(list, ns, analyses) {
  var ys = [],
    open = [],
    all = [];
  list.forEach(function (p) {
    p.samples.forEach(function (s) {
      all.push(s);
      var y = finalYield(s),
        t = trialProgress([s]);
      if (y != null) ys.push({ c: s.code, y: y });
      if (t.done < t.total) open.push(s.code);
    });
  });
  ys.sort(function (a, b) {
    return b.y - a.y;
  });
  var t = trialProgress(all),
    fig = [],
    say = [];
  if (ys.length) {
    fig.push(['Hiệu suất cao nhất', dec(fmt(ys[0].y, 1)), '%', 'Mẫu ' + esc(ys[0].c)]);
    fig.push([
      'Hiệu suất trung bình',
      dec(
        fmt(
          ys.reduce(function (a, b) {
            return a + b.y;
          }, 0) / ys.length,
          1,
        ),
      ),
      '%',
      ys.length + ' mẫu',
    ]);
  }
  fig.push(['Số mẫu', ns, '', '']);
  fig.push(['Lần thử hoàn thành', t.done, '/' + t.total, '']);
  if (analyses && fig.length < 4) fig.push(['Kết quả phân tích', analyses, '', '']);
  if (ys.length > 1) {
    var lo = ys[ys.length - 1];
    if (ys[0].y > lo.y)
      say.push(
        'Mẫu ' +
          esc(ys[0].c) +
          ' có hiệu suất cao nhất, hơn mẫu thấp nhất (' +
          esc(lo.c) +
          ') ' +
          dec(fmt(ys[0].y - lo.y, 1)) +
          ' điểm phần trăm.',
      );
  }
  if (open.length)
    say.push(
      'Chưa hoàn thành mẫu ' +
        open.slice(0, 8).map(esc).join(', ') +
        (open.length > 8 ? '…' : '') +
        '. Kết quả có thể còn thay đổi.',
    );
  else if (t.total) say.push('Tất cả lần thử đã hoàn thành.');
  return (
    '<div class="rp-fig">' +
    fig
      .map(function (f) {
        return (
          '<div><small>' +
          f[0] +
          '</small><b>' +
          f[1] +
          (f[2] ? '<i>' + f[2] + '</i>' : '') +
          '</b>' +
          (f[3] ? '<span>' + f[3] + '</span>' : '') +
          '</div>'
        );
      })
      .join('') +
    '</div>' +
    (say.length
      ? '<ul class="rp-say">' +
        say
          .map(function (x) {
            return '<li>' + x + '</li>';
          })
          .join('') +
        '</ul>'
      : '')
  );
}
function meta(list, root) {
  var dates = [];
  list.forEach(function (p) {
    p.samples.forEach(function (s) {
      if (s.date) dates.push(s.date);
    });
  });
  dates.sort();
  var a = dates[0],
    b = dates[dates.length - 1];
  return (
    '<dl class="rp-m">' +
    [
      ['Người thực hiện', esc(S.user.name)],
      ['Phòng thí nghiệm', esc(S.user.lab)],
      ['Thời gian thí nghiệm', a ? (a === b ? fdate(a) : fdate(a) + ' – ' + fdate(b)) : ''],
      ['Trạng thái', root.status === 'done' ? 'Hoàn thành' : 'Đang thực hiện'],
      ['Ngày xuất', new Date().toLocaleDateString(locale())],
    ]
      .filter(function (r) {
        return r[1];
      })
      .map(function (r) {
        return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>';
      })
      .join('') +
    '</dl>'
  );
}
function reportHTML() {
  var list = xList();
  if (!list.length) return '<p>Chưa chọn dự án.</p>';
  var root = list[0],
    many = list.length > 1,
    n = 0,
    h =
      '<div class="rp-h"><img src="' +
      document.querySelector<any>('.brand img').src +
      '" alt=""><div><b>MEMORY</b><small>Báo cáo kết quả thí nghiệm</small></div><dl><dt>Mã báo cáo</dt><dd>' +
      reportNo(root) +
      '</dd></dl></div><h1>' +
      tx(root.name) +
      '</h1>' +
      meta(list, root);
  function sec(title, body) {
    if (body) h += '<h2><i>' + ++n + '</i><span>' + title + '</span></h2>' + body;
  }
  var ns = list.reduce(function (a, p) {
      return a + p.samples.length;
    }, 0),
    ana = '',
    na = 0;
  list.forEach(function (p) {
    (p.analyses || []).forEach(function (a) {
      na++;
      if (XO.ana) ana += analysisBlock(p, a);
    });
  });
  if (ns || na) sec('Tóm tắt kết quả', summary(list, ns, na));
  sec('Mục tiêu', XO.goal.trim() && '<div class="rp-tx">' + paras(XO.goal) + '</div>');
  sec(
    'Kết quả theo mẫu',
    list
      .map(function (p) {
        var gs = groups(p);
        return gs
          .map(function (g) {
            var name = [many ? codeOf(p) : '', many || gs.length > 1 ? g.pr && tx(g.pr.name) : '']
              .filter(Boolean)
              .join(' · ');
            return (name ? '<h3>' + name + '</h3>' : '') + resultTable(p, g);
          })
          .join('');
      })
      .join(''),
  );
  sec('Kết quả phân tích', ana);
  if (XO.charts)
    sec(
      'Biểu đồ',
      charts()
        .filter(function (c) {
          return list.some(function (p) {
            return p.id === c.project;
          });
        })
        .map(function (c) {
          var r = chartSVG(c, 760, 400);
          return (
            '<div class="rp-c">' + r.svg + '<div class="rp-cr">' + (r.o.res || '') + '</div></div>'
          );
        })
        .join(''),
    );
  sec(
    'Nhận xét và kết luận',
    XO.concl.trim() && '<div class="rp-tx">' + paras(XO.concl) + '</div>',
  );
  if (XO.proc) sec('Quy trình', procedures(list));
  if (XO.chem) sec('Hóa chất sử dụng', chemicals(list));
  if (!ns && !na)
    return (
      h +
      '<div class="rp-none"><b>Dự án chưa có mẫu thí nghiệm</b><p>Thêm mẫu và nhập kết quả ở trang dự án. Báo cáo sẽ tự cập nhật.</p></div>'
    );
  if (XO.sign)
    h +=
      '<div class="rp-sg"><div><b>Người thực hiện</b><span>(Ký, ghi rõ họ tên)</span><em>' +
      esc(S.user.name) +
      '</em></div><div><b>Người hướng dẫn</b><span>(Ký, ghi rõ họ tên)</span><em></em></div></div>';
  if (XO.table && ns) {
    h += '<h2 class="rp-ap"><span>Phụ lục: nhật ký từng mẫu</span></h2>';
    list.forEach(function (p) {
      if (!p.samples.length) return;
      if (many) h += '<h3>' + codeOf(p) + ' · ' + tx(p.name) + '</h3>';
      p.samples.forEach(function (s) {
        h += entry(p, s);
      });
    });
  }
  return h;
}

export { reportHTML, reportNo };
