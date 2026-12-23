import { build } from 'esbuild'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const art = n => readFileSync(`docs/brand/${n}.svg`, 'utf8').trim();
const html = readFileSync('src/index.html', 'utf8').replace('%ICON%', () => encodeURIComponent(art('icon'))).replace('%MARK%', () => art('mark').replace('<svg', '<svg aria-hidden="true"')).replace('%LOGO%', () => art('logo')), opt = { entryPoints: ['src/main.js'], bundle: true, format: 'esm', target: 'es2022', minify: true };
// 1. one file that runs from disk by double click
const r = await build({ ...opt, write: false, loader: { '.glb': 'binary' } }); 
writeFileSync((process.argv[2]||'shots/my.html'), html.replace('/*BUNDLE*/', () => r.outputFiles[0].text.replaceAll('</script', '<\\/script')));
