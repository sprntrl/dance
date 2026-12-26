// node extract.js WORK anna maya ...   WORK needs people/*.glb, node_modules/{three,@mediapipe/tasks-vision,playwright} and face_landmarker.task
// Writes WORK/map.json (face points on each head) and WORK/reg_<id>.png (body regions), which masks.py turns into people/hero/
const fs = require('fs'), path = require('path'), http = require('http'), work = path.resolve(process.argv[2]), ids = process.argv.slice(3);
const { chromium } = require(require.resolve('playwright', { paths: [work, ...module.paths] }));
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { const f = q.url === '/' ? path.join(__dirname, 'extract.html') : path.join(work, decodeURIComponent(q.url)); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(), out = {};
  await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction('window.ready');
  for (const id of ids) {
    out[id] = await p.evaluate(i => landmarks(i), id); console.log(id, out[id].none ? 'NO FACE FOUND' : 'ok');
    fs.writeFileSync(path.join(work, `reg_${id}.png`), Buffer.from((await p.evaluate(i => regions(i), id))[1].split(',')[1], 'base64'));
  }
  out.tess = await p.evaluate('tess'); fs.writeFileSync(path.join(work, 'map.json'), JSON.stringify(out)); await b.close(); server.close();
});
