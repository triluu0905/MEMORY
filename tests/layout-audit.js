/* Layout audit: paste into the browser console (or inject via the browser tool)
 * on any page. Returns a list of suspected layout defects.
 * Checks: page horizontal overflow, elements sticking out of the viewport,
 * clipped text, zero-size visible boxes, decorative pseudo-elements
 * (::before/::after gradients) that tint a visible edge, fixed/absolute overlaps.
 * Run at several widths (375, 768, 1280) via the browser's viewport emulation. */
(() => {
  const out = [];
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const sel = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') +
    (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '');
  const add = (type, e, note) => out.push({ type, el: sel(e), note });

  if (document.documentElement.scrollWidth > vw + 1)
    out.push({ type: 'page-h-scroll', el: 'html', note: `scrollWidth ${document.documentElement.scrollWidth} > ${vw}` });

  for (const e of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
    const r = e.getBoundingClientRect();

    if (r.width > 0 && r.height > 0 && (r.right > vw + 1 || r.left < -1) && cs.position !== 'fixed' &&
        !e.closest('[style*="overflow"], .nav, .tblwrap'))
      add('outside-viewport-x', e, `left ${r.left | 0}, right ${r.right | 0}, vw ${vw}`);

    if (['hidden', 'clip'].includes(cs.overflowX) && e.scrollWidth > e.clientWidth + 1 &&
        cs.textOverflow !== 'ellipsis' && e.clientWidth > 0)
      add('clipped-content', e, `scrollWidth ${e.scrollWidth} > clientWidth ${e.clientWidth}`);

    if (r.width === 0 && r.height > 0 && e.children.length === 0 && e.textContent.trim())
      add('zero-width-with-text', e, e.textContent.trim().slice(0, 30));

    for (const ps of ['::before', '::after']) {
      const p = getComputedStyle(e, ps);
      if (p.content === 'none' || p.content === 'normal') continue;
      if (/gradient/.test(p.backgroundImage) && p.position === 'absolute' && r.height > 100 && r.width > 100)
        add('decorative-gradient', e, `${ps} ${p.backgroundImage.slice(0, 90)}...`);
    }
  }

  // Overlaps among fixed/sticky layers inside the viewport
  const layers = [...document.querySelectorAll('body *')].filter((e) => {
    const c = getComputedStyle(e);
    return c.position === 'fixed' && c.display !== 'none' && +c.opacity > 0 && c.pointerEvents !== 'none';
  });
  for (let i = 0; i < layers.length; i++)
    for (let j = i + 1; j < layers.length; j++) {
      const a = layers[i].getBoundingClientRect(), b = layers[j].getBoundingClientRect();
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
        out.push({ type: 'fixed-overlap', el: sel(layers[i]) + ' x ' + sel(layers[j]), note: '' });
    }

  console.table(out);
  return { viewport: `${vw}x${vh}`, page: location.pathname, count: out.length, issues: out };
})();
