/* Lists the texts a source file can put on screen: whole text nodes and whole label attributes, after joining
 * `+` and `${}` pieces. A value known only at run time becomes "7", so it fits both number and text slots. */
import ts from 'typescript';

const LABELS = new Set(['placeholder', 'title', 'aria-label', 'data-label']);
const VALUE = '7';

const isPlus = (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken;
const isFallback = (n) =>
  ts.isBinaryExpression(n) &&
  [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(n.operatorToken.kind);
const hasText = (n) =>
  ts.isStringLiteralLike(n) ||
  ts.isTemplateExpression(n) ||
  Boolean(ts.forEachChild(n, (c) => hasText(c) || undefined));
// `i + 1` is a number, not a join.
const isJoin = (n) => isPlus(n) && hasText(n);
const isText = (n) => ts.isStringLiteralLike(n) || ts.isTemplateExpression(n) || isJoin(n);
// `en ? 'English' : 'Tiếng Việt'` picks its own language, so its Vietnamese branch never shows in English.
const picksLanguage = (n) => ts.isConditionalExpression(n) && n.condition.getText() === 'en';
// The first argument of these is a history line: its <b> is dropped, and i18n-sentences.mjs checks the whole line.
const HISTORY_CALL = 'logA';
// Calls that return an element, so the text before and after them are separate text nodes.
const ELEMENT_CALL = /^(ico|icon)$|^arrow$/;

/* A small HTML reader. Each state is one way the markup can have gone so far; branches of a condition add states. */
const start = (text) => {
  // A piece such as `" aria-label="…"` or ` disabled title="…"` continues a tag opened elsewhere.
  const attribute = text.search(/[\w-]+="/);
  const tag = text.indexOf('<');
  if (attribute >= 0 && (tag < 0 || attribute < tag)) return { mode: 'tag', text: '', name: '' };
  return { mode: 'text', text: '', name: '' };
};

function read(state, chunk, found) {
  let { mode, text, name } = state;
  for (const char of chunk) {
    if (mode === 'text') {
      if (char === '<') {
        found.add(text);
        [mode, text] = ['tag', ''];
      } else text += char;
    } else if (mode === 'tag') {
      if (char === '>') [mode, text] = ['text', ''];
      else if (char === '"') {
        name = /([\w-]+)=$/.exec(text)?.[1] ?? '';
        // A quote with no name before it closes an attribute opened elsewhere.
        [mode, text] = name ? ['value', ''] : ['tag', ''];
      } else text += char;
    } else if (char === '"') {
      if (LABELS.has(name)) found.add(text);
      [mode, text] = ['tag', ''];
    } else text += char;
  }
  return { mode, text, name };
}

const unique = (states) => [
  ...new Map(states.map((s) => [`${s.mode}|${s.name}|${s.text}`, s])).values(),
];

function firstText(n) {
  if (ts.isStringLiteralLike(n)) return n.text;
  if (ts.isTemplateExpression(n))
    return n.head.text + n.templateSpans.map((s) => VALUE + s.literal.text).join('');
  if (isJoin(n)) return firstText(n.left) + firstText(n.right);
  return VALUE;
}

export function screenTexts(sourceFile) {
  const all = new Set();
  const visited = new Set();

  function run(node, states, found) {
    if (ts.isParenthesizedExpression(node)) return run(node.expression, states, found);
    if (ts.isStringLiteralLike(node)) {
      visited.add(node);
      return unique(states.map((s) => read(s, node.text, found)));
    }
    if (ts.isTemplateExpression(node)) {
      visited.add(node);
      let next = unique(states.map((s) => read(s, node.head.text, found)));
      for (const span of node.templateSpans) {
        next = run(span.expression, next, found);
        next = unique(next.map((s) => read(s, span.literal.text, found)));
      }
      return next;
    }
    if (isJoin(node)) {
      visited.add(node);
      return run(node.right, run(node.left, states, found), found);
    }
    if (picksLanguage(node)) return run(node.whenTrue, states, found);
    if (ts.isConditionalExpression(node)) {
      visit(node.condition);
      return unique([...run(node.whenTrue, states, found), ...run(node.whenFalse, states, found)]);
    }
    // `name || ''` is user data that may be empty.
    if (isFallback(node) && !(ts.isStringLiteralLike(node.right) && !node.right.text))
      return unique([...run(node.left, states, found), ...run(node.right, states, found)]);
    visit(node);
    const callee = ts.isCallExpression(node)
      ? node.expression.getText(sourceFile)
      : node.getText(sourceFile);
    if (ELEMENT_CALL.test(callee))
      return unique(states.map((s) => read(s, s.mode === 'text' ? '<i>' : '', found)));
    return unique(states.map((s) => read(s, VALUE, found)));
  }

  function visit(node) {
    if (visited.has(node) || ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
    if (picksLanguage(node)) return visit(node.whenTrue);
    if (ts.isCallExpression(node) && node.expression.getText(sourceFile) === HISTORY_CALL) {
      return node.arguments.slice(1).forEach(visit);
    }
    if (isText(node)) {
      const found = new Set();
      for (const s of run(node, [start(firstText(node))], found))
        if (s.mode === 'text') found.add(s.text);
      for (const text of found) all.add(text.replace(/&amp;/g, '&').trim());
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return [...all].filter(Boolean);
}
