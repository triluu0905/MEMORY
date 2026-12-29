import { build } from 'vite';

/** Loads the real src/lib/i18n.ts in Node, without the cookie banner, which draws itself on import. */
export async function loadTranslator() {
  globalThis.document ??= {
    documentElement: {},
    title: '',
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { nodeType: 3, nodeValue: ' ' },
  };
  globalThis.Node ??= { TEXT_NODE: 3 };
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'no-cookie-banner',
        enforce: 'pre',
        resolveId: (id) => (id.endsWith('/cookie-banner') ? '\0banner' : null),
        load: (id) => (id === '\0banner' ? '' : null),
      },
    ],
    build: {
      write: false,
      minify: false,
      lib: { entry: new URL('../../src/lib/i18n.ts', import.meta.url).pathname, formats: ['es'] },
    },
  });
  return import(`data:text/javascript,${encodeURIComponent(result[0].output[0].code)}`);
}
