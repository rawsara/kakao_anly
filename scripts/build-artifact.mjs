// Claude 아티팩트용 단일 HTML 만들기: node scripts/build-artifact.mjs
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'artifact-dist');
fs.mkdirSync(out, { recursive: true });

// 1) CSS
const cssFile = path.join(out, 'style.css');
execFileSync(
  process.execPath,
  [path.join(root, 'node_modules/@tailwindcss/cli/dist/index.mjs'), '-i', 'artifact/style.css', '-o', cssFile, '--minify'],
  { cwd: root, stdio: 'inherit' },
);
const css = fs.readFileSync(cssFile, 'utf8');
fs.rmSync(cssFile);

// 2) JS
const result = await build({
  entryPoints: [path.join(root, 'artifact/main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  jsx: 'automatic',
  alias: { '@': root },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
  logOverride: { 'unsupported-directive': 'silent' },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

// 3) 글꼴 (아티팩트는 외부 글꼴을 못 불러와서 data URI 로 넣는다)
const font = fs.readFileSync(path.join(root, 'app/fonts/PretendardVariable.woff2')).toString('base64');

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>톡방 리포트</title>
<style>@font-face{font-family:'Pretendard';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:45 920;font-style:normal;font-display:block}</style>
<style>${css}</style>
</head>
<body class="min-h-dvh antialiased">
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`artifact-dist/index.html ${(html.length / 1024 / 1024).toFixed(2)} MB`);
