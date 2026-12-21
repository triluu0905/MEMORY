import '../styles/auth-card.css';
import '../lib/auth-language';
import { auth } from '../lib/auth';
import { ApiError } from '../lib/api';

const token = new URLSearchParams(location.search).get('token') || '';
const intro = document.getElementById('intro')!;
const message = document.getElementById('message')!;

async function run(): Promise<void> {
  if (!token) {
    intro.textContent = '';
    message.className = 'message error';
    message.textContent = 'Liên kết xác minh không hợp lệ.';
    return;
  }
  try {
    await auth.verifyEmail(token);
    intro.textContent = '';
    message.className = 'message success';
    message.textContent = 'Email đã được xác minh. Bạn có thể dùng đầy đủ tính năng.';
  } catch (error) {
    intro.textContent = '';
    message.className = 'message error';
    message.textContent = error instanceof ApiError ? error.message : 'Không thể xác minh email.';
  }
}
void run();
