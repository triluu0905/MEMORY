// "Hóa chất của lab" section of the lab page (specs/chemical-master, tier D). Admins add, edit and hide the lab's own
// chemicals; members see the list read only. A suspended lab is read only for everyone. The server enforces all of it.
import { ApiError, json, request } from '../lib/api';
import { ask } from '../ui/dialog';
import { formulaDisplay, type Chemical } from './chemicals';
import { translateText } from '../lib/i18n';

type LabChemical = Chemical & { hidden: boolean };
const t = (value: string) => translateText(value);
function esc(value: unknown) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

/** Synonyms are typed as one text with `;` or `,` between them. */
const splitSynonyms = (text: string) =>
  text
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);
const patchBody = (v: Record<string, string>) => ({
  formula: v.formula,
  name_en: v.name_en,
  cas: v.cas || '',
  synonyms: splitSynonyms(v.synonyms || ''),
});

function row(c: LabChemical, canEdit: boolean): string {
  const meta = [
    c.cas ? `CAS ${esc(c.cas)}` : '',
    c.synonyms.length ? esc(c.synonyms.join('; ')) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const actions = canEdit
    ? `<span class="row-actions"><button type="button" data-chem-edit="${esc(c.id)}">${t('Sửa')}</button><button type="button" data-chem-hide="${esc(c.id)}" data-hidden="${c.hidden ? '1' : '0'}">${c.hidden ? t('Hiện lại') : t('Ẩn')}</button></span>`
    : '';
  return `<li${c.hidden ? ' class="chem-hidden"' : ''}><span><b>${esc(formulaDisplay(c.formula))}</b> - ${esc(c.name_en)}${c.hidden ? ` <span class="tag">${t('đã ẩn')}</span>` : ''}${meta ? `<small>${meta}</small>` : ''}</span>${actions}</li>`;
}

/** Loads the lab's list and returns the section HTML plus a function that wires its buttons. `reload` redraws the page. */
export async function chemicalsSection(
  slug: string,
  admin: boolean,
  suspended: boolean,
): Promise<{
  html: string;
  bind: (root: HTMLElement, reload: () => Promise<void>, fail: (text: string) => void) => void;
}> {
  const { chemicals } = await request<{ chemicals: LabChemical[] }>(`/orgs/${slug}/chemicals`);
  const canEdit = admin && !suspended;
  const form = canEdit
    ? `<h3>${t('Thêm hóa chất')}</h3><form id="chem-add" class="chem-form"><input name="formula" placeholder="${t('Công thức, ví dụ H2SO4')}" aria-label="${t('Công thức')}" maxlength="80" required><input name="name_en" placeholder="${t('Tên tiếng Anh, ví dụ Sulfuric acid')}" aria-label="${t('Tên tiếng Anh')}" maxlength="200" required><input name="cas" placeholder="${t('Số CAS (không bắt buộc)')}" aria-label="CAS" maxlength="12"><input name="synonyms" placeholder="${t('Tên khác, cách nhau bằng dấu chấm phẩy')}" aria-label="${t('Tên khác')}"><button>${t('Thêm')}</button></form>`
    : '';
  const reason = suspended
    ? `<p class="err">${t('Lab đang bị tạm khóa nên không thêm, sửa hoặc ẩn hóa chất được.')}</p>`
    : '';
  const hint = `<p>${admin ? t('Chất của lab hiện cùng danh mục chung khi chọn hóa chất trong lần thử. Chất đã ẩn không còn hiện trong gợi ý.') : t('Chỉ admin lab thêm, sửa hoặc ẩn được. Bạn chọn các chất này trong lần thử.')}</p>`;
  const list = chemicals.length
    ? `<ul class="chem-list">${chemicals.map((c) => row(c, canEdit)).join('')}</ul>`
    : `<p>${t('Lab chưa có hóa chất riêng. Danh mục chung vẫn dùng được.')}</p>`;
  const html = `<section id="lab-chemicals"><h2>${t('Hóa chất của lab')}</h2>${reason}${hint}${list}${form}</section>`;

  const bind = (root: HTMLElement, reload: () => Promise<void>, fail: (text: string) => void) => {
    const run = async (work: () => Promise<unknown>) => {
      try {
        if ((await work()) === false) return;
        await reload();
      } catch (error) {
        fail(error instanceof ApiError ? t(error.message) : String(error));
      }
    };
    root.querySelector<HTMLFormElement>('#chem-add')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const d = new FormData(event.currentTarget as HTMLFormElement);
      const v = Object.fromEntries(
        ['formula', 'name_en', 'cas', 'synonyms'].map((k) => [k, String(d.get(k) ?? '').trim()]),
      );
      void run(() => request(`/orgs/${slug}/chemicals`, json('POST', patchBody(v))));
    });
    root.querySelectorAll<HTMLButtonElement>('[data-chem-edit]').forEach(
      (btn) =>
        (btn.onclick = () =>
          void run(async () => {
            const c = chemicals.find((x) => x.id === btn.dataset.chemEdit);
            if (!c) return false;
            const answer = await ask({
              title: t('Sửa hóa chất'),
              submit: t('Lưu'),
              cancel: t('Hủy'),
              fields: [
                { name: 'formula', label: t('Công thức'), value: c.formula, maxLength: 80 },
                { name: 'name_en', label: t('Tên tiếng Anh'), value: c.name_en, maxLength: 200 },
                { name: 'cas', label: 'CAS', value: c.cas ?? '', required: false, maxLength: 12 },
                {
                  name: 'synonyms',
                  label: t('Tên khác, cách nhau bằng dấu chấm phẩy'),
                  value: c.synonyms.join('; '),
                  required: false,
                },
              ],
            });
            if (!answer) return false;
            await request(`/orgs/${slug}/chemicals/${c.id}`, json('PATCH', patchBody(answer)));
          })),
    );
    root
      .querySelectorAll<HTMLButtonElement>('[data-chem-hide]')
      .forEach(
        (btn) =>
          (btn.onclick = () =>
            void run(() =>
              request(
                `/orgs/${slug}/chemicals/${btn.dataset.chemHide}`,
                json('PATCH', { hidden: btn.dataset.hidden !== '1' }),
              ),
            )),
      );
  };
  return { html, bind };
}
