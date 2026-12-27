/* Overview layout rules (Memory UI Checks M20). Run by tests/ui-density.mjs; reads the screen as drawn.
 *   L1 uneven-row    cards that start on the same line end on the same line
 *   L2 empty-side    a list inside a card fills at least 90% of the card width */
() => {
  const view = document.getElementById('view') || document.body;
  const box = (e) => e.getBoundingClientRect();
  const name = (c) => (c.querySelector('h2')?.textContent || c.className).trim();
  const cards = [...view.querySelectorAll('section.card')].filter((c) => box(c).height > 0);
  const findings = [];
  cards.forEach((a, i) => {
    for (const b of cards.slice(i + 1))
      if (Math.abs(box(a).top - box(b).top) < 2 && Math.abs(box(a).bottom - box(b).bottom) > 2)
        findings.push(`L1 "${name(a)}" cao ${Math.round(box(a).height)}px, "${name(b)}" cao ${Math.round(box(b).height)}px trên cùng một hàng`);
    for (const list of a.querySelectorAll('.tk-list, table')) {
      const share = box(list).width / a.clientWidth;
      if (box(list).width && share < 0.9) findings.push(`L2 "${name(a)}" danh sách chỉ rộng ${Math.round(share * 100)}% thẻ`);
    }
  });
  return { findings: [...new Set(findings)], cards: cards.length };
}
