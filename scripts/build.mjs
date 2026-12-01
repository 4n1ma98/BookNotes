import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const rootDir = path.resolve(import.meta.dirname, '..');
const assetsDir = path.join(rootDir, 'assets');
const wwwDir = path.join(rootDir, 'www');
const generatedCss = path.join(assetsDir, 'tailwind.generated.css');
const tailwindBin = path.join(
  rootDir,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tailwindcss.cmd' : 'tailwindcss'
);

fs.mkdirSync(assetsDir, { recursive: true });

// 1. Compilar Tailwind CSS localmente
execFileSync(
  tailwindBin,
  ['-i', path.join(rootDir, 'src', 'styles', 'main.css'), '-o', generatedCss, '--minify'],
  { cwd: rootDir, stdio: 'inherit', shell: process.platform === 'win32' }
);

// 2. Empaquetar React + código fuente + fuentes locales en IIFE (compatible con file://, HTTP y Capacitor)
await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'main.jsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  outfile: path.join(assetsDir, 'app.js'),
  loader: {
    '.woff2': 'file',
    '.woff': 'file'
  },
  assetNames: 'fonts/[name]',
  publicPath: './',
  define: {
    'process.env.NODE_ENV': '"production"'
  }
});

// 3. Limpiar archivo temporal de Tailwind
if (fs.existsSync(generatedCss)) {
  fs.unlinkSync(generatedCss);
}

// 4. Sincronizar carpeta limpia ./www para Capacitor (sin node_modules, src, tests, etc.)
fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

for (const fileName of ['index.html', 'favicon.svg', 'manifest.json', 'sw.js']) {
  const srcPath = path.join(rootDir, fileName);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, path.join(wwwDir, fileName));
  }
}
fs.cpSync(assetsDir, path.join(wwwDir, 'assets'), { recursive: true });

console.log('Compilación local completada en ./assets/ y copiada a ./www/ para Capacitor.');
