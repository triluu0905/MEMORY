// "Danh mục của lab" section of the lab page (specs/lab-catalog). Admins manage the step fields and the analysis
// types the lab shares; members see the lists read only. A suspended lab is read only for everyone. The server enforces all of it.
import { btnClass } from '../ui/button';
import { iptClass } from '../ui/field';
import { iconSvg } from '../ui/icon';
import { ApiError, json, request } from '../lib/api';
import { translateText } from '../lib/i18n';
import { esc } from '../lib/text';
import {
  BUILT_IN_TYPES,
  OTHER_TYPE,
  TYPE_NAME_MAX,
  type CatalogField,
  type ReportHeader,
  type TypeCatalog,
} from '../lib/lab-catalog';
import { FIELD_NAME_MAX, FIELD_UNIT_MAX } from '../lib/step-fields';
import { ask, confirmAction } from '../ui/dialog';

const t = (value: string) => translateText(value);
function failText(error: unknown, taken = 'Trường này đã có'): string {
  if (!(error instanceof ApiError)) return String(error);
  if (error.status === 0) return t('Chưa lưu được. Kiểm tra mạng rồi thử lại.');
  return error.code === 'duplicate' ? t(taken) : t(error.message);
}

function row(field: CatalogField, canEdit: boolean): string {
  const actions = canEdit
    ? `<span class="row-actions"><button ${btnClass()} type="button" data-field-edit="${esc(field.id)}">${iconSvg('edit', { hidden: true })}${t('Sửa')}</button><button ${btnClass()} type="button" data-field-remove="${esc(field.id)}">${iconSvg('trash', { hidden: true })}${t('Xóa')}</button></span>`
    : '';
  const unit = field.unit ? ` <span class="tag" translate="no">${esc(field.unit)}</span>` : '';
  return `<li><span><b translate="no">${esc(field.name)}</b>${unit}</span>${actions}</li>`;
}

/** Built-in types with their hide or show button, then the lab's own with delete. */
function typeRows(catalog: TypeCatalog, canEdit: boolean): string {
  const builtIn = BUILT_IN_TYPES.map((name) => {
    const hidden = catalog.hiddenBuiltIns.includes(name);
    const action =
      canEdit && name !== OTHER_TYPE
        ? `<span class="row-actions"><button ${btnClass()} type="button" data-type-hide="${esc(name)}">${hidden ? iconSvg('eye', { hidden: true }) + t('Hiện') : iconSvg('eye-off', { hidden: true }) + t('Ẩn')}</button></span>`
        : '';
    const tags = `<span class="tag">${t('có sẵn')}</span>${hidden ? ` <span class="tag">${t('đang ẩn')}</span>` : ''}`;
    return `<li><span><b>${t(name)}</b> ${tags}</span>${action}</li>`;
  });
  const own = catalog.types.map((type) => {
    const action = canEdit
      ? `<span class="row-actions"><button ${btnClass()} type="button" data-type-remove="${esc(type.id)}">${iconSvg('trash', { hidden: true })}${t('Xóa')}</button></span>`
      : '';
    return `<li><span><b translate="no">${esc(type.name)}</b></span>${action}</li>`;
  });
  return `<ul>${[...builtIn, ...own].join('')}</ul>`;
}

const HEADER: [keyof ReportHeader, string, number][] = [
  ['name', 'Tên lab', 120],
  ['parent', 'Đơn vị chủ quản', 120],
  ['address', 'Địa chỉ', 200],
];

/** The three texts of the report header: a form for the admin, plain lines for everyone else. */
function headerPart(header: ReportHeader, admin: boolean, canEdit: boolean): string {
  const hint = admin
    ? t(
        'Điền tên lab thì báo cáo xuất từ lab này ghi ba dòng dưới. Để trống thì dùng mã phòng lab của người xuất.',
      )
    : t('Chỉ admin lab sửa được. Báo cáo xuất từ lab này ghi các dòng dưới.');
  const body = canEdit
    ? `<form id="head-form">${HEADER.map(([key, label, max]) => `<label>${t(label)}<input ${iptClass()} name="${key}" value="${esc(header[key])}" maxlength="${max}" translate="no"></label>`).join('')}<button ${btnClass(['pri'])}>${iconSvg('save', { hidden: true })}${t('Lưu')}</button></form><p id="head-done" role="status"></p><p class="err" id="head-msg" role="alert"></p>`
    : header.name
      ? `<ul>${HEADER.map(([key, label]) => `<li><span>${t(label)}</span> <b translate="no">${esc(header[key])}</b></li>`).join('')}</ul>`
      : `<p class="lab-empty">${t('Chưa điền.')}</p>`;
  return `<h3>${t('Đầu báo cáo')}</h3><p>${hint}</p>${body}`;
}

