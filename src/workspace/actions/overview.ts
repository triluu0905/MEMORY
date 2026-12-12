import { register } from './index';
import { openContextMenu } from '../../context-menu';
import { ovToggle, ovReset, ovApply, ovMenuItems } from '../overview';
import { render } from '../render';

register('ovMenu', ({ b }) => {
  const r = b.getBoundingClientRect();
  openContextMenu(ovMenuItems(), r.left, r.bottom + 4, { label: 'Khối hiện ở Tổng quan', opener: b });
});
register('ovToggle', ({ b }) => { ovToggle(b.dataset.block || ''); render(); });
register('ovApply', () => { ovApply(); render(); });
register('ovReset', () => { ovReset(); render(); });
