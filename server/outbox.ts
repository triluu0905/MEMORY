// Email outbox and background jobs (TECH.md, "Thư và tác vụ nền"). Mail is written in the same transaction
// as the change that causes it, then sent by the sweeper, so a crash never loses or double-sends a mail.
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { closeBatches } from './project-changes.js';
import type { Mailer } from './mailer.js';

type Queryable = Pick<pg.Pool, 'query'>;
export type Recipient = { email: string; language?: string | null };
type Mail = { subject: string; body: string };

const templates: Record<string, Record<'vi' | 'en', (p: Record<string, string>) => Mail>> = {
  slug_requested: {
    vi: p => ({ subject: `Yêu cầu đổi slug: ${p.org}`, body: `${p.by} muốn đổi slug của "${p.org}" từ /${p.oldSlug} sang /${p.newSlug}.\nDuyệt hoặc từ chối tại: ${p.link}` }),
    en: p => ({ subject: `Slug change request: ${p.org}`, body: `${p.by} wants to change the slug of "${p.org}" from /${p.oldSlug} to /${p.newSlug}.\nReview it at: ${p.link}` })
  },
  slug_approved_admin: {
    vi: p => ({ subject: `Yêu cầu đổi slug đã được duyệt: ${p.org}`, body: `Địa chỉ mới /${p.newSlug} sẽ áp dụng lúc ${p.applyAt}. Địa chỉ cũ /${p.oldSlug} vẫn chuyển hướng ${p.redirectDays} ngày.` }),
    en: p => ({ subject: `Slug change approved: ${p.org}`, body: `The new address /${p.newSlug} takes effect at ${p.applyAt}. The old address /${p.oldSlug} keeps redirecting for ${p.redirectDays} days.` })
  },
  slug_rejected_admin: {
    vi: p => ({ subject: `Yêu cầu đổi slug bị từ chối: ${p.org}`, body: `Yêu cầu đổi sang /${p.newSlug} bị từ chối.\nLý do: ${p.reason}` }),
    en: p => ({ subject: `Slug change rejected: ${p.org}`, body: `The request to change to /${p.newSlug} was rejected.\nReason: ${p.reason}` })
  },
  slug_approved_member: {
    vi: p => ({ subject: `Địa chỉ của ${p.org} sẽ đổi`, body: `Địa chỉ mới của "${p.org}" là ${p.link}, áp dụng lúc ${p.applyAt}. Bạn không cần làm gì thêm. Địa chỉ cũ vẫn chuyển hướng ${p.redirectDays} ngày.` }),
    en: p => ({ subject: `The address of ${p.org} is changing`, body: `The new address of "${p.org}" is ${p.link}, effective ${p.applyAt}. You do not need to do anything. The old address keeps redirecting for ${p.redirectDays} days.` })
  },
  workspace_invitation: {
    vi: p => ({ subject: `${p.by} mời bạn vào workspace của ${p.owner}`, body: `${p.by} mời bạn vào workspace của "${p.owner}" trên MEMORY với quyền ${p.role}.${p.message ? `\n\nLời nhắn: ${p.message}` : ''}\n\nMở liên kết (hết hạn sau 7 ngày): ${p.link}` }),
    en: p => ({ subject: `${p.by} invited you to the workspace of ${p.owner}`, body: `${p.by} invited you to the workspace of "${p.owner}" on MEMORY as ${p.role}.${p.message ? `\n\nMessage: ${p.message}` : ''}\n\nOpen this link (expires in 7 days): ${p.link}` })
  },
  org_invitation: {
    vi: p => ({ subject: `Lời mời tham gia ${p.org}`, body: `${p.by} mời bạn tham gia "${p.org}" trên MEMORY. Mở liên kết (hết hạn sau 7 ngày): ${p.link}` }),
    en: p => ({ subject: `Invitation to join ${p.org}`, body: `${p.by} invited you to join "${p.org}" on MEMORY. Open this link (expires in 7 days): ${p.link}` })
  }
};

