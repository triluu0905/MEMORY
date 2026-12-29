// Validation for a lab's catalog. Pure functions, no database. Limits mirror the CHECKs in schema.sql.
import { FIELD_NAME_MAX, FIELD_UNIT_MAX, sameName, tidy } from '../src/lib/step-fields.js';
import { TYPE_NAME_MAX, isTypeName } from '../src/lib/lab-catalog.js';
import { bad, type Result } from './input.js';
import { ANALYSIS_TYPES } from './analysis-validate.js';

export const CATALOG_LIMITS = { fields: 100, types: 30, typeName: TYPE_NAME_MAX, headerName: 120, headerParent: 120, headerAddress: 200 } as const;
/** The catch-all type. A lab cannot hide it, so there is always a type to pick. */
const ALWAYS_SHOWN = 'Khác';

export type CatalogKind = 'field' | 'analysis_type';
export type CatalogInput = { kind: CatalogKind; name: string; unit: string };
export type ReportHeader = { name: string; parent: string; address: string };

/** Tidied text of at most `max` characters, or null for anything that is not such a text. */
function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const out = tidy(value);
  return out.length <= max ? out : null;
}

const builtIn = (name: string) => [...ANALYSIS_TYPES].find(type => sameName(type, name));

export function parseField(body: Record<string, unknown>): Result<{ name: string; unit: string }> {
  const name = text(body.name, FIELD_NAME_MAX);
  if (!name) return bad('invalid_name', `Tên trường cần từ 1 đến ${FIELD_NAME_MAX} ký tự`);
  const unit = text(body.unit, FIELD_UNIT_MAX);
  if (unit === null) return bad('invalid_unit', `Đơn vị tối đa ${FIELD_UNIT_MAX} ký tự`);
  return { ok: true, value: { name, unit } };
}

export function parseNewItem(body: Record<string, unknown>): Result<CatalogInput> {
  if (body.kind === 'field') {
    const field = parseField({ name: body.name, unit: body.unit ?? '' });
    return field.ok ? { ok: true, value: { kind: 'field', ...field.value } } : field;
  }
  if (body.kind !== 'analysis_type') return bad('invalid_kind', 'Loại mục không hợp lệ');
  const name = text(body.name, CATALOG_LIMITS.typeName);
  // Also refuses control characters, which would make every result of this type unsavable.
  if (!name || !isTypeName(name)) return bad('invalid_name', `Tên loại phân tích cần từ 1 đến ${CATALOG_LIMITS.typeName} ký tự`);
  if (builtIn(name)) return bad('built_in', 'Loại phân tích này đã có sẵn');
  return { ok: true, value: { kind: 'analysis_type', name, unit: '' } };
}

export function parseBuiltIn(body: Record<string, unknown>): Result<{ name: string; hidden: boolean }> {
  const name = typeof body.name === 'string' ? builtIn(body.name) : undefined;
  if (!name || typeof body.hidden !== 'boolean') return bad('invalid_type', 'Loại phân tích không hợp lệ');
  if (name === ALWAYS_SHOWN) return bad('always_shown', 'Loại này luôn hiện, không ẩn được');
  return { ok: true, value: { name, hidden: body.hidden } };
}

export function parseReportHeader(body: Record<string, unknown>): Result<ReportHeader> {
  const name = text(body.name, CATALOG_LIMITS.headerName);
  const parent = text(body.parent, CATALOG_LIMITS.headerParent);
  const address = text(body.address, CATALOG_LIMITS.headerAddress);
  if (name === null || parent === null || address === null) return bad('invalid_header', 'Thông tin đầu báo cáo quá dài hoặc không hợp lệ');
  return { ok: true, value: { name, parent, address } };
}
