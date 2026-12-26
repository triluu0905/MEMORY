// Dev server for a hand-run click smoke (tests/click-smoke.js): port 5174, no hot reload.
// Another edit in src/ would reload the page on 5173 and cut a run short; here the page keeps the code it loaded.
// Run: npx vite --config tests/vite-smoke.config.ts, then open http://localhost:5174/me signed in.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

export default mergeConfig(base, defineConfig({ server: { port: 5174, hmr: false, watch: { ignored: ['**/*'] } } }));
