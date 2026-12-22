import { createServer } from 'node:http'; import { readFileSync } from 'node:fs';
createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(readFileSync('dist/Fall Line.html')); }).listen(4173, '127.0.0.1');
