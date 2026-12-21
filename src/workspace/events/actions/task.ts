import { register } from '.';
import { setProcAsk, procSelMem } from '../../project/process';
import { go } from '../../core/route';
import { render } from '../../core/render';
import {
  taskDlg,
  taskSave,
  purposeDlg,
  purposeSave,
  purposeCancel,
  setTaskMine,
} from '../../project/task-ui';

register('taskEdit', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) taskDlg(p, b.dataset.proc || '', b.dataset.ps || '');
});

register('taskSave', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) taskSave(p);
});

register('taskMine', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  setTaskMine(b.dataset.v === '1');
  render();
});

register('taskGo', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    procSelMem[p.id] = b.dataset.proc as string;
    setProcAsk(null);
    go('project', p.id, 'process');
  }
});

register('purposeEdit', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) purposeDlg(p);
});

register('purposeSave', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) purposeSave(p);
});

register('purposeCancel', (ctx) => {
  if (ctx.p) purposeCancel(ctx.p);
});