export async function enqueueMail(db: Queryable, dedupeKey: string, to: Recipient, template: keyof typeof templates, params: Record<string, string>): Promise<void> {
  const mail = templates[template][to.language === 'en' ? 'en' : 'vi'](params);
  await db.query(
    'INSERT INTO email_outbox(id,dedupe_key,recipient,subject,body) VALUES($1,$2,$3,$4,$5) ON CONFLICT (dedupe_key) DO NOTHING',
    [randomUUID(), dedupeKey, to.email, mail.subject, mail.body]
  );
}

const maxAttempts = 5;

export async function sendDueMail(pool: pg.Pool, mailer: Mailer): Promise<void> {
  for (;;) {
    const client = await pool.connect();
    let more = false;
    try {
      await client.query('BEGIN');
      const { rows } = await client.query("SELECT id,recipient,subject,body,attempts FROM email_outbox WHERE status='pending' AND next_attempt_at<=now() ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED");
      const mail = rows[0];
      if (mail) {
        more = true;
        try {
          await mailer.send({ to: mail.recipient, subject: mail.subject, text: mail.body });
          await client.query("UPDATE email_outbox SET status='sent',sent_at=now(),attempts=attempts+1,last_error=NULL WHERE id=$1", [mail.id]);
        } catch (error) {
          const attempts = mail.attempts + 1;
          await client.query("UPDATE email_outbox SET status=$2,attempts=$3,last_error=$4,next_attempt_at=now()+($5 * interval '1 second') WHERE id=$1",
            [mail.id, attempts >= maxAttempts ? 'failed' : 'pending', attempts, String(error).slice(0, 500), Math.min(3600, 30 * 2 ** attempts)]);
        }
      }
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
    finally { client.release(); }
    if (!more) return;
  }
}

// Apply approved slug changes that are due. The old slug turns into a redirect and the reserved new slug goes live.
export async function applyDueSlugChanges(pool: pg.Pool): Promise<void> {
  const redirectDays = Number(process.env.SLUG_REDIRECT_DAYS || 30);
  for (;;) {
    const client = await pool.connect();
    let more = false;
    try {
      await client.query('BEGIN');
      const { rows } = await client.query("SELECT id,organization_id,old_slug,new_slug FROM slug_change_requests WHERE status='approved' AND apply_at<=now() ORDER BY apply_at LIMIT 1 FOR UPDATE SKIP LOCKED");
      const change = rows[0];
      if (change) {
        more = true;
        await client.query("UPDATE organization_slugs SET kind='redirect',expires_at=now()+($2 * interval '1 day') WHERE slug=$1 AND kind='current'", [change.old_slug, redirectDays]);
        const promoted = await client.query("UPDATE organization_slugs SET kind='current',expires_at=NULL WHERE slug=$1 AND organization_id=$2 AND kind='reserved' RETURNING slug", [change.new_slug, change.organization_id]);
        if (!promoted.rowCount) throw new Error(`Reserved slug ${change.new_slug} is missing for request ${change.id}`);
        await client.query("UPDATE slug_change_requests SET status='applied',applied_at=now() WHERE id=$1", [change.id]);
        await client.query("INSERT INTO organization_activities(id,organization_id,type,detail) VALUES($1,$2,'slug_changed',$3::jsonb)", [randomUUID(), change.organization_id, JSON.stringify({ from: change.old_slug, to: change.new_slug })]);
      }
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
    finally { client.release(); }
    if (!more) return;
  }
}

export async function runJobsOnce(pool: pg.Pool, mailer: Mailer): Promise<void> {
  const steps: Array<[string, () => Promise<unknown>]> = [
    ['slug changes', () => applyDueSlugChanges(pool)],
    ['expired redirects', () => pool.query("DELETE FROM organization_slugs WHERE expires_at IS NOT NULL AND expires_at<=now() AND kind='redirect'")],
    ['project change batches', () => closeBatches(pool)],
    ['mail', () => sendDueMail(pool, mailer)]
  ];
  // One failing step must not stop the others.
  for (const [name, step] of steps) await step().catch(error => console.error(`Background job "${name}" failed:`, error));
}

export function startJobs(pool: pg.Pool, mailer: Mailer, intervalMs = Number(process.env.JOBS_INTERVAL_MS || 60_000)): NodeJS.Timeout {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    runJobsOnce(pool, mailer).catch(error => console.error('Background jobs failed:', error)).finally(() => { running = false; });
  }, intervalMs);
  timer.unref();
  return timer;
}
