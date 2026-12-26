import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Erzeugt nach dem Build den Service Worker mit vollständiger Precache-Liste,
 * damit die App (auch als iPhone-Home-Screen-App) komplett offline startet.
 */
function serviceWorker() {
  return {
    name: 'danish-os-sw',
    apply: 'build' as const,
    closeBundle() {
      const dist = path.resolve('dist');
      const files: string[] = [];
      const walk = (dir: string) =>
        fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) walk(p);
          else if (e.name !== 'sw.js') files.push('./' + path.relative(dist, p).split(path.sep).join('/'));
        });
      walk(dist);
      const version = Date.now().toString(36);
      const tpl = fs.readFileSync(path.resolve('src/sw-template.js'), 'utf8');
      fs.writeFileSync(
        path.join(dist, 'sw.js'),
        tpl.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== './index.html')])),
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node' },
} as never);
