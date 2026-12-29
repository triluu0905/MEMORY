export type Features = { tableLayout: boolean };
export interface Account {
  id: string;
  email: string;
  name: string;
  lab: string;
  language: 'vi' | 'en';
  username?: string | null;
  emailVerified?: boolean;
  emailVerificationRequired?: boolean;
}
export interface Workspace {
  projects: unknown[];
  charts: unknown[];
  [key: string]: unknown;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.');
  }
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String(data.error)
        : 'Yêu cầu không thành công.';
    const code =
      typeof data === 'object' && data !== null && 'code' in data ? String(data.code) : undefined;
    throw new ApiError(response.status, message, code);
  }
  return data as T;
}

export function json(method: 'POST' | 'PUT' | 'PATCH', value: unknown): RequestInit {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) };
}
