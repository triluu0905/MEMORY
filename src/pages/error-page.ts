import '../lib/auth-language';
import { failureCopy, safeReturn } from '../lib/failure';

const params = new URLSearchParams(location.search);
const fromServer = document.querySelector<HTMLMetaElement>('meta[name=status]')?.content;
const status = Number(params.get('code') ?? fromServer ?? 500);
const copy = failureCopy(Number.isFinite(status) ? status : 500);
const set = (id: string, text: string) => {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
};
set('title', copy.title);
set('text', copy.text);
set('code', `Mã: ${Number.isFinite(status) ? status : 500}`);
const retry = document.getElementById('retry') as HTMLAnchorElement | null;
if (retry) retry.href = safeReturn(params.get('from'));
