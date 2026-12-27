// `v` is a value: "đạt" typed in a step field must not turn into "passed" and be saved that way.
/** Text the user typed. The language switch must show it as written, even when it equals an interface string. */
const TYPED_FIELDS = new Set(
  'name title code purpose detail note taskNote procText lab username srcName unit v'.split(' '),
);
// Names the app gives new or unnamed items, and copies of them. They are interface text, so they keep translating.
const APP_NAMES =
  /^(Dự án( mới( \d+)?| chưa đặt tên)?|Mẫu|Mẫu cần xác định|Sơ đồ( \d+)?|Quy trình( chung)?)( \(bản sao\))*$/;

export function userText(data: unknown, appNames: string[] = []): Set<string> {
  const skip = new Set(appNames);
  const out = new Set<string>();
  const walk = (value: unknown, key: string): void => {
    if (typeof value === 'string') {
      const text = value.trim();
      if (text && TYPED_FIELDS.has(key) && !APP_NAMES.test(text) && !skip.has(text)) out.add(text);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, Array.isArray(value) ? key : k);
    }
  };
  walk(data, '');
  return out;
}
