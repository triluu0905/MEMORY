// Pure helpers for the chemical picker in the trial table (specs/chemical-master TECH, tier C). No DOM, no network.
export interface Chemical {
  id: string;
  scope: 'shared' | 'lab';
  formula: string;
  name_en: string;
  cas: string | null;
  synonyms: string[];
}

const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
const SUB_TO_DIGIT = new Map([...SUBSCRIPT].map((ch, i) => [ch, String(i)]));

/** Lower case, subscript digits to plain digits, no spaces: `h2so4` and `H₂SO₄` give the same key. */
export function normalizeSearch(text: string): string {
  return [...text.toLowerCase()]
    .map((ch) => SUB_TO_DIGIT.get(ch) ?? ch)
    .filter((ch) => !/\s/.test(ch))
    .join('');
}

/** `H2SO4` shown as `H₂SO₄`. A digit run after a letter or a closing bracket is a subscript; a leading coefficient (`5H2O`) is not. */
export function formulaDisplay(formula: string): string {
  return formula.replace(
    /([A-Za-z)\]])(\d+)/g,
    (_all, head: string, digits: string) =>
      head + [...digits].map((d) => SUBSCRIPT[Number(d)]).join(''),
  );
}

export function chemicalLabel(c: Pick<Chemical, 'formula' | 'name_en'>): string {
  return `${formulaDisplay(c.formula)} - ${c.name_en}`;
}

function rank(c: Chemical, q: string): number {
  const formula = normalizeSearch(c.formula),
    name = normalizeSearch(c.name_en),
    syn = c.synonyms.map(normalizeSearch);
  if (formula === q) return 0;
  if (formula.startsWith(q)) return 1;
  if (name.startsWith(q)) return 2;
  if (syn.some((s) => s.startsWith(q))) return 3;
  if (formula.includes(q)) return 4;
  if (name.includes(q)) return 5;
  if (syn.some((s) => s.includes(q))) return 6;
  return -1;
}

/** Best matches first: exact formula, then prefix, then inside the text. A lab row hides a shared row with the same formula and name. */
export function searchChemicals(list: Chemical[], query: string, limit = 8): Chemical[] {
  const q = normalizeSearch(query);
  if (!q) return [];
  const labKeys = new Set(
    list
      .filter((c) => c.scope === 'lab')
      .map((c) => normalizeSearch(c.formula) + '|' + normalizeSearch(c.name_en)),
  );
  return list
    .filter(
      (c) =>
        c.scope === 'lab' ||
        !labKeys.has(normalizeSearch(c.formula) + '|' + normalizeSearch(c.name_en)),
    )
    .map((c) => ({ c, r: rank(c, q) }))
    .filter((x) => x.r >= 0)
    .sort(
      (a, b) =>
        a.r - b.r ||
        (a.c.scope === b.c.scope ? 0 : a.c.scope === 'lab' ? -1 : 1) ||
        a.c.name_en.length - b.c.name_en.length ||
        a.c.name_en.localeCompare(b.c.name_en),
    )
    .slice(0, limit)
    .map((x) => x.c);
}