/** Loads the lab's catalog and returns the section HTML plus a function that wires its buttons. `reload` redraws the page. */
export async function labCatalogSection(
  slug: string,
  admin: boolean,
  suspended: boolean,
): Promise<{ html: string; bind: (root: HTMLElement, reload: () => Promise<void>) => void }> {
  const path = `/orgs/${slug}/catalog`;
  /* A failed load must not take the rest of the lab page with it. */
  const catalog = await request<{ fields: CatalogField[]; header: ReportHeader } & TypeCatalog>(
    path,
  ).catch((error) => {
    if (!(error instanceof ApiError)) throw error;
    return null;
  });
  const fields = catalog?.fields;
  const canEdit = admin && !suspended;
  const reason = suspended
    ? `<p class="err">${t('Lab đang bị tạm khóa nên không sửa danh mục được.')}</p>`
    : '';
  const hint = `<p>${admin ? t('Người trong lab chọn các trường này khi thêm trường cho bước. Sửa hoặc xóa ở đây không đổi dự án đang có.') : t('Chỉ admin lab thêm, sửa hoặc xóa được. Bạn chọn các trường này khi thêm trường cho bước.')}</p>`;
  const list = !fields
    ? `<p class="err" role="alert">${t('Chưa tải được danh mục.')}</p><button ${btnClass()} type="button" data-catalog-retry>${iconSvg('reset', { hidden: true })}${t('Thử lại')}</button>`
    : fields.length
      ? `<ul>${fields.map((f) => row(f, canEdit)).join('')}</ul>`
      : `<p class="lab-empty">${canEdit ? t('Chưa có trường nào. Thêm trường cả lab hay đo.') : t('Chưa có trường nào.')}</p>`;
  const form =
    canEdit && fields
      ? `<form id="field-add"><label>${t('Tên trường')}<input name="name" maxlength="${FIELD_NAME_MAX}" required></label><label>${t('Đơn vị')}<input name="unit" maxlength="${FIELD_UNIT_MAX}"></label><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Thêm')}</button></form>`
      : '';
  const typeHint = `<p>${admin ? t('Người trong lab chọn các loại này khi ghi kết quả phân tích. Ẩn hoặc xóa ở đây không đổi kết quả đã ghi.') : t('Chỉ admin lab thêm, ẩn hoặc xóa được. Bạn chọn các loại này khi ghi kết quả phân tích.')}</p>`;
  const typeForm =
    canEdit && catalog
      ? `<form id="type-add"><label>${t('Tên loại phân tích')}<input name="name" maxlength="${TYPE_NAME_MAX}" required></label><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Thêm')}</button></form>`
      : '';
  /* A failed load is already said, with its retry button, above. */
  const types = catalog
    ? `<h3>${t('Loại phân tích')}</h3>${typeHint}${typeRows(catalog, canEdit)}${typeForm}<p class="err" id="type-msg" role="alert"></p>`
    : '';
  const head = catalog ? headerPart(catalog.header, admin, canEdit) : '';
  const html = `<section id="lab-catalog"><h2>${t('Danh mục của lab')}</h2>${reason}<h3>${t('Trường của bước')}</h3>${hint}${list}${form}<p class="err" id="catalog-msg" role="alert"></p>${types}${head}</section>`;

  const bind = (root: HTMLElement, reload: () => Promise<void>) => {
    const say = (text: string, at = '#catalog-msg') => {
      const out = root.querySelector<HTMLElement>(at);
      if (out) out.textContent = text;
    };
    root
      .querySelector<HTMLButtonElement>('[data-catalog-retry]')
      ?.addEventListener('click', () => void reload());
    /* The page is drawn again only after a save that worked, so what was typed stays when it fails. */
    root.querySelector<HTMLFormElement>('#field-add')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const d = new FormData(event.currentTarget as HTMLFormElement);
      say('');
      try {
        await request(
          path,
          json('POST', {
            kind: 'field',
            name: String(d.get('name') ?? ''),
            unit: String(d.get('unit') ?? ''),
          }),
        );
        await reload();
        root.querySelector<HTMLInputElement>('#field-add input')?.focus({ preventScroll: true });
      } catch (error) {
        say(failText(error));
      }
    });
    /* Saved in place: the page is not drawn again, so nothing else on it moves. */
    root.querySelector<HTMLFormElement>('#head-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement;
      const d = new FormData(form);
      const done = root.querySelector<HTMLElement>('#head-done')!;
      done.textContent = '';
      say('', '#head-msg');
      try {
        const saved = await request<{ header: ReportHeader }>(
          `/orgs/${slug}/report-header`,
          json('PUT', Object.fromEntries(HEADER.map(([key]) => [key, String(d.get(key) ?? '')]))),
        );
        HEADER.forEach(([key]) => {
          form.querySelector<HTMLInputElement>(`[name="${key}"]`)!.value = saved.header[key];
        });
        done.textContent = t('Đã lưu');
      } catch (error) {
        say(failText(error), '#head-msg');
      }
    });
    /* Types say their messages under their own list, next to what was clicked. */
    const sayType = (text: string) => say(text, '#type-msg');
    const taken = 'Loại này đã có';
    root.querySelector<HTMLFormElement>('#type-add')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const d = new FormData(event.currentTarget as HTMLFormElement);
      sayType('');
      try {
        await request(
          path,
          json('POST', { kind: 'analysis_type', name: String(d.get('name') ?? '') }),
        );
        await reload();
        root.querySelector<HTMLInputElement>('#type-add input')?.focus({ preventScroll: true });
      } catch (error) {
        sayType(failText(error, taken));
      }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-type-hide]').forEach(
      (btn) =>
        (btn.onclick = async () => {
          const name = btn.dataset.typeHide!;
          sayType('');
          try {
            await request(
              `${path}/built-in`,
              json('PUT', { name, hidden: !catalog!.hiddenBuiltIns.includes(name) }),
            );
            await reload();
          } catch (error) {
            sayType(failText(error, taken));
          }
        }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-type-remove]').forEach(
      (btn) =>
        (btn.onclick = async () => {
          const yes = await confirmAction({
            title: t('Xóa loại khỏi danh mục'),
            message: t('Kết quả đang mang loại này vẫn giữ nguyên.'),
            submit: t('Xóa'),
            cancel: t('Hủy'),
            danger: true,
          });
          if (!yes) return;
          sayType('');
          try {
            await request(`${path}/${btn.dataset.typeRemove}`, {
              method: 'DELETE',
              headers: { 'content-type': 'application/json' },
              body: '{}',
            });
            await reload();
          } catch (error) {
            sayType(failText(error, taken));
          }
        }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-field-edit]').forEach(
      (btn) =>
        (btn.onclick = async () => {
          const field = fields?.find((x) => x.id === btn.dataset.fieldEdit);
          if (!field) return;
          let typed = { name: field.name, unit: field.unit };
          let message: string | undefined;
          /* A refused save opens the dialog again with the same text. */
          for (;;) {
            const answer = await ask({
              title: t('Sửa trường'),
              message,
              submit: t('Lưu'),
              cancel: t('Hủy'),
              fields: [
                {
                  name: 'name',
                  label: t('Tên trường'),
                  value: typed.name,
                  maxLength: FIELD_NAME_MAX,
                },
                {
                  name: 'unit',
                  label: t('Đơn vị'),
                  value: typed.unit,
                  required: false,
                  maxLength: FIELD_UNIT_MAX,
                },
              ],
            });
            if (!answer) return;
            typed = { name: answer.name, unit: answer.unit };
            try {
              await request(`${path}/${field.id}`, json('PATCH', typed));
              return await reload();
            } catch (error) {
              message = failText(error);
            }
          }
        }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-field-remove]').forEach(
      (btn) =>
        (btn.onclick = async () => {
          const field = fields?.find((x) => x.id === btn.dataset.fieldRemove);
          if (!field) return;
          const yes = await confirmAction({
            title: t('Xóa trường khỏi danh mục'),
            message: t('Dự án đang có trường này vẫn giữ nguyên.'),
            submit: t('Xóa'),
            cancel: t('Hủy'),
            danger: true,
          });
          if (!yes) return;
          say('');
          try {
            await request(`${path}/${field.id}`, {
              method: 'DELETE',
              headers: { 'content-type': 'application/json' },
              body: '{}',
            });
            await reload();
          } catch (error) {
            say(failText(error));
          }
        }),
    );
  };
  return { html, bind };
}
