import { R_, sci } from './calc-math';
/** Input values by variable key, already in base units. */
export type Vals = Record<string, number>;
/** One input row: key, label, symbol, unit family, unit, sample; a trailing 1 hides it from the
 * target choice. */
export type CalcVar = [string, string, string, string, string, string, number?];
/** One calculator: `v` lists its inputs; `s` maps each
 * solvable key to [formula text, solver]. `custom` panels draw their own form. */
export interface CalcDef {
  id: string;
  g: string;
  sym: string;
  name: string;
  desc: string;
  eq?: string;
  v?: CalcVar[];
  s?: Record<string, [string, (x: Vals) => number]>;
  t?: string;
  extra?: (x: Vals, t: string) => string | undefined;
  presets?: [string, Vals][];
  custom?: boolean;
}
var CALCS: CalcDef[] = [
  {
    id: 'mol_m',
    g: 'Mol & khối lượng',
    sym: 'n',
    name: 'Số mol từ khối lượng',
    desc: 'Liên hệ giữa khối lượng chất và số mol thông qua khối lượng mol.',
    eq: 'n = m / M',
    v: [
      ['n', 'Số mol', 'n', 'amt', 'mol', '0.05'],
      ['m', 'Khối lượng', 'm', 'mass', 'g', '5.85'],
      ['M', 'Khối lượng mol', 'M', 'mm', 'g/mol', '58.44'],
    ],
    s: {
      n: [
        '{m} / {M}',
        function (x) {
          return x.m / x.M;
        },
      ],
      m: [
        '{n} × {M}',
        function (x) {
          return x.n * x.M;
        },
      ],
      M: [
        '{m} / {n}',
        function (x) {
          return x.m / x.n;
        },
      ],
    },
    t: 'n',
  },
  {
    id: 'mol_c',
    g: 'Mol & khối lượng',
    sym: 'n',
    name: 'Số mol trong dung dịch',
    desc: 'Số mol chất tan từ nồng độ mol và thể tích dung dịch.',
    eq: 'n = C<sub>M</sub> × V',
    v: [
      ['n', 'Số mol', 'n', 'amt', 'mmol', ''],
      ['C', 'Nồng độ mol', 'C', 'conc', 'M', '0.1'],
      ['V', 'Thể tích', 'V', 'vol', 'mL', '250'],
    ],
    s: {
      n: [
        '{C} × {V}',
        function (x) {
          return x.C * x.V;
        },
      ],
      C: [
        '{n} / {V}',
        function (x) {
          return x.n / x.V;
        },
      ],
      V: [
        '{n} / {C}',
        function (x) {
          return x.n / x.C;
        },
      ],
    },
    t: 'n',
  },
  {
    id: 'gas',
    g: 'Mol & khối lượng',
    sym: 'PV',
    name: 'Khí lý tưởng',
    desc: 'Phương trình trạng thái khí lý tưởng, R = 0.082057 L·atm·mol⁻¹·K⁻¹.',
    eq: 'P × V = n × R × T',
    v: [
      ['P', 'Áp suất', 'P', 'pres', 'atm', '1'],
      ['V', 'Thể tích', 'V', 'vol', 'L', ''],
      ['n', 'Số mol', 'n', 'amt', 'mol', '1'],
      ['T', 'Nhiệt độ', 'T', 'temp', '°C', '0'],
    ],
    s: {
      P: [
        '{n} × R × {T} / {V}',
        function (x) {
          return (x.n * R_ * x.T) / x.V;
        },
      ],
      V: [
        '{n} × R × {T} / {P}',
        function (x) {
          return (x.n * R_ * x.T) / x.P;
        },
      ],
      n: [
        '{P} × {V} / (R × {T})',
        function (x) {
          return (x.P * x.V) / (R_ * x.T);
        },
      ],
      T: [
        '{P} × {V} / ({n} × R)',
        function (x) {
          return (x.P * x.V) / (x.n * R_);
        },
      ],
    },
    t: 'V',
  },
  {
    id: 'prep',
    g: 'Dung dịch',
    sym: 'm',
    name: 'Khối lượng cần cân',
    desc: 'Khối lượng chất rắn cần cân để pha một thể tích dung dịch có nồng độ xác định.',
    eq: 'm = C<sub>M</sub> × V × M',
    v: [
      ['m', 'Khối lượng', 'm', 'mass', 'g', ''],
      ['C', 'Nồng độ mol', 'C', 'conc', 'M', '0.1'],
      ['V', 'Thể tích', 'V', 'vol', 'mL', '500'],
      ['M', 'Khối lượng mol', 'M', 'mm', 'g/mol', '58.44'],
    ],
    s: {
      m: [
        '{C} × {V} × {M}',
        function (x) {
          return x.C * x.V * x.M;
        },
      ],
      C: [
        '{m} / ({V} × {M})',
        function (x) {
          return x.m / (x.V * x.M);
        },
      ],
      V: [
        '{m} / ({C} × {M})',
        function (x) {
          return x.m / (x.C * x.M);
        },
      ],
      M: [
        '{m} / ({C} × {V})',
        function (x) {
          return x.m / (x.C * x.V);
        },
      ],
    },
    t: 'm',
  },
  {
    id: 'dil',
    g: 'Dung dịch',
    sym: 'C₁V₁',
    name: 'Pha loãng',
    desc: 'Thể tích dung dịch gốc cần lấy để pha loãng (số mol chất tan không đổi).',
    eq: 'C<sub>1</sub> × V<sub>1</sub> = C<sub>2</sub> × V<sub>2</sub>',
    v: [
      ['C1', 'Nồng độ đầu', 'C₁', 'conc', 'M', '1'],
      ['V1', 'Thể tích lấy', 'V₁', 'vol', 'mL', ''],
      ['C2', 'Nồng độ cuối', 'C₂', 'conc', 'mM', '100'],
      ['V2', 'Thể tích cuối', 'V₂', 'vol', 'mL', '250'],
    ],
    s: {
      C1: [
        '{C2} × {V2} / {V1}',
        function (x) {
          return (x.C2 * x.V2) / x.V1;
        },
      ],
      V1: [
        '{C2} × {V2} / {C1}',
        function (x) {
          return (x.C2 * x.V2) / x.C1;
        },
      ],
      C2: [
        '{C1} × {V1} / {V2}',
        function (x) {
          return (x.C1 * x.V1) / x.V2;
        },
      ],
      V2: [
        '{C1} × {V1} / {C2}',
        function (x) {
          return (x.C1 * x.V1) / x.C2;
        },
      ],
    },
    t: 'V1',
    extra: function (x, t) {
      if (t === 'V1' && x.V2 != null && x.V1 != null)
        return (
          'Lấy ' +
          sci(x.V1 * 1000) +
          ' mL dung dịch gốc, thêm dung môi đến ' +
          sci(x.V2 * 1000) +
          ' mL (thêm ≈ ' +
          sci((x.V2 - x.V1) * 1000) +
          ' mL).'
        );
    },
  },
  {
    id: 'pct',
    g: 'Dung dịch',
    sym: 'C%',
    name: 'Nồng độ % → mol/L',
    desc: 'Đổi nồng độ phần trăm khối lượng của dung dịch đặc sang nồng độ mol.',
    eq: 'C<sub>M</sub> = 10 × d × C% / M',
    v: [
      ['CM', 'Nồng độ mol', 'C<sub>M</sub>', 'conc', 'M', ''],
      ['d', 'Khối lượng riêng', 'd', 'dens', 'g/mL', '1.19'],
      ['w', 'Nồng độ phần trăm', 'C%', 'pct', '%', '37'],
      ['M', 'Khối lượng mol', 'M', 'mm', 'g/mol', '36.46'],
    ],
    s: {
      CM: [
        '10 × {d} × {w} / {M}',
        function (x) {
          return (10 * x.d * x.w) / x.M;
        },
      ],
      w: [
        '{CM} × {M} / (10 × {d})',
        function (x) {
          return (x.CM * x.M) / (10 * x.d);
        },
      ],
      d: [
        '{CM} × {M} / (10 × {w})',
        function (x) {
          return (x.CM * x.M) / (10 * x.w);
        },
      ],
      M: [
        '10 × {d} × {w} / {CM}',
        function (x) {
          return (10 * x.d * x.w) / x.CM;
        },
      ],
    },
    t: 'CM',
    presets: [
      ['HCl 37%', { d: 1.19, w: 37, M: 36.46 }],
      ['H₂SO₄ 98%', { d: 1.84, w: 98, M: 98.08 }],
      ['HNO₃ 65%', { d: 1.39, w: 65, M: 63.01 }],
      ['NH₃ 25%', { d: 0.91, w: 25, M: 17.03 }],
      ['CH₃COOH 99.7%', { d: 1.05, w: 99.7, M: 60.05 }],
      ['H₃PO₄ 85%', { d: 1.685, w: 85, M: 98.0 }],
    ],
  },
  {
    id: 'titr',
    g: 'Chuẩn độ & cân bằng',
    sym: 'Eq',
    name: 'Chuẩn độ',
    desc: 'Tại điểm tương đương của phản ứng a·A + b·B: số mol A / a = số mol B / b.',
    eq: 'C<sub>A</sub>V<sub>A</sub> / a = C<sub>B</sub>V<sub>B</sub> / b',
    v: [
      ['Ca', 'Nồng độ chất A', 'C<sub>A</sub>', 'conc', 'M', ''],
      ['Va', 'Thể tích A', 'V<sub>A</sub>', 'vol', 'mL', '10'],
      ['Cb', 'Nồng độ chất B', 'C<sub>B</sub>', 'conc', 'M', '0.1'],
      ['Vb', 'Thể tích B tiêu tốn', 'V<sub>B</sub>', 'vol', 'mL', '12.35'],
      ['a', 'Hệ số của A', 'a', 'none', '', '1', 1],
      ['b', 'Hệ số của B', 'b', 'none', '', '1', 1],
    ],
    s: {
      Ca: [
        '{a} × {Cb} × {Vb} / ({b} × {Va})',
        function (x) {
          return (x.a * x.Cb * x.Vb) / (x.b * x.Va);
        },
      ],
      Va: [
        '{a} × {Cb} × {Vb} / ({b} × {Ca})',
        function (x) {
          return (x.a * x.Cb * x.Vb) / (x.b * x.Ca);
        },
      ],
      Cb: [
        '{b} × {Ca} × {Va} / ({a} × {Vb})',
        function (x) {
          return (x.b * x.Ca * x.Va) / (x.a * x.Vb);
        },
      ],
      Vb: [
        '{b} × {Ca} × {Va} / ({a} × {Cb})',
        function (x) {
          return (x.b * x.Ca * x.Va) / (x.a * x.Cb);
        },
      ],
    },
    t: 'Ca',
    presets: [
      ['HCl + NaOH (1:1)', { a: 1, b: 1 }],
      ['H₂SO₄ + NaOH (1:2)', { a: 1, b: 2 }],
      ['H₂C₂O₄ + KMnO₄ (5:2)', { a: 5, b: 2 }],
      ['Fe²⁺ + KMnO₄ (5:1)', { a: 5, b: 1 }],
      ['EDTA + Ca²⁺ (1:1)', { a: 1, b: 1 }],
    ],
  },
  {
    id: 'ph',
    g: 'Chuẩn độ & cân bằng',
    sym: 'pH',
    name: 'pH dung dịch',
    desc: 'pH của acid/base mạnh hoặc yếu ở 25 °C (K<sub>w</sub> = 1.0×10⁻¹⁴).',
    custom: true,
  },
  {
    id: 'hh',
    g: 'Chuẩn độ & cân bằng',
    sym: 'HA',
    name: 'Dung dịch đệm',
    desc: 'Phương trình Henderson–Hasselbalch cho hệ đệm acid yếu và base liên hợp.',
    eq: 'pH = pK<sub>a</sub> + log([A⁻] / [HA])',
    v: [
      ['pH', 'pH', 'pH', 'none', '', ''],
      ['pKa', 'pKa', 'pK<sub>a</sub>', 'none', '', '4.76'],
      ['A', 'Nồng độ base liên hợp', '[A⁻]', 'conc', 'M', '0.1'],
      ['HA', 'Nồng độ acid', '[HA]', 'conc', 'M', '0.1'],
    ],
    s: {
      pH: [
        '{pKa} + log({A} / {HA})',
        function (x) {
          return x.pKa + Math.log10(x.A / x.HA);
        },
      ],
      pKa: [
        '{pH} − log({A} / {HA})',
        function (x) {
          return x.pH - Math.log10(x.A / x.HA);
        },
      ],
      A: [
        '{HA} × 10^({pH} − {pKa})',
        function (x) {
          return x.HA * Math.pow(10, x.pH - x.pKa);
        },
      ],
      HA: [
        '{A} / 10^({pH} − {pKa})',
        function (x) {
          return x.A / Math.pow(10, x.pH - x.pKa);
        },
      ],
    },
    t: 'pH',
    presets: [
      ['Acetate 4.76', { pKa: 4.76 }],
      ['Phosphate 7.20', { pKa: 7.2 }],
      ['Tris 8.07', { pKa: 8.07 }],
      ['Bicarbonate 6.35', { pKa: 6.35 }],
      ['Ammonium 9.25', { pKa: 9.25 }],
    ],
  },
  {
    id: 'bal',
    g: 'Chuẩn độ & cân bằng',
    sym: '⇌',
    name: 'Cân bằng phương trình',
    desc: 'Tự động tìm hệ số tối giản để cân bằng nguyên tố hai vế.',
    custom: true,
  },
  {
    id: 'mmass',
    g: 'Công cụ',
    sym: 'M',
    name: 'Khối lượng mol',
    desc: 'Tính khối lượng mol và thành phần nguyên tố từ công thức hóa học.',
    custom: true,
  },
  {
    id: 'unit',
    g: 'Công cụ',
    sym: '⇄',
    name: 'Quy đổi đơn vị',
    desc: 'Chuyển đổi giữa các đơn vị thường dùng trong phòng thí nghiệm.',
    custom: true,
  },
];

export { CALCS };
