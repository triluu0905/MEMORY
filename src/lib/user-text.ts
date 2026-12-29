// `v` is a value: "đạt" typed in a step field must not turn into "passed" and be saved that way.
/** Text the user typed. The language switch must show it as written, even when it equals an interface string. */
const TYPED_FIELDS = new Set(
  'name title code purpose detail note taskNote procText lab username srcName unit v'.split(' '),
);
// Names the app gives new or unnamed items. They are interface text, so they keep translating.
const APP_NAMES =
  /^(Dự án( mới( \d+)?| chưa đặt tên)?|Mẫu|Mẫu cần xác định|Sơ đồ( \d+)?|Quy trình( chung)?)$/;

/** `marked`: typed only in custom fields. The page shows it in elements with translate="no", see i18n.ts. */
export type UserText = { typed: ReadonlySet<string>; marked: ReadonlySet<string> };

export function userText(data: unknown, appNames: string[] = []): UserText {
  const skip = new Set(appNames);
  const typed = new Set<string>();
  const inFields = new Set<string>();
  const elsewhere = new Set<string>();
  const walk = (value: unknown, key: string, field: boolean): void => {
    if (typeof value === 'string') {
      // The app adds the ending of a copy; what stands before it may be typed.
      const text = value.trim().replace(/( \(bản sao\))+$/, '');
      if (text && TYPED_FIELDS.has(key) && !APP_NAMES.test(text) && !skip.has(text)) {
        typed.add(text);
        (field ? inFields : elsewhere).add(text);
      }
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        const own = Array.isArray(value) ? key : k;
        walk(v, own, field || own === 'fields' || own === 'values');
      }
    }
  };
  walk(data, '', false);
  return { typed, marked: new Set([...inFields].filter((text) => !elsewhere.has(text))) };
}
