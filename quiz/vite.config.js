import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The production build carries the same Content-Security-Policy as public/_headers in a
// <meta> tag, so it also applies on hosts that ignore _headers (such as GitHub Pages).
// frame-ancestors only works as a real header, so it is dropped from the meta copy.
const csp = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
  .match(/Content-Security-Policy: (.*)/)[1]
  .split('; ').filter((d) => !d.startsWith('frame-ancestors')).join('; ');

const cspMeta = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
};

export default defineConfig({ base: './', plugins: [react(), cspMeta], build: { sourcemap: false } });
