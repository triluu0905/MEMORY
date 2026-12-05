import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// Group C: create business, slug rules, members and admins, slug change with delay, redirect, mail, system admin.
const EMPTY = { projects: [], charts: [] };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

test('business flow', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-flow-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const suffix = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const slugs = ['lab-one', 'lab-uno', 'other-lab', 'lab-two'].map(name => `${name}-${suffix}`.slice(0, 40));
  const [one, uno, other, two] = slugs;
  const userIds = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development', SLUG_CHANGE_DELAY_SECONDS: '1', JOBS_INTERVAL_MS: '200', SLUG_REDIRECT_DAYS: '30' },
      stdio: 'ignore'
    });
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await sleep(100); }
    }
    assert.ok(ready);

    async function call(path, method = 'GET', payload, cookie) {
      const headers = {};
      if (cookie) headers.cookie = cookie;
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }
    async function person(label) {
      const email = `${label}-${suffix}@example.test`;
      const response = await call('/api/register', 'POST', { name: label, email, password: 'strong-password-123' });
      assert.equal(response.status, 200);
      userIds.push(response.data.user.id);
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [response.data.user.id]); // D-33: sensitive actions need a verified email
      return { id: response.data.user.id, email, cookie: response.cookie };
    }
    const alice = await person('alice'), bob = await person('bob'), carol = await person('carol');
    const dave = await person('dave'), sysadmin = await person('sysadmin'), erin = await person('erin');
    await pool.query('UPDATE users SET is_system_admin=true WHERE id=$1', [sysadmin.id]);

    // Slug check and validation.
    assert.equal((await call('/api/slug-check?slug=admin', 'GET', undefined, alice.cookie)).data.reason, 'reserved');
    assert.equal((await call('/api/slug-check?slug=a', 'GET', undefined, alice.cookie)).data.reason, 'length');
    assert.equal((await call(`/api/slug-check?slug=${one}`, 'GET', undefined, alice.cookie)).data.available, true);
    assert.equal((await call('/api/orgs', 'POST', { name: 'X', slug: 'Admin' }, alice.cookie)).status, 400);
    assert.equal((await call('/api/orgs', 'POST', { name: '', slug: one }, alice.cookie)).status, 400);
    assert.equal((await call('/api/orgs', 'POST', { name: 'X', slug: one })).status, 401);

    // Create a business. A second one with the same slug, or a second one for the same admin, is refused.
    const created = await call('/api/orgs', 'POST', { name: 'Lab One', slug: one.toUpperCase() }, alice.cookie);
    assert.equal(created.status, 201);
    assert.equal(created.data.slug, one);
    assert.equal((await call('/api/orgs', 'POST', { name: 'Clash', slug: one }, dave.cookie)).data.code, 'slug_taken');
    assert.equal((await call('/api/orgs', 'POST', { name: 'Second', slug: two }, alice.cookie)).data.code, 'admin_elsewhere');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM organization_slugs WHERE slug=$1', [two])).rows[0].n, 0);
    assert.equal((await call(`/api/slug-check?slug=${one}`, 'GET', undefined, bob.cookie)).data.available, false);
    assert.equal((await call('/api/orgs', 'POST', { name: 'Other Lab', slug: other }, dave.cookie)).status, 201);

    // Not found and not allowed look the same.
    const missing = await call(`/api/orgs/nope-${suffix}`, 'GET', undefined, bob.cookie);
    const forbidden = await call(`/api/orgs/${one}`, 'GET', undefined, bob.cookie);
    assert.equal(missing.status, 404);
    assert.deepEqual(forbidden, missing);
    const orgView = await call(`/api/orgs/${one}`, 'GET', undefined, alice.cookie);
    assert.equal(orgView.status, 200);
    assert.equal(orgView.data.role, 'admin');
    assert.equal(orgView.data.workspaces.length, 1);

    // Invitations: right email only, token works once.
    const inviteBob = await call(`/api/orgs/${one}/invitations`, 'POST', { email: bob.email, role: 'member' }, alice.cookie);
    assert.equal(inviteBob.status, 201);
    assert.equal((await call(`/api/orgs/${one}/invitations`, 'POST', { email: 'bad', role: 'member' }, alice.cookie)).status, 400);
    assert.equal((await call(`/api/orgs/${one}/invitations`, 'POST', { email: carol.email, role: 'member' }, bob.cookie)).status, 404);
    assert.equal((await call('/api/org-invitations/accept', 'POST', { token: inviteBob.data.token }, carol.cookie)).data.code, 'wrong_email');
    assert.equal((await call('/api/org-invitations/accept', 'POST', { token: inviteBob.data.token }, bob.cookie)).status, 200);
    assert.equal((await call('/api/org-invitations/accept', 'POST', { token: inviteBob.data.token }, bob.cookie)).status, 404);
    const bobView = await call(`/api/orgs/${one}`, 'GET', undefined, bob.cookie);
    assert.equal(bobView.data.role, 'member');
    assert.equal(bobView.data.workspaces.length, 0);
    assert.equal((await call(`/api/orgs/${one}/members`, 'GET', undefined, bob.cookie)).status, 403);
    assert.equal((await call(`/api/orgs/${one}/slug-change`, 'POST', { slug: uno }, bob.cookie)).status, 403);

    // Invite carol as admin; admin of another business cannot be invited as admin.
    const inviteCarol = await call(`/api/orgs/${one}/invitations`, 'POST', { email: carol.email, role: 'admin' }, alice.cookie);
    assert.equal((await call('/api/org-invitations/accept', 'POST', { token: inviteCarol.data.token }, carol.cookie)).status, 200);
    const inviteDave = await call(`/api/orgs/${one}/invitations`, 'POST', { email: dave.email, role: 'admin' }, alice.cookie);
    assert.equal((await call('/api/org-invitations/accept', 'POST', { token: inviteDave.data.token }, dave.cookie)).data.code, 'admin_elsewhere');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM organization_members WHERE organization_id=$1 AND user_id=$2', [created.data.id, dave.id])).rows[0].n, 0);

    // Last admin protection, including two admins demoting each other at the same time.
    const racers = await Promise.all([
      call(`/api/orgs/${one}/members/${carol.id}`, 'PATCH', { role: 'member' }, alice.cookie),
      call(`/api/orgs/${one}/members/${alice.id}`, 'PATCH', { role: 'member' }, carol.cookie)
    ]);
    // One demotion wins. The other is 409 when it passed the role check before the winner committed (the lock stops it),
    // or 403 when it arrived after the commit and its caller was already demoted. Both keep exactly one admin.
    const statuses = racers.map(r => r.status).sort();
    assert.equal(statuses[0], 200);
    assert.ok([403, 409].includes(statuses[1]), `unexpected status ${statuses[1]}`);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM organization_members WHERE organization_id=$1 AND role='admin'", [created.data.id])).rows[0].n, 1);
    const survivor = racers[0].status === 200 ? alice : carol, demoted = survivor === alice ? carol : alice;
    assert.equal((await call(`/api/orgs/${one}/members/${survivor.id}`, 'DELETE', undefined, survivor.cookie)).data.code, 'last_admin');
    assert.equal((await call(`/api/orgs/${one}/members/${demoted.id}`, 'PATCH', { role: 'admin' }, survivor.cookie)).status, 200);
    // Restore alice as the only admin so later steps are simple.
    await call(`/api/orgs/${one}/members/${carol.id}`, 'PATCH', { role: 'member' }, alice.cookie);

    // Business workspaces: admin edits everything, member needs a workspace role, delete needs the exact name.
    const bench = await call(`/api/orgs/${one}/workspaces`, 'POST', { name: 'Bench' }, alice.cookie);
    assert.equal(bench.status, 201);
    const wsUrl = `/api/workspace?workspace=${bench.data.id}`;
    assert.equal((await call(wsUrl, 'GET', undefined, bob.cookie)).status, 403);
    const read = await call(wsUrl, 'GET', undefined, alice.cookie);
    assert.equal((await call(wsUrl, 'PUT', { data: EMPTY, revision: read.data.revision }, alice.cookie)).status, 200);
    assert.equal((await call(`/api/orgs/${one}/workspaces/${bench.data.id}/members`, 'POST', { userId: erin.id, role: 'viewer' }, alice.cookie)).data.code, 'not_org_member');
    assert.equal((await call(`/api/orgs/${one}/workspaces/${bench.data.id}/members`, 'POST', { userId: bob.id, role: 'viewer' }, alice.cookie)).status, 200);
    assert.equal((await call(wsUrl, 'GET', undefined, bob.cookie)).status, 200);
    // app.html asks for the activity feed of every workspace it opens, so business workspaces must answer too.
    assert.equal((await call(`/api/workspaces/${bench.data.id}/activities`, 'GET', undefined, alice.cookie)).status, 200);
    assert.equal((await call(`/api/workspaces/${bench.data.id}/activities`, 'GET', undefined, bob.cookie)).status, 200);
    assert.equal((await call(`/api/workspaces/${bench.data.id}/activities`, 'GET', undefined, erin.cookie)).status, 403);
    assert.equal((await call(wsUrl, 'PUT', { data: EMPTY, revision: '1' }, bob.cookie)).status, 403);
    const listing = await call('/api/workspaces', 'GET', undefined, bob.cookie);
    assert.equal(listing.data.businessWorkspaces.some(w => w.id === bench.data.id && w.role === 'viewer'), true);
    assert.equal((await call(`/api/orgs/${one}/workspaces/${bench.data.id}`, 'DELETE', { confirmName: 'wrong' }, alice.cookie)).data.code, 'confirm_name');
    assert.equal((await call(`/api/orgs/${one}/workspaces/${bench.data.id}`, 'DELETE', { confirmName: 'Bench' }, bob.cookie)).status, 403);
    assert.equal((await call(`/api/orgs/${one}/workspaces/${bench.data.id}`, 'DELETE', { confirmName: 'Bench' }, alice.cookie)).status, 200);
    assert.equal((await call(wsUrl, 'GET', undefined, alice.cookie)).status, 403);

    // System admin: invisible to non-admins, cannot read content.
    assert.equal((await call('/api/admin/orgs', 'GET', undefined, alice.cookie)).status, 404);
    const content = await call(`/api/workspace?workspace=${created.data.workspaceId}`, 'GET', undefined, sysadmin.cookie);
    assert.equal(content.status, 403);
    assert.equal((await call(`/api/orgs/${one}`, 'GET', undefined, sysadmin.cookie)).status, 404);

    // Slug change: pending request is mailed to system admins, only one open request per business.
    assert.equal((await call(`/api/orgs/${one}/slug-change`, 'POST', { slug: 'admin' }, alice.cookie)).status, 400);
    assert.equal((await call(`/api/orgs/${one}/slug-change`, 'POST', { slug: other }, alice.cookie)).data.code, 'slug_taken');
    assert.equal((await call(`/api/orgs/${one}/slug-change`, 'POST', { slug: one }, alice.cookie)).data.code, 'same_slug');
    const request1 = await call(`/api/orgs/${one}/slug-change`, 'POST', { slug: uno }, alice.cookie);
    assert.equal(request1.status, 201);
    assert.equal((await call(`/api/orgs/${one}/slug-change`, 'POST', { slug: `x${uno}`.slice(0, 40) }, alice.cookie)).data.code, 'request_open');
    const request2 = await call(`/api/orgs/${other}/slug-change`, 'POST', { slug: uno }, dave.cookie);
    assert.equal(request2.status, 201);
    const mailed = await pool.query("SELECT 1 FROM email_outbox WHERE dedupe_key=$1", [`slug-request:${request1.data.id}:${sysadmin.email}`]);
    assert.equal(mailed.rowCount, 1);
    const pending = await call('/api/admin/slug-requests', 'GET', undefined, sysadmin.cookie);
    assert.equal(pending.data.requests.filter(r => [request1.data.id, request2.data.id].includes(r.id)).length, 2);

    // Rejecting needs a reason. Approving the same slug twice: the second one loses.
    assert.equal((await call(`/api/admin/slug-requests/${request2.data.id}/reject`, 'POST', {}, sysadmin.cookie)).data.code, 'reason_required');
    const approved = await call(`/api/admin/slug-requests/${request1.data.id}/approve`, 'POST', {}, sysadmin.cookie);
    assert.equal(approved.status, 200);
    assert.equal((await call(`/api/admin/slug-requests/${request1.data.id}/approve`, 'POST', {}, sysadmin.cookie)).data.code, 'not_pending');
    assert.equal((await call(`/api/admin/slug-requests/${request2.data.id}/approve`, 'POST', {}, sysadmin.cookie)).data.code, 'slug_taken');
    assert.equal((await call(`/api/admin/slug-requests/${request2.data.id}/reject`, 'POST', { reason: 'đã có người dùng' }, sysadmin.cookie)).status, 200);

    // Old address keeps working until the delay passes, then redirects; mail went to every member exactly once.
    let moved = false;
    for (let attempt = 0; attempt < 40 && !moved; attempt += 1) {
      moved = (await call(`/api/orgs/${uno}`, 'GET', undefined, alice.cookie)).status === 200;
      if (!moved) await sleep(250);
    }
    assert.ok(moved, 'new slug should go live after the delay');
    assert.deepEqual((await call(`/api/orgs/${one}`, 'GET', undefined, alice.cookie)).data, { redirectTo: uno });
    assert.equal((await call(`/api/orgs/${one}/members`, 'GET', undefined, alice.cookie)).status, 409);
    const memberMails = await pool.query("SELECT recipient FROM email_outbox WHERE dedupe_key LIKE $1", [`slug-approved-%:${request1.data.id}:%`]);
    assert.deepEqual(memberMails.rows.map(r => r.recipient).sort(), [alice.email, bob.email, carol.email].sort());
    await sleep(700);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM email_outbox WHERE dedupe_key LIKE $1", [`slug-approved-%:${request1.data.id}:%`])).rows[0].n, 3);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM email_outbox WHERE status='pending' AND dedupe_key LIKE $1", [`slug-approved-%:${request1.data.id}:%`])).rows[0].n, 0);

    // The old slug is held for 30 days, then freed.
    assert.equal((await call(`/api/slug-check?slug=${one}`, 'GET', undefined, erin.cookie)).data.available, false);
    assert.equal((await call('/api/orgs', 'POST', { name: 'Squat', slug: one }, erin.cookie)).data.code, 'slug_taken');
    const days = (await pool.query("SELECT extract(epoch FROM (expires_at-now()))/86400 AS d FROM organization_slugs WHERE slug=$1", [one])).rows[0].d;
    assert.ok(days > 29.9 && days <= 30, `redirect should last 30 days, got ${days}`);
    await pool.query("UPDATE organization_slugs SET expires_at=now()-interval '1 second' WHERE slug=$1", [one]);
    assert.equal((await call(`/api/slug-check?slug=${one}`, 'GET', undefined, erin.cookie)).data.available, true);
    assert.equal((await call('/api/orgs', 'POST', { name: 'Reuse', slug: one }, erin.cookie)).status, 201);

    // Suspension, manual plan, orphaned business, audit log.
    assert.equal((await call(`/api/admin/orgs/${created.data.id}/suspend`, 'POST', { reason: 'test' }, sysadmin.cookie)).status, 200);
    assert.equal((await call(`/api/orgs/${uno}/workspaces`, 'POST', { name: 'Blocked' }, alice.cookie)).data.code, 'suspended');
    assert.equal((await call(`/api/orgs/${uno}`, 'GET', undefined, alice.cookie)).status, 200);
    assert.equal((await call(`/api/admin/orgs/${created.data.id}/unsuspend`, 'POST', {}, sysadmin.cookie)).status, 200);
    assert.equal((await call(`/api/orgs/${uno}/workspaces`, 'POST', { name: 'Allowed' }, alice.cookie)).status, 201);
    assert.equal((await call(`/api/admin/orgs/${created.data.id}/activate-plan`, 'POST', { planCode: 'lab', days: 0 }, sysadmin.cookie)).status, 400);
    assert.equal((await call(`/api/admin/orgs/${created.data.id}/activate-plan`, 'POST', { planCode: 'lab', days: 30 }, sysadmin.cookie)).status, 200);
    assert.equal((await call(`/api/orgs/${uno}`, 'GET', undefined, alice.cookie)).data.plan.active, true);
    assert.equal((await call(`/api/admin/orgs/${created.data.id}/reassign-admin`, 'POST', { userId: bob.id }, sysadmin.cookie)).data.code, 'has_admin');
    // Reassign by email (N19): outsider rejected, member accepted once the business has no admin, userId still works.
    const reassign = `/api/admin/orgs/${created.data.id}/reassign-admin`;
    assert.equal((await call(reassign, 'POST', { email: erin.email }, sysadmin.cookie)).data.code, 'not_member');
    assert.equal((await call(reassign, 'POST', { email: bob.email.toUpperCase() }, sysadmin.cookie)).data.code, 'has_admin');
    await pool.query("UPDATE organization_members SET role='member' WHERE organization_id=$1 AND role='admin'", [created.data.id]);
    assert.equal((await call(reassign, 'POST', { email: erin.email }, sysadmin.cookie)).data.code, 'not_member');
    assert.equal((await call(reassign, 'POST', { email: bob.email.toUpperCase() }, sysadmin.cookie)).status, 200);
    assert.equal((await pool.query("SELECT role FROM organization_members WHERE organization_id=$1 AND user_id=$2", [created.data.id, bob.id])).rows[0].role, 'admin');
    await pool.query("UPDATE organization_members SET role='member' WHERE organization_id=$1 AND role='admin'", [created.data.id]);
    assert.equal((await call(reassign, 'POST', { userId: bob.id }, sysadmin.cookie)).status, 200);
    const detail = await call(`/api/admin/orgs/${created.data.id}`, 'GET', undefined, sysadmin.cookie);
    assert.equal(detail.data.members.length, 3);
    assert.equal(JSON.stringify(detail.data).includes('projects'), false);
    const log = await call('/api/admin/audit', 'GET', undefined, sysadmin.cookie);
    assert.ok(['slug_request_approved', 'org_suspended', 'plan_activated_manually'].every(a => log.data.audit.some(row => row.action === a)));
    await assert.rejects(pool.query("UPDATE admin_audit_log SET action='x'"));
    await assert.rejects(pool.query('DELETE FROM admin_audit_log'));
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id IN (SELECT organization_id FROM organization_slugs WHERE slug=ANY($1::text[]))', [slugs]).catch(() => {});
    await pool.query('DELETE FROM organizations WHERE created_by=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
