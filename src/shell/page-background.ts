// A person's own page background (specs/settings, "Mã nền"). The code is untrusted text: it is read here,
// never run. Only numbers and #rrggbb colors reach the drawing, and one mistake rejects the whole code.
// No DOM, no I/O. Compiled for unit tests (tests/page-background.mjs) and bundled into the app.

export const CODE_MAX = 4000;
export const SHAPES_MAX = 50;
export const PATTERNS = [
  'plain',
  'grid',
  'dots',
  'lines',
  'columns',
  'diagonal',
  'cross',
  'graph',
  'checker',
  'triangle',
  'hexagon',
  'wave',
  'zigzag',
] as const;
export type Pattern = (typeof PATTERNS)[number];

const RANGES = {
  gap: [8, 64],
  weight: [0.5, 8],
  angle: [0, 360],
  opacity: [5, 100],
} as const;
const TILE = [4, 200] as const;
const POINT = [-200, 400] as const;
const POINTS = { line: 4, curve: 6, circle: 3, rect: 4 } as const;
const DEFAULT_LINE = '#94a3b8';
const DEFAULT_GAP = 19;

export interface Shape {
  kind: keyof typeof POINTS;
  at: number[];
  color: string;
  weight?: number;
}
export interface PageBackground {
  color?: string;
  pattern: Pattern;
  line: string;
  gap: number;
  weight: number;
  angle: number;
  opacity: number;
  tile?: { width: number; height: number; shapes: Shape[] };
}
export type CodeError =
  | 'empty'
  | 'too-long'
  | 'syntax'
  | 'name'
  | 'value'
  | 'range'
  | 'shapes'
  | 'mix';
export type Parsed =
  | { ok: true; background: PageBackground }
  | { ok: false; error: CodeError; line: number; name: string };

class Fail {
  constructor(
    readonly error: CodeError,
    readonly at: number,
    readonly name = '',
  ) {}
}

interface Block {
  head: string;
  at: number;
  body: string;
  children: Block[];
}

/** `[head: body [child] ]`: the text before the first child is the body; nothing may follow a child. */
function readBlocks(text: string): Block {
  let i = 0;
  const space = () => {
    while (/\s/.test(text[i] ?? '')) i += 1;
  };
  const block = (depth: number): Block => {
    const at = i;
    if (text[i] !== '[' || depth > 2) throw new Fail('syntax', at);
    i += 1;
    const start = i;
    while (i < text.length && text[i] !== '[' && text[i] !== ']') i += 1;
    const own = text.slice(start, i);
    const colon = own.indexOf(':');
    const word = /^\s*page\b/.test(own) ? 'page' : own.slice(0, Math.max(colon, 0)).trim();
    const body = word === 'page' ? own.replace(/^\s*page\b/, '') : own.slice(colon + 1);
    const children: Block[] = [];
    space();
    while (text[i] === '[') {
      children.push(block(depth + 1));
      space();
    }
    if (text[i] !== ']') throw new Fail('syntax', Math.min(i, text.length - 1));
    i += 1;
    return { head: word, at, body: body.trim(), children };
  };
  space();
  const root = block(0);
  space();
  if (i < text.length) throw new Fail('syntax', i);
  return root;
}

function num(
  text: string,
  [min, max]: readonly [number, number],
  at: number,
  name: string,
): number {
  if (!/^-?\d{1,4}(\.\d{1,3})?$/.test(text)) throw new Fail('value', at, name);
  const value = Number(text);
  if (value < min || value > max) throw new Fail('range', at, name);
  return value;
}

function hex(text: string, at: number, name: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(text)) throw new Fail('value', at, name);
  return text.toLowerCase();
}

function readShape(block: Block): Shape {
  const kind = block.head as Shape['kind'];
  if (!Object.hasOwn(POINTS, kind) || block.children.length)
    throw new Fail('name', block.at, block.head);
  const [first = '', ...rest] = block.body.split(',').map((part) => part.trim());
  const values = first.split(/\s+/);
  if (values.length !== POINTS[kind]) throw new Fail('value', block.at, kind);
  const shape: Shape = {
    kind,
    at: values.map((v) => num(v, POINT, block.at, kind)),
    color: DEFAULT_LINE,
  };
  // A negative radius or size draws nothing and is always a mistake.
  const sizes = kind === 'circle' ? shape.at.slice(2) : kind === 'rect' ? shape.at.slice(2) : [];
  if (sizes.some((size) => size < 0)) throw new Fail('range', block.at, kind);
  for (const part of rest) {
    const [name = '', value = '', extra] = part.split(/\s+/);
    if (extra !== undefined) throw new Fail('value', block.at, name);
    if (name === 'color') shape.color = hex(value, block.at, name);
    else if (name === 'weight') shape.weight = num(value, RANGES.weight, block.at, name);
    else throw new Fail('name', block.at, name);
  }
  return shape;
}

