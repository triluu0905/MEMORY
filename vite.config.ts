import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { pageForPath } from './server/slug';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [{ name: 'readable-paths', configureServer: server => { server.middlewares.use((req, _res, next) => { const url = new URL(req.url ?? '/', 'http://x'); const page = pageForPath(url.pathname); if (page) req.url = page + url.search; next(); }); } }],
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3000' } },
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        login: resolve(import.meta.dirname, 'login.html'),
        signup: resolve(import.meta.dirname, 'signup.html'),
        forgotPassword: resolve(import.meta.dirname, 'forgot-password.html'),
        resetPassword: resolve(import.meta.dirname, 'reset-password.html'),
        verifyEmail: resolve(import.meta.dirname, 'verify-email.html'),
        cookiePolicy: resolve(import.meta.dirname, 'cookie-policy.html'),
        privacy: resolve(import.meta.dirname, 'privacy.html'),
        app: resolve(import.meta.dirname, 'app.html'),
        members: resolve(import.meta.dirname, 'members.html'),
        business: resolve(import.meta.dirname, 'business.html'),
        createBusiness: resolve(import.meta.dirname, 'create-business.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
        error: resolve(import.meta.dirname, 'error.html')
      }
    }
  }
});
