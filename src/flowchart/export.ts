import type { Scene } from './layout.js';
import { renderScene } from './render.js';

// Export never talks to the server (spec item 31).

function serialize(svg: SVGSVGElement): string {
  return new XMLSerializer().serializeToString(svg);
}

export function exportFileName(code: string, ext: string, now = new Date()): string {
  const safe =
    String(code || 'flowchart')
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'flowchart';
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `${safe}-${day}.${ext}`;
}

/** PNG of the whole diagram at 2x, white background, system fonts. */
export async function exportPng(scene: Scene, code: string): Promise<void> {
  const b = scene.bounds;
  if (!scene.nodes.length) throw new Error('empty');
  const scale = Math.min(2, 8000 / Math.max(b.w, b.h));
  const svg = renderScene(scene, { background: true });
  svg.setAttribute('width', String(Math.round(b.w * scale)));
  svg.setAttribute('height', String(Math.round(b.h * scale)));
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serialize(svg));
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('image'));
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(b.w * scale);
  canvas.height = Math.round(b.h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('blob');
  const link = document.createElement('a');
  const href = URL.createObjectURL(blob);
  link.href = href;
  link.download = exportFileName(code, 'png');
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

/** PDF through the browser print dialog: one page, real text. The user picks "Save as PDF". */
export function exportPdf(scene: Scene, code: string): void {
  if (!scene.nodes.length) throw new Error('empty');
  const b = scene.bounds;
  const holder = document.createElement('div');
  holder.id = 'flowPrint';
  const svg = renderScene(scene, { background: true });
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  holder.appendChild(svg);
  const style = document.createElement('style');
  style.textContent = `@page{size:A4 ${b.w >= b.h ? 'landscape' : 'portrait'};margin:10mm}`;
  const oldTitle = document.title;
  document.title = exportFileName(code, 'pdf').replace(/\.pdf$/, '');
  document.body.append(holder, style);
  document.body.classList.add('flow-printing');
  const done = () => {
    window.removeEventListener('afterprint', done);
    document.body.classList.remove('flow-printing');
    holder.remove();
    style.remove();
    document.title = oldTitle;
  };
  window.addEventListener('afterprint', done);
  window.print();
}
