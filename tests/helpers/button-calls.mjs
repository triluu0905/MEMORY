// Screens write button and field classes as calls into src/ui/button.ts and field.ts. The tests that read source code need the
// markup, so put the class attribute back where each call is.
const CALL = String.raw`(btnClass|xClass|iptClass|selClass|taClass|noteClass)\(((?:[^()]|\([^()]*\))*)\)`;

function attribute(name, args) {
  const words = args.includes('?')
    ? ''
    : (args.match(/'[\w -]*'/g) ?? []).map((w) => w.slice(1, -1)).join(' ');
  const base = {
    btnClass: 'btn',
    xClass: 'x',
    iptClass: 'ipt',
    selClass: 'sel',
    taClass: 'ta',
    noteClass: 'ta grow',
  }[name];
  return `class="${[base, words].filter(Boolean).join(' ')}"`;
}

// An icon call becomes the sprite markup; a computed name or class keeps only what is written out.
const ICON = String.raw`iconSvg\(((?:[^()]|\([^()]*\))*)\)`;
function iconMarkup(args) {
  const name = /^\s*'([\w-]+)'/.exec(args)?.[1];
  const id = name ? (name.startsWith('i-') ? name : `i-${name}`) : '';
  const cls = /cls: '([\w -]+)'/.exec(args)?.[1];
  return `<svg class="i${cls ? ` ${cls}` : ''}"><use href="#${id}"/></svg>`;
}

const expandIconCalls = (source) =>
  source
    .replace(new RegExp(String.raw`\$\{\s*${ICON}\s*\}`, 'g'), (_, args) => iconMarkup(args))
    .replace(new RegExp(String.raw`(['\`])\s*\+\s*${ICON}\s*\+\s*\1`, 'g'), (_, q, args) =>
      iconMarkup(args),
    )
    .replace(
      new RegExp(String.raw`('\s*\+\s*)?(?<!const )${ICON}(\s*\+\s*')?`, 'g'),
      (_, before, args, after) => `${before ? '' : "'"}${iconMarkup(args)}${after ? '' : "'"}`,
    );

// A card header call keeps its title and note readable as text nodes.
const expandCardHeads = (source) =>
  source
    .replace(/(cardHead\(\{\s*title: )'((?:[^'\\\n]|\\.)*)'/g, "$1'<h3>$2</h3>'")
    .replace(/(cardHead\(\{[^{}]{0,200}?\bnote: )'((?:[^'\\\n]|\\.)*)'/g, "$1'<p>$2</p>'");

export const expandButtonCalls = (source) =>
  expandIconCalls(expandCardHeads(source))
    .replace(new RegExp(String.raw`\$\{\s*${CALL}\s*\}`, 'g'), (_, name, args) =>
      attribute(name, args),
    )
    .replace(new RegExp(String.raw`(['\`])\s*\+\s*${CALL}\s*\+\s*\1`, 'g'), (_, q, name, args) =>
      attribute(name, args),
    );
