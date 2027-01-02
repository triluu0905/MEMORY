import { ApiError, json, request, type Account, type Features } from './api';

/** A signed-in device. Times are null for a device that signed in before they were recorded. */
export type Device = {
  id: string;
  device: string;
  createdAt: string | null;
  lastSeenAt: string | null;
  current: boolean;
};

let current: Account | null = null;
/** Switches the server turned on. Read with the session; everything is off until then. */
let features: Features = { tableLayout: false };
export const auth = {
  session: () => current,
  features: () => features,
  async restore(): Promise<Account | null> {
    try {
      const me = await request<{ user: Account; features?: Partial<Features> }>('/me');
      current = me.user;
      features = { tableLayout: me.features?.tableLayout === true };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) current = null;
      else throw error;
    }
    return current;
  },
  async register(input: {
    name: string;
    email: string;
    username?: string;
    pass: string;
    language: 'vi' | 'en';
  }): Promise<Account> {
    const result = await request<{ user: Account }>(
      '/register',
      json('POST', {
        name: input.name,
        email: input.email,
        username: input.username || undefined,
        password: input.pass,
        language: input.language,
      }),
    );
    current = result.user;
    return current;
  },
  async login(identifier: string, password: string, remember: boolean): Promise<Account> {
    const result = await request<{ user: Account }>(
      '/login',
      json('POST', { identifier, password, remember }),
    );
    current = result.user;
    return current;
  },
  async requestPasswordReset(email: string): Promise<void> {
    await request('/forgot-password', json('POST', { email }));
  },
  async resetPassword(token: string, password: string): Promise<void> {
    await request('/reset-password', json('POST', { token, password }));
  },
  async verifyEmail(token: string): Promise<void> {
    await request('/verify-email', json('POST', { token }));
  },
  async resendVerification(): Promise<{ alreadyVerified: boolean }> {
    const result = await request<{ alreadyVerified?: boolean }>(
      '/resend-verification',
      json('POST', {}),
    );
    if (result.alreadyVerified && current) current = { ...current, emailVerified: true };
    return { alreadyVerified: !!result.alreadyVerified };
  },
  async update(changes: {
    name: string;
    lab: string;
    language?: 'vi' | 'en';
    username?: string;
  }): Promise<Account> {
    const result = await request<{ user: Account }>('/me', json('PATCH', changes));
    current = result.user;
    return current;
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await request('/change-password', json('POST', { currentPassword, newPassword }));
  },
  async devices(): Promise<Device[]> {
    return (await request<{ sessions: Device[] }>('/sessions')).sessions;
  },
  async endDevice(id: string): Promise<void> {
    await request(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async logout(): Promise<void> {
    await request('/logout', { method: 'POST' });
    current = null;
  },
  async logoutAll(): Promise<void> {
    await request('/logout-all', { method: 'POST' });
    current = null;
  },
};
