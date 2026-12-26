export type FailureCopy = { title: string; text: string };

/** Message for an HTTP status. Status 0 means the server could not be reached. */
export function failureCopy(status: number): FailureCopy {
  if (status === 0)
    return {
      title: 'Mất kết nối',
      text: 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi tải lại.',
    };
  if (status === 401)
    return { title: 'Cần đăng nhập lại', text: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.' };
  if (status === 403)
    return { title: 'Không có quyền', text: 'Tài khoản này không có quyền mở trang đó.' };
  if (status === 404)
    return {
      title: 'Không tìm thấy',
      text: 'Trang này không tồn tại hoặc bạn không có quyền xem.',
    };
  return {
    title: 'Hệ thống đang gặp sự cố',
    text: 'Không thể tải trang lúc này. Hãy thử tải lại. Nếu vẫn lỗi, báo người quản trị kèm mã bên dưới.',
  };
}

/** Only same-origin paths are allowed as a return target. */
export function safeReturn(value: string | null): string {
  if (value && /^\/(?![/\\])[\w\-./?=&%]*$/.test(value)) return value;
  return '/me';
}

export function failureUrl(status: number, from: string): string {
  return `/error.html?code=${encodeURIComponent(String(status))}&from=${encodeURIComponent(from)}`;
}
