// Baut „Danish OS.app“ (Universal: Apple Silicon + Intel) und ein ZIP zum Übertragen.
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'release');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const keep = ['/package.json', '/dist', '/electron'];

fs.rmSync(out, { recursive: true, force: true });
const [appDir] = await packager({
  dir: root,
  out,
  name: 'Danish OS',
  executableName: 'Danish OS',
  appBundleId: 'local.danish-os.app',
  appVersion: pkg.version,
  appCategoryType: 'public.app-category.productivity',
  icon: path.join(root, 'build', 'icon.icns'),
  platform: 'darwin',
  arch: process.env.ARCH ?? 'universal',
  prune: false,
  asar: true,
  overwrite: true,
  ignore: (p) => p !== '' && !keep.some((k) => p === k || p.startsWith(k + '/')),
});

const app = path.join(appDir, 'Danish OS.app');
// Ad-hoc-Signatur: nötig, damit macOS (v. a. Apple Silicon) die App startet.
execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
const zip = path.join(out, `Danish-OS-${pkg.version}-mac.zip`);
execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip], { stdio: 'inherit' });
console.log(`\n✓ App: ${app}\n✓ ZIP: ${zip}`);
