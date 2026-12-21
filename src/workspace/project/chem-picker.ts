// Combobox on the chemical name field of a trial (specs/chemical-master, tier C). The field stays free text:
// a suggestion only fills the name and sets `masterId`; any edit of the text afterwards clears `masterId`.
import { request } from '../../lib/api';
import { chemicalLabel, searchChemicals, type Chemical } from '../../chemicals/chemicals';
import { STORE, save } from '../core/state';
import { findStep, touch } from '../core/tree';
import type { ChemicalUse, Project } from '../../lib/workspace-types';

const LIST_ID = 'chemlist';
let list: Chemical[] | null = null;
let loadedFor: string | null | undefined;
let box: HTMLDivElement | null = null;
let field: HTMLInputElement | null = null;
let shown: Chemical[] = [];
let active = -1;

let loading: Promise<void> | null = null;

function ensureList(): Promise<void> {
  if (loading && loadedFor === STORE.workspaceId) return loading; // one request per workspace; later keystrokes wait for it
  loadedFor = STORE.workspaceId;
  list = null;
  const path = STORE.workspaceId
    ? `/chemicals?workspace=${encodeURIComponent(STORE.workspaceId)}`
    : '/chemicals';
  loading = request<{ chemicals: Chemical[] }>(path)
    .then((r) => {
      list = r.chemicals;
    })
    .catch(() => {
      list = [];
      loading = null;
      loadedFor = undefined;
    }); // no list: the field stays plain free text, retried on the next focus
  return loading;
}

function trialChem(input: HTMLInputElement): { chem: ChemicalUse; project: Project } | null {
  const m = /^chems\.(\d+)\.name$/.exec(input.dataset.path || '');
  const found = m && input.dataset.step ? findStep(input.dataset.step) : null;
  const chem = found && found.st.chems[Number(m![1])];
  return chem ? { chem, project: found.p } : null;
}

function close(): void {
  if (box) box.hidden = true;
  if (field) {
    field.setAttribute('aria-expanded', 'false');
    field.removeAttribute('aria-activedescendant');
  }
  shown = [];
  active = -1;
}

function place(): void {
  if (!box || !field) return;
  const r = field.getBoundingClientRect();
  const width = Math.min(Math.max(r.width, 240), innerWidth - 16);
  box.style.width = width + 'px';
  box.style.left = Math.max(8, Math.min(r.left, innerWidth - width - 8)) + 'px';
  const height = box.offsetHeight;
  box.style.top =
    (r.bottom + 4 + height > innerHeight && r.top - 4 - height > 0
      ? r.top - 4 - height
      : r.bottom + 4) + 'px';
}

function mark(): void {
  if (!box || !field) return;
  Array.from(box.children).forEach((el, i) =>
    el.setAttribute('aria-selected', String(i === active)),
  );
  if (active >= 0) {
    field.setAttribute('aria-activedescendant', `${LIST_ID}-${active}`);
    box.children[active].scrollIntoView({ block: 'nearest' });
  } else field.removeAttribute('aria-activedescendant');
}

function open(input: HTMLInputElement): void {
  field = input;
  shown = list ? searchChemicals(list, input.value) : [];
  if (!shown.length) return close();
  if (!box) {
    box = document.createElement('div');
    box.id = LIST_ID;
    box.className = 'ctxmenu';
    box.setAttribute('role', 'listbox');
    box.setAttribute('aria-label', 'Gợi ý hóa chất');
    box.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field
    box.addEventListener('mousemove', (e) => {
      // pointer and arrow keys share one highlight: move the active row, never a second :hover
      const i = Array.from(box!.children).indexOf(
        (e.target as HTMLElement).closest('.ctx-item') as Element,
      );
      if (i >= 0 && i !== active) {
        active = i;
        mark();
      }
    });
    box.addEventListener('click', (e) => {
      const i = Array.from(box!.children).indexOf(
        (e.target as HTMLElement).closest('.ctx-item') as Element,
      );
      if (i >= 0) choose(shown[i]);
    });
    document.body.appendChild(box);
  }
  box.replaceChildren(
    ...shown.map((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.className = 'ctx-item';
      b.id = `${LIST_ID}-${i}`;
      b.setAttribute('role', 'option');
      b.textContent = chemicalLabel(c);
      return b;
    }),
  );
  box.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  active = -1;
  mark();
  place();
  follow();
}

// A table can scroll inside the page: the field then moves behind its sticky header or out of the table's clip,
// while still inside the window. Hit testing at the field's centre tells whether the user can still see it.
function reachable(input: HTMLInputElement, r: DOMRect): boolean {
  const top = document
    .elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    .find((el) => el !== box);
  return !!top && (top === input || input.contains(top));
}

// The page can re-lay out while the list is open (autosave changes the header height): keep the list under its field.
let following = false;
function follow(): void {
  if (following) return;
  following = true;
  const step = (): void => {
    if (!box || box.hidden || !field || !field.isConnected) {
      following = false;
      if (box && !box.hidden) close();
      return;
    }
    const r = field.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || !reachable(field, r)) {
      close();
      following = false;
      return;
    } // field scrolled out of view, or under a sticky header or clipped by a scrolling table
    place();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function choose(c: Chemical): void {
  const input = field,
    target = input && trialChem(input);
  if (!input || !target) return close();
  input.value = c.name_en;
  target.chem.name = c.name_en;
  target.chem.masterId = c.id;
  touch(target.project);
  save();
  close();
}

document.addEventListener('focusin', (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.dataset || t.dataset.chem === undefined) return;
  t.setAttribute('role', 'combobox');
  t.setAttribute('aria-autocomplete', 'list');
  t.setAttribute('aria-controls', LIST_ID);
  t.setAttribute('aria-expanded', 'false');
  void ensureList();
});

document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.dataset || t.dataset.chem === undefined) return;
  const target = trialChem(t);
  if (target && target.chem.masterId) {
    const picked = list && list.find((c) => c.id === target.chem.masterId);
    if (!picked || picked.name_en !== t.value) {
      delete target.chem.masterId;
      save();
    }
  }
  void ensureList().then(() => {
    if (document.activeElement === t) open(t);
  });
});

document.addEventListener(
  'keydown',
  (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset || t.dataset.chem === undefined) return;
    const isOpen = !!box && !box.hidden;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!isOpen) open(t);
      if (!shown.length) return;
      e.preventDefault();
      active =
        e.key === 'ArrowDown'
          ? (active + 1) % shown.length
          : active <= 0
            ? shown.length - 1
            : active - 1;
      mark();
    } else if (e.key === 'Enter' && isOpen && active >= 0) {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === 'Escape' && isOpen) {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') close(); // keeps the typed text, no suggestion applied
  },
  true,
);

document.addEventListener('focusout', (e) => {
  if ((e.target as HTMLElement).dataset?.chem !== undefined) close();
});
addEventListener('routechange', close); // scroll and resize do not close: a phone keyboard fires both; `follow` re-anchors the list
