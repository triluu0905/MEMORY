import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { canonicalPath, pageForPath } from './server/slug';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [{ name: 'readable-paths', configureServer: server => { server.middlewares.use((req, res, next) => { const url = new URL(req.url ?? '/', 'http://x'); const moved = canonicalPath(url.pathname); if (moved) { res.writeHead(301, { location: moved + url.search }); res.end(); return; } const page = pageForPath(url.pathname); if (page) req.url = page + url.search; next(); }); } }],
  // changeOrigin false keeps Host at 127.0.0.1:5173, so it matches Origin; server.ts refuses writes when they differ.
  server: { port: 5173, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } } },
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
        settings: resolve(import.meta.dirname, 'settings.html'),
        business: resolve(import.meta.dirname, 'business.html'),
        createBusiness: resolve(import.meta.dirname, 'create-business.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
        error: resolve(import.meta.dirname, 'error.html')
      }
    }
  }
});
