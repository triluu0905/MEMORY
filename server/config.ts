/** Settings read from the environment. Importing this file never throws; call `assertConfig()` once at startup. */
/** Development conveniences (reset links in the log, cookies without Secure) need NODE_ENV=development. Anything else is treated as production. */
export const isProduction = process.env.NODE_ENV !== 'development';
/** Email verification is enforced everywhere except a development server started with REQUIRE_EMAIL_VERIFICATION=false. Production cannot switch it off. */
export const emailVerificationRequired = !(process.env.NODE_ENV === 'development' && process.env.REQUIRE_EMAIL_VERIFICATION === 'false');
/** Own table layout in the experiments table (specs/table-layout, R1). Off unless the value is exactly `true`. */
export const tableLayout = process.env.TABLE_LAYOUT === 'true';
export const trustProxy = process.env.TRUST_PROXY === 'true';
export const appOrigin = (process.env.APP_ORIGIN || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/$/, '');
export const redirectDays = () => Number(process.env.SLUG_REDIRECT_DAYS || 30);
export const slugDelaySeconds = () => Number(process.env.SLUG_CHANGE_DELAY_SECONDS || 3600);

export function assertConfig(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === 'development') return;
  const missing = ['APP_ORIGIN', 'SMTP_HOST', 'MAIL_FROM'].filter(name => !env[name]);
  if (missing.length) throw new Error(`Missing required settings outside NODE_ENV=development: ${missing.join(', ')}`);
  if (!/^https:\/\//.test(env.APP_ORIGIN || '')) throw new Error('APP_ORIGIN must start with https:// outside NODE_ENV=development');
}
