// Validation for a lab's own chemical entries. Pure functions, no database. Limits mirror the CHECKs in schema.sql.
export const CHEMICAL_LIMITS = { formulaMax: 80, nameMax: 160, synonymsMax: 20, perLab: 2000 } as const;
const CAS_RE = /^[0-9]{2,7}-[0-9]{2}-[0-9]$/;

export type ChemicalInput = { formula: string; nameEn: string; cas: string | null; synonyms: string[] };
export type ChemicalPatch = Partial<ChemicalInput> & { hidden?: boolean };
type Result<T> = { ok: true; value: T } | { ok: false; error: string; code: string };

const text = (value: unknown) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : null;
const bad = (code: string, error: string): { ok: false; error: string; code: string } => ({ ok: false, error, code });

function field(body: Record<string, unknown>, key: string, max: number, code: string, label: string): Result<string> {
  const value = text(body[key]);
  if (!value) return bad(code, `${label} là bắt buộc`);
  if (value.length > max) return bad(code, `${label} tối đa ${max} ký tự`);
  return { ok: true, value };
}

function parseSynonyms(value: unknown): Result<string[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return bad('invalid_synonyms', 'Từ đồng nghĩa phải là danh sách');
  const out: string[] = [];
  for (const item of value) {
    const one = text(item);
    if (!one || one.length > CHEMICAL_LIMITS.nameMax) return bad('invalid_synonyms', 'Từ đồng nghĩa không hợp lệ');
    if (!out.some(x => x.toLowerCase() === one.toLowerCase())) out.push(one);
  }
  if (out.length > CHEMICAL_LIMITS.synonymsMax) return bad('invalid_synonyms', `Tối đa ${CHEMICAL_LIMITS.synonymsMax} từ đồng nghĩa`);
  return { ok: true, value: out };
}

function parseCas(value: unknown): Result<string | null> {
  if (value === undefined || value === null || value === '') return { ok: true, value: null };
  const cas = text(value);
  return cas && CAS_RE.test(cas) ? { ok: true, value: cas } : bad('invalid_cas', 'Mã CAS không đúng dạng (ví dụ 7664-93-9)');
}

export function parseNewChemical(body: Record<string, unknown>): Result<ChemicalInput> {
  const formula = field(body, 'formula', CHEMICAL_LIMITS.formulaMax, 'invalid_formula', 'Công thức');
  if (!formula.ok) return formula;
  const nameEn = field(body, 'name_en', CHEMICAL_LIMITS.nameMax, 'invalid_name', 'Tên tiếng Anh');
  if (!nameEn.ok) return nameEn;
  const cas = parseCas(body.cas);
  if (!cas.ok) return cas;
  const synonyms = parseSynonyms(body.synonyms);
  if (!synonyms.ok) return synonyms;
  return { ok: true, value: { formula: formula.value, nameEn: nameEn.value, cas: cas.value, synonyms: synonyms.value } };
}

/** A patch changes only the keys that are present. An unknown key is ignored; an empty patch is an error. */
export function parseChemicalPatch(body: Record<string, unknown>): Result<ChemicalPatch> {
  const patch: ChemicalPatch = {};
  if ('formula' in body) { const r = field(body, 'formula', CHEMICAL_LIMITS.formulaMax, 'invalid_formula', 'Công thức'); if (!r.ok) return r; patch.formula = r.value; }
  if ('name_en' in body) { const r = field(body, 'name_en', CHEMICAL_LIMITS.nameMax, 'invalid_name', 'Tên tiếng Anh'); if (!r.ok) return r; patch.nameEn = r.value; }
  if ('cas' in body) { const r = parseCas(body.cas); if (!r.ok) return r; patch.cas = r.value; }
  if ('synonyms' in body) { const r = parseSynonyms(body.synonyms); if (!r.ok) return r; patch.synonyms = r.value; }
  if ('hidden' in body) { if (typeof body.hidden !== 'boolean') return bad('invalid_hidden', 'Trạng thái ẩn không hợp lệ'); patch.hidden = body.hidden; }
  return Object.keys(patch).length ? { ok: true, value: patch } : bad('empty_patch', 'Không có gì để sửa');
}
