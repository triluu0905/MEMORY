import { ICON_SPRITE } from './icons';
import { applyBackground } from './background';
import { applyCardStyle } from './card-style';
import { applyTextSize } from './text-size';
import { bindThemeToggle } from './theme';
import { SIDEBAR } from './sidebar-html';
import { topbarHtml } from './topbar';

/** Sidebar and topbar of the workspace screen. Ids and classes are bound by workspace/entry.ts, so keep them as they are. */
const APP_SHELL = `<div class="app">
${SIDEBAR} <div class="sidescrim" id="sidescrim"></div>

 <div class="main">
  ${topbarHtml('<span class="saved" id="saved" role="status"><i></i><span class="savedText">Đã lưu thay đổi</span></span>')}
  <main id="view"></main>
 </div>
</div>`;

export function mountAppShell(slot: HTMLElement): void {
  applyTextSize();
  slot.outerHTML = ICON_SPRITE + APP_SHELL;
  bindThemeToggle();
  applyBackground();
  applyCardStyle();
}
