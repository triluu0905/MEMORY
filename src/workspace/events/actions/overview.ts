import { register } from '.';
import { openContextMenu } from '../../../ui/context-menu';
import { ovToggle, ovReset, ovApply, ovMenuItems } from '../../project/overview';
import { render } from '../../core/render';

register('ovMenu', ({ b }) => {
  const r = b.getBoundingClientRect();
  openContextMenu(ovMenuItems(), r.left, r.bottom + 4, {
    label: 'Khối hiện ở Tổng quan',
    opener: b,
  });
});
register('ovToggle', ({ b }) => {
  ovToggle(b.dataset.block || '');
  render();
});
register('ovApply', () => {
  ovApply();
  render();
});
register('ovReset', () => {
  ovReset();
  render();
});
