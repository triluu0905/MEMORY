import { btnClass } from '../ui/button';
import { translateText } from '../lib/i18n';
import {
  AI_GUIDE,
  CODE_MAX,
  hardToRead,
  parseBackground,
  type CodeError,
  type Pattern,
} from './page-background';
import {
  backgroundChoice,
  paintBackground,
  savedCode,
  setBackgroundChoice,
  type Background,
} from './background';

/** The "Tự đặt" part of the page background setting (specs/settings, "Mã nền"). */
const STARTERS: [Pattern | 'tile', string][] = [
  ['grid', 'Kẻ ô'],
  ['dots', 'Chấm'],
  ['lines', 'Dòng kẻ ngang'],
  ['columns', 'Kẻ dọc'],
  ['diagonal', 'Kẻ chéo'],
  ['cross', 'Dấu cộng'],
  ['graph', 'Giấy kỹ thuật'],
  ['checker', 'Bàn cờ'],
  ['triangle', 'Tam giác'],
  ['hexagon', 'Tổ ong'],
  ['wave', 'Lượn sóng'],
  ['zigzag', 'Răng cưa'],
  ['tile', 'Tự vẽ'],
];

const starter = (name: string): string =>
  name === 'tile'
    ? `[page color: #f8fafc
  [tile: 32 32
    [circle: 16 16 4, color #94a3b8]
    [line: 0 0 32 32, color #cbd5e1, weight 1]
  ]
]`
    : `[page color: #f8fafc, pattern: ${name}, line: #94a3b8, gap: 20]`;

const ERRORS: Record<CodeError, string> = {
  empty: 'Chưa có mã.',
  'too-long': 'Mã dài quá 4000 ký tự.',
  syntax: 'Sai cấu trúc, hãy kiểm tra dấu ngoặc và dấu phẩy.',
  name: 'Tên không được hỗ trợ',
  value: 'Giá trị không đúng',
  range: 'Giá trị ngoài khoảng cho phép',
  shapes: 'Một ô vẽ được tối đa 50 hình.',
  mix: 'Đã vẽ ô riêng thì không ghi pattern, gap, weight hay line.',
};

export const backgroundPanel = `<div class="set-code" id="bgPanel" hidden>
 <form id="bgForm" novalidate>
  <div class="set-f"><label for="bgStarter">Bắt đầu từ mẫu</label><select id="bgStarter" data-menu="1" aria-label="Bắt đầu từ mẫu"><option value="">Chọn mẫu</option>${STARTERS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></div>
  <div class="set-f"><label for="bgCode">Mã nền</label><textarea id="bgCode" rows="7" maxlength="${CODE_MAX}" spellcheck="false" autocapitalize="none" translate="no" aria-describedby="bgError"></textarea></div>
  <p class="err" id="bgError" role="alert"></p>
  <div class="set-preview" id="bgPreview" aria-hidden="true"></div>
  <p class="hint" id="bgNote" role="status"></p>
  <button ${btnClass(['pri'])} type="submit">Dùng mã này</button>
 </form>
 <div class="set-code-actions"><button ${btnClass()} type="button" id="bgCopy">Sao chép mã</button><button ${btnClass()} type="button" id="bgAi">Sao chép cho AI</button><button ${btnClass()} type="button" id="bgReset">Về mặc định</button></div>
 <p class="hint">Mã nền chỉ áp dụng cho giao diện sáng.</p>
</div>`;

export function wireBackgroundPanel(main: HTMLElement): void {
  const get = <T extends HTMLElement>(id: string) => main.querySelector<T>(`#${id}`)!;
  const panel = get<HTMLDivElement>('bgPanel');
  const code = get<HTMLTextAreaElement>('bgCode');
  const preview = get<HTMLDivElement>('bgPreview');
  const error = get<HTMLParagraphElement>('bgError');
  const note = get<HTMLParagraphElement>('bgNote');
  const choices = main.querySelectorAll<HTMLInputElement>('input[name=background]');

  const say = (target: HTMLElement, text: string) => (target.textContent = translateText(text));

  /** Draws the code in the preview. A bad code leaves the last good drawing and says which line. */
  const read = (): boolean => {
    const parsed = parseBackground(code.value);
    error.replaceChildren();
    note.textContent = '';
    if (!parsed.ok) {
      const part = (tag: string, text: string) => {
        const element = document.createElement(tag);
        element.textContent = text;
        return element;
      };
      error.append(
        part('span', translateText('Dòng')),
        ` ${parsed.line}: `,
        part('span', translateText(ERRORS[parsed.error])),
      );
      if (parsed.name) error.append(': ', part('code', parsed.name));
      return false;
    }
    paintBackground(preview, parsed.background);
    if (parsed.background.color && hardToRead(parsed.background.color))
      say(note, 'Màu nền này làm chữ khó đọc.');
    return true;
  };

  const show = (choice: string) => {
    panel.hidden = choice !== 'custom';
    if (panel.hidden) return;
    code.value ||= savedCode() || starter('grid');
    read();
  };

  const mark = (choice: Background) => {
    choices.forEach((input) => (input.checked = input.value === choice));
    show(choice);
  };

  const keep = (choice: Background, value?: string) => {
    if (!setBackgroundChoice(choice, value)) say(note, 'Không lưu được nền trên trình duyệt này.');
    else say(note, 'Đã đổi nền trang.');
  };

  choices.forEach((input) => {
    input.onchange = () => {
      show(input.value);
      // The own code applies only from its button, so picking it changes nothing yet.
      if (input.value !== 'custom') setBackgroundChoice(input.value as Background);
    };
  });
  code.oninput = () => void read();
  const starters = get<HTMLSelectElement>('bgStarter');
  starters.onchange = () => {
    if (!starters.value) return;
    code.value = starter(starters.value);
    read();
  };
  get<HTMLFormElement>('bgForm').onsubmit = (event) => {
    event.preventDefault();
    if (read()) keep('custom', code.value);
  };
  get('bgReset').onclick = () => {
    setBackgroundChoice('grid');
    mark('grid');
  };
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => say(note, 'Đã sao chép.'),
      () => say(note, 'Không sao chép được. Hãy chọn và sao chép bằng tay.'),
    );
  get('bgCopy').onclick = () => void copy(code.value);
  get('bgAi').onclick = () => void copy(`${AI_GUIDE}\n\n${code.value}`);

  mark(backgroundChoice());
}
