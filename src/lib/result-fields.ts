/** Result choices for a trial. Keep m0, m1 and the scalar yield compatible with existing documents. */
export interface ResultValue {
  v?: string | number;
  u?: string;
  name?: string;
}
export interface TrialResults {
  m0?: ResultValue;
  m1?: ResultValue;
  yield?: string | number;
  custom?: ResultValue[];
  /** 'extract' for an extraction; absent means synthesis. */
  ytype?: string;
  yAuto?: boolean;
  [key: string]: ResultValue | ResultValue[] | string | number | boolean | undefined;
}
export const RESULT_FIELDS = [
  { key: 'm0', label: 'Khối lượng ban đầu', units: ['g', 'mg', 'µg', 'kg', 'L', 'mL', 'µL'] },
  { key: 'm1', label: 'Khối lượng sau phản ứng', units: ['g', 'mg', 'µg', 'kg', 'L', 'mL', 'µL'] },
  { key: 'yield', label: 'Hiệu suất', units: ['%'] },
  { key: 'dryness', label: 'Độ khô', units: ['%'] },
  { key: 'volume', label: 'Thể tích', units: ['mL', 'L', 'µL'] },
  {
    key: 'concentration',
    label: 'Nồng độ',
    units: ['M', 'mM', 'µM', '% w/v', '% v/v', 'g/L', 'mg/mL', 'ppm'],
  },
  { key: 'thickness', label: 'Thickness', units: ['mm', 'µm', 'nm', 'cm'] },
  { key: 'tensile', label: 'Tensile', units: ['MPa', 'Pa', 'kPa', 'GPa', 'N'] },
  { key: 'swelling', label: 'Swelling', units: ['%', 'g/g'] },
  { key: 'conversion', label: 'Độ chuyển hóa', units: ['%'] },
  { key: 'purity', label: 'Độ tinh khiết', units: ['%'] },
  { key: 'degradationTime', label: 'Thời gian phân hủy', units: ['ngày', 'h', 'min', 's'] },
  { key: 'retentionTime', label: 'Retention time', units: ['min', 's', 'h'] },
];
export function hasResultValue(v: unknown): boolean {
  return v !== undefined && v !== null && String(v).trim() !== '';
}
/** A whole number or decimal written with a dot or a comma; anything else is not averaged. */
export function strictNumber(v: string): number | null {
  const s = v.replace(',', '.');
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : null;
}
/** Shared by the table, Output and exports. Empty drafts stay out; numeric zero is a result. */
export function resultRows(
  res: TrialResults = {},
): { key: string; label: string; value: string; unit: string }[] {
  const rows: { key: string; label: string; value: string; unit: string }[] = [];
  for (const field of RESULT_FIELDS) {
    const data = res[field.key];
    const v = field.key === 'yield' ? data : (data as ResultValue | undefined)?.v;
    if (hasResultValue(v))
      rows.push({
        key: field.key,
        label: field.label,
        value: String(v),
        unit: field.key === 'yield' ? '%' : ((data as ResultValue).u ?? field.units[0]),
      });
  }
  if (Array.isArray(res.custom))
    res.custom.forEach((data, i) => {
      if (hasResultValue(data.v))
        rows.push({
          key: 'custom.' + i,
          label: data.name?.trim() || 'Kết quả',
          value: String(data.v),
          unit: data.u || '',
        });
    });
  return rows;
}
export function resultText(res: TrialResults = {}): string[] {
  return resultRows(res).map(
    (row) => row.label + ': ' + row.value + (row.unit ? ' ' + row.unit : ''),
  );
}
