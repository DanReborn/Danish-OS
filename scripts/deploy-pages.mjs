// Veröffentlicht den Produktions-Build auf GitHub Pages (Branch gh-pages).
// Es wird nur der App-Code veröffentlicht – niemals Nutzerdaten.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const sh = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root }).toString().trim();

sh('npm', ['run', 'build']);
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
fs.rmSync(path.join(dist, '.git'), { recursive: true, force: true });
sh('git', ['init', '-q', '-b', 'gh-pages'], dist);
sh('git', ['add', '-A'], dist);
sh('git', ['-c', 'user.name=Danish OS Deploy', '-c', 'user.email=deploy@localhost', 'commit', '-q', '-m', 'Deploy'], dist);
sh('git', ['push', '-f', remote, 'gh-pages'], dist);
fs.rmSync(path.join(dist, '.git'), { recursive: true, force: true });
console.log('\n✓ Veröffentlicht. GitHub Pages aktualisiert sich in ca. 1 Minute.');
