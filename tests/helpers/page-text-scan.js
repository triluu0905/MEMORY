/* Runs inside the page. Records every text a user can read or hear that is still Vietnamese, including short-lived
 * notices, because it looks again after every change. Playwright adds it before the page's own scripts.
 * The pattern of Vietnamese text comes from tests/helpers/vietnamese.mjs through window.__viPattern. */
(() => {
  const patterns = window.__viPattern.map(([source, flags]) => new RegExp(source, flags));
  const isVi = (text) => patterns.some((p) => p.test(text));
  // A policy page holds both languages and hides one; a language button is written in the language it switches to.
  const MEANT = '[data-lang="vi"],[data-no-translate]';
  const ATTRS = ['placeholder', 'title', 'aria-label', 'data-label', 'alt'];
  const found = new Map();
  const place = (el) => {
    const near = el?.closest?.('[data-act],[id],[class]');
    if (!near) return el?.tagName?.toLowerCase() || 'page';
    return near.dataset.act
      ? `data-act=${near.dataset.act}`
      : near.id
        ? `#${near.id}`
        : `.${[...near.classList].join('.')}`;
  };
  const note = (text, el, kind) => {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (clean && isVi(clean) && !found.has(clean)) found.set(clean, `${kind} ${place(el)}`);
  };
  const scan = () => {
    note(document.title, null, 'title of');
    if (!document.body) return;
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = texts.nextNode()); )
      if (!n.parentElement?.closest(`script,style,template,noscript,${MEANT}`))
        note(n.nodeValue, n.parentElement, 'text in');
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest(MEANT)) continue;
      for (const a of ATTRS) if (el.hasAttribute(a)) note(el.getAttribute(a), el, `${a} on`);
      if (el instanceof HTMLInputElement && ['text', 'search', 'button', 'submit'].includes(el.type))
        note(el.value, el, 'value of');
    }
  };
  let last = performance.now();
  let queued = false;
  // Until the page has loaded and gone quiet it shows its raw HTML, which the app is still translating.
  let ready = false;
  addEventListener('load', () => {
    const wait = setInterval(() => {
      if (performance.now() - last > 80) {
        clearInterval(wait);
        ready = true;
      }
    }, 20);
  });
  const start = () => {
    // The app translates in its own observer, right after a change. A task later the page shows its final text.
    new MutationObserver(() => {
      last = performance.now();
      if (queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        if (ready) scan();
      });
    }).observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
  };
  if (document.documentElement) start();
  else addEventListener('DOMContentLoaded', start);

  /* Everything a user can press now. The key ignores numbers, so ten equal rows count as one button. */
  const SHELL = '#side,.side,.sidebar,aside,header,.topbar';
  const pressable = () => {
    const out = [];
    for (const el of document.querySelectorAll(
      'button,summary,[role="button"],[role="tab"],[role="menuitem"],[data-act]',
    )) {
      if (
        el.disabled ||
        el.closest(MEANT) ||
        el.matches('input,select,textarea') ||
        !el.getClientRects().length ||
        getComputedStyle(el).visibility === 'hidden'
      )
        continue;
      if (el.matches('a[href]') && !el.dataset.act) continue;
      const label = (el.getAttribute('aria-label') || el.textContent || el.title || '')
        .replace(/\s+/g, ' ')
        .replace(/\d+/g, '#')
        .trim()
        .slice(0, 40);
      const name = el.dataset.act || el.id || Object.keys(el.dataset)[0] || el.className;
      out.push({ el, key: `${name}|${label}`, name: `${label || name}`, shell: !!el.closest(SHELL) });
    }
    return out;
  };
  window.__lang = {
    quiet: () => (ready ? performance.now() - last : 0),
    read: () => {
      scan();
      return [...found];
    },
    list: () => {
      const seen = new Set();
      return pressable()
        .filter((x) => !seen.has(x.key) && seen.add(x.key))
        .map(({ key, name, shell }) => ({ key, name, shell }));
    },
    press: (key) => {
      const hit = pressable().find((x) => x.key === key);
      hit?.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      return !!hit;
    },
  };
})();
