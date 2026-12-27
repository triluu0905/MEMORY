import { register } from '.';
import { stepFieldsCopy, stepFieldsDlg } from '../../dialogs/step-fields';

register('pstepFields', ({ b, p }) => {
  if (p) stepFieldsDlg(p.id, b.dataset.proc!, b.dataset.ps!);
});
/** A row of the "Chép từ bước khác" menu. The menu lives outside the dialog, so it needs a page action. */
register('pstepFieldsCopy', ({ b }) => stepFieldsCopy(b.dataset.ps!));
