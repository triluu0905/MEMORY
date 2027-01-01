import { register } from '.';
import { stepFieldsCopy, stepFieldsDlg } from '../../dialogs/step-fields';

register('pstepFields', ({ b, p }) => {
  if (p) stepFieldsDlg(p.id, b.dataset.proc!);
});
/** A row of the "Chép từ quy trình khác" menu. The menu lives outside the dialog, so it needs a page action. */
register('pstepFieldsCopy', ({ b }) => stepFieldsCopy(b.dataset.proc!));
