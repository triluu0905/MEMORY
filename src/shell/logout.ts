/** True when this browser is signed out: the server ended the session, or answers that there is none. */
export async function signedOut(logout: () => Promise<void>): Promise<boolean> {
  try {
    await logout();
    return true;
  } catch (error) {
    return (error as { status?: number } | null)?.status === 401;
  }
}
