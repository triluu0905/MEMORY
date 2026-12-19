import { ApiError } from './api';
import { failureUrl } from './failure';

/** Send the user to the error page. The page never calls the API, so this cannot loop. */
export function fail(error: unknown): void {
  console.error(error);
  const status = error instanceof ApiError ? error.status : 500;
  const from = location.pathname + location.search;
  if (location.pathname.endsWith('/error.html')) return;
  location.replace(failureUrl(status, from));
}