export function parseBackground(code: string): Parsed {
  const lineOf = (at: number) => code.slice(0, at).split('\n').length;
  try {
    if (!code.trim()) throw new Fail('empty', 0);
    if (code.length > CODE_MAX) throw new Fail('too-long', 0);
    const root = readBlocks(code);
    if (root.head !== 'page') throw new Fail('syntax', root.at);
    const result: PageBackground = {
      pattern: 'grid',
      line: DEFAULT_LINE,
      gap: DEFAULT_GAP,
      weight: 1,
      angle: 0,
      opacity: 100,
    };
    const given = new Set<string>();
    for (const part of root.body
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)) {
      const colon = part.indexOf(':');
      const name = part.slice(0, colon).trim();
      const value = part.slice(colon + 1).trim();
      const at = code.indexOf(part, root.at);
      if (colon < 0 || given.has(name)) throw new Fail('syntax', at, name);
      given.add(name);
      if (name === 'color' || name === 'line') result[name] = hex(value, at, name);
      else if (name === 'pattern') {
        const pattern = PATTERNS.find((p) => p === value);
        if (!pattern) throw new Fail('value', at, name);
        result.pattern = pattern;
      } else if (name === 'gap' || name === 'weight' || name === 'angle' || name === 'opacity')
        result[name] = num(value, RANGES[name], at, name);
      else throw new Fail('name', at, name);
    }
    const [tile, second] = root.children;
    if (second) throw new Fail('syntax', second.at);
    if (tile) {
      if (tile.head !== 'tile') throw new Fail('name', tile.at, tile.head);
      if (['pattern', 'gap', 'weight', 'line'].some((name) => given.has(name)))
        throw new Fail('mix', tile.at);
      const size = tile.body.split(/\s+/);
      if (size.length !== 2) throw new Fail('value', tile.at, 'tile');
      if (tile.children.length > SHAPES_MAX) throw new Fail('shapes', tile.at);
      result.tile = {
        width: num(size[0]!, TILE, tile.at, 'tile'),
        height: num(size[1]!, TILE, tile.at, 'tile'),
        shapes: tile.children.map(readShape),
      };
    }
    return { ok: true, background: result };
  } catch (error) {
    if (!(error instanceof Fail)) throw error;
    return { ok: false, error: error.error, line: lineOf(error.at), name: error.name };
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** The built-in patterns, drawn in a square or near-square tile `gap` wide. */
function presetTile(b: PageBackground): { width: number; height: number; body: string } {
  const g = b.gap;
  const h = g / 2;
  const stroke = (d: string, weight = b.weight) =>
    `<path d="${d}" fill="none" stroke="${b.line}" stroke-width="${weight}"/>`;
  const square = (body: string, side = g) => ({ width: side, height: side, body });
  switch (b.pattern) {
    case 'plain':
      return square('');
    case 'grid':
      return square(stroke(`M${g} 0H0V${g}`, b.weight * 2));
    case 'dots':
      return square(`<circle cx="${h}" cy="${h}" r="${round(b.weight * 1.25)}" fill="${b.line}"/>`);
    case 'lines':
      return square(stroke(`M0 0H${g}`, b.weight * 2));
    case 'columns':
      return square(stroke(`M0 0V${g}`, b.weight * 2));
    case 'diagonal':
      return square(stroke(`M0 ${g}L${g} 0M${-h} ${h}L${h} ${-h}M${h} ${g + h}L${g + h} ${h}`));
    case 'cross':
      return square(
        stroke(
          `M${h} ${round(g * 0.3)}V${round(g * 0.7)}M${round(g * 0.3)} ${h}H${round(g * 0.7)}`,
        ),
      );
    case 'graph': {
      const big = g * 4;
      const minor = [1, 2, 3].map((n) => `M${n * g} 0V${big}M0 ${n * g}H${big}`).join('');
      return square(stroke(minor, b.weight / 2) + stroke(`M${big} 0H0V${big}`, b.weight * 2), big);
    }
    case 'checker':
      return square(
        `<path d="M0 0h${g}v${g}H0zM${g} ${g}h${g}v${g}h${-g}z" fill="${b.line}"/>`,
        g * 2,
      );
    case 'triangle': {
      const height = round(g * 0.866);
      return {
        width: g,
        height,
        body: stroke(
          `M0 0H${g}M0 ${height}H${g}M0 0L${h} ${height}L${g} 0M0 ${height}L${h} 0L${g} ${height}`,
        ),
      };
    }
    case 'hexagon': {
      const u = g / 6;
      const y = (n: number) => round(n * u);
      return {
        width: g,
        height: y(10.392),
        body: stroke(
          `M${h} 0V${y(1.732)}L0 ${y(3.464)}V${y(6.928)}L${h} ${y(8.66)}V${y(10.392)}M${h} ${y(1.732)}L${g} ${y(3.464)}V${y(6.928)}L${h} ${y(8.66)}`,
        ),
      };
    }
    case 'wave': {
      const q = g / 4;
      return { width: g, height: h, body: stroke(`M0 ${q}Q${q} 0 ${h} ${q}T${g} ${q}`) };
    }
    case 'zigzag':
      return {
        width: g,
        height: h,
        body: stroke(`M0 ${round(g * 0.4)}L${h} ${round(g * 0.1)}L${g} ${round(g * 0.4)}`),
      };
  }
}

function drawShape({ kind, at, color, weight }: Shape): string {
  const [a, b, c, d, e, f] = at;
  const outline = `fill="none" stroke="${color}" stroke-width="${weight ?? 1}"`;
  const area = weight === undefined ? `fill="${color}"` : outline;
  if (kind === 'line') return `<path d="M${a} ${b}L${c} ${d}" ${outline}/>`;
  if (kind === 'curve') return `<path d="M${a} ${b}Q${c} ${d} ${e} ${f}" ${outline}/>`;
  if (kind === 'circle') return `<circle cx="${a}" cy="${b}" r="${c}" ${area}/>`;
  return `<rect x="${a}" y="${b}" width="${c}" height="${d}" ${area}/>`;
}

/** An SVG that fills whatever box it is the background of; the tile repeats inside it. */
export function backgroundSvg(b: PageBackground): string {
  const tile = b.tile
    ? { width: b.tile.width, height: b.tile.height, body: b.tile.shapes.map(drawShape).join('') }
    : presetTile(b);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>` +
    `<pattern id="p" width="${tile.width}" height="${tile.height}" patternUnits="userSpaceOnUse" patternTransform="rotate(${b.angle})">` +
    `<g opacity="${b.opacity / 100}">${tile.body}</g></pattern></defs>` +
    `<rect width="100%" height="100%" fill="url(#p)"/></svg>`
  );
}

export const backgroundImage = (b: PageBackground): string =>
  `url("data:image/svg+xml,${encodeURIComponent(backgroundSvg(b))}")`;

const luminance = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** True when the page color leaves the light theme's text below 4.5:1. */
export function hardToRead(color: string, ink = '#0e2123'): boolean {
  const [low, high] = [luminance(color), luminance(ink)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05) < 4.5;
}

/** Copied with the current code so that an assistant can write a new one. No user data goes in. */
export const AI_GUIDE = `Write a page background code for my app. Answer with the code only.
Form: [page color: #rrggbb, pattern: NAME, line: #rrggbb, gap: 8-64, weight: 0.5-8, angle: 0-360, opacity: 5-100]
NAME is one of: ${PATTERNS.join(', ')}. Every setting is optional.
To draw your own repeating tile, leave out pattern, line, gap and weight and write:
[page color: #rrggbb
  [tile: WIDTH HEIGHT
    [line: x1 y1 x2 y2, color #rrggbb, weight 1]
    [curve: x1 y1 cx cy x2 y2, color #rrggbb, weight 1]
    [circle: x y radius, color #rrggbb]
    [rect: x y width height, color #rrggbb]
  ]
]
Tile sides are 4-200, at most ${SHAPES_MAX} shapes. A circle or rect is filled; add "weight N" to draw only its outline.
Keep the page color light so that dark text stays readable.`;
