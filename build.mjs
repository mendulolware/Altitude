import { build } from 'esbuild'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const html = readFileSync('src/index.html', 'utf8'), opt = { entryPoints: ['src/main.js'], bundle: true, format: 'esm', target: 'es2022', minify: true };
// 1. one file that runs from disk by double click
const r = await build({ ...opt, write: false, loader: { '.glb': 'binary' } }); mkdirSync('dist', { recursive: true });
writeFileSync('dist/Fall Line.html', html.replace('/*BUNDLE*/', () => r.outputFiles[0].text.replaceAll('</script', '<\\/script')));
// 2. separate files for hosting
await build({ ...opt, outdir: 'dist/web', loader: { '.glb': 'file' }, assetNames: '[name]', publicPath: './' });
writeFileSync('dist/web/index.html', html.replace('<script type="module">/*BUNDLE*/</script>', '<script type="module" src="./main.js"></script>'));
