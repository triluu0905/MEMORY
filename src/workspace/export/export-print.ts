/* PDF export goes through the browser's print dialog: the file keeps real text, and table headers repeat. */
import PRINT_CSS from '../../styles/report-print.css?raw';

/** Print a copy of the report. `name` becomes the suggested file name of "Save as PDF". */
export async function printReport(paper: HTMLElement, name: string): Promise<void> {
  document.getElementById('rpPrint')?.remove();
  const root = document.createElement('div');
  root.id = 'rpPrint';
  const copy = paper.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  // The preview is hidden while printing, and an arrowhead found in a hidden element is not drawn.
  copy.querySelectorAll('.rp-fl').forEach((el) => {
    el.innerHTML = el.innerHTML.replace(/(id="|#)flow-arrow/g, '$1print-arrow');
  });
  const style = document.createElement('style');
  style.textContent = PRINT_CSS;
  root.append(style, copy);
  document.body.appendChild(root);
  // An image still loading would print as an empty box.
  await Promise.all(
    Array.from(copy.querySelectorAll('img'), (img) => img.decode().catch(() => {})),
  );
  const title = document.title;
  addEventListener(
    'afterprint',
    () => {
      document.title = title;
      root.remove();
    },
    { once: true },
  );
  document.title = name;
  window.print();
}
