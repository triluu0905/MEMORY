import assert from 'node:assert/strict';
import { AUTH_LIMITS, RateLimiter } from '../dist-server/server/rate-limit.js';

let time = 1_000_000;
const make = trust => new RateLimiter(AUTH_LIMITS, 60_000, trust, () => time);
const req = (ip, forwarded) => ({ headers: forwarded ? { 'x-forwarded-for': forwarded } : {}, socket: { remoteAddress: ip } });
const run = (limiter, r, scope, subject, n) => { let last = false; for (let i = 0; i < n; i += 1) last = limiter.limited(r, scope, subject); return last; };

// Per-subject limit: one account is throttled, another account from the same address is not.
{
  const l = make(false);
  const r = req('1.1.1.1');
  assert.equal(run(l, r, 'login', 'a@x.test', AUTH_LIMITS.login.subject), false);
  assert.equal(l.limited(r, 'login', 'a@x.test'), true);
  assert.equal(l.limited(r, 'login', 'b@x.test'), false);
  assert.equal(l.limited(r, 'login', 'A@X.test'), true, 'subject is case-insensitive');
}
// Per-address limit and independent scopes.
{
  const l = make(false);
  const r = req('2.2.2.2');
  assert.equal(run(l, r, 'register', undefined, AUTH_LIMITS.register.ip), false);
  assert.equal(l.limited(r, 'register'), true);
  assert.equal(l.limited(r, 'login', 'a'), false, 'register budget does not affect login');
  assert.equal(l.limited(req('3.3.3.3'), 'register'), false, 'other address unaffected');
}
// Window expiry.
{
  const l = make(false);
  const r = req('4.4.4.4');
  run(l, r, 'forgot', 'a', AUTH_LIMITS.forgot.subject + 1);
  assert.equal(l.limited(r, 'forgot', 'a'), true);
  time += 61_000;
  assert.equal(l.limited(r, 'forgot', 'a'), false);
}
// Proxy handling: trusted uses the last forwarded entry, untrusted ignores the header.
{
  const trusted = make(true);
  assert.equal(trusted.clientKey(req('10.0.0.1', '9.9.9.9, 5.5.5.5')), '5.5.5.5');
  assert.equal(trusted.clientKey(req('10.0.0.1')), '10.0.0.1');
  const plain = make(false);
  assert.equal(plain.clientKey(req('10.0.0.1', '9.9.9.9')), '10.0.0.1');
}
console.log('rate-limit units ok');
