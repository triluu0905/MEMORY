/** The lab's report header (specs/lab-catalog). Read from the lab each time the export screen is drawn, kept in
 * memory only. A personal workspace, an unnamed lab and a failed load give the exporter's "Mã phòng lab". */
import { request } from '../../lib/api';
import { reportHeader, type ReportHeader } from '../../lib/lab-catalog';
import { S, STORE } from '../core/state';

let lab: ReportHeader | null = null;
let from: string | null = null;
let failed = false;
let pending: Promise<void> = Promise.resolve();

const current = (): string | null => STORE.workspaceId || null;

export function loadHeader(): Promise<void> {
  const workspace = current();
  if (workspace !== from) {
    lab = null;
    failed = false;
  }
  from = workspace;
  pending = !workspace
    ? Promise.resolve()
    : request<{ header: ReportHeader }>(
        '/lab-catalog?workspace=' + encodeURIComponent(workspace),
      ).then(
        (next) => {
          if (from !== workspace) return;
          lab = next.header;
          failed = false;
        },
        () => {
          if (from !== workspace) return;
          lab = null;
          failed = true;
        },
      );
  return pending;
}

/** Resolves when the load in progress ends, so a file is not written before the lab's name arrives. */
export const headerReady = () => pending;

/** What to print now. Another workspace's header is never used. */
export const head = () => reportHeader(from === current() ? lab : null, S.user.lab);

export const headerNote = () =>
  failed && from === current()
    ? 'Chưa tải được đầu báo cáo của lab, đang dùng mã phòng lab trong hồ sơ.'
    : '';
