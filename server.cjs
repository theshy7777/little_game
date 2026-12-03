const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'dist');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const musicFiles = new Set(['intro.mp3', 'fog.mp3', 'outro.mp3']);

function serveMusic(req, res, filename) {
  if (!musicFiles.has(filename)) return res.writeHead(404).end();
  const file = path.join(__dirname, 'local-music', filename);
  fs.stat(file, (err, info) => {
    if (err || !info.isFile() || info.size === 0) return res.writeHead(404).end();
    const size = info.size;
    const headers = {'Content-Type':'audio/mpeg', 'Accept-Ranges':'bytes', 'Cache-Control':'private'};
    let start = 0, end = size - 1;
    if (req.headers.range) {
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (!range || (!range[1] && !range[2])) {
        return res.writeHead(416, {'Content-Range':`bytes */${size}`}).end();
      }
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
      if (start > end) return res.writeHead(416, {'Content-Range':`bytes */${size}`}).end();
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
    headers['Content-Length'] = end - start + 1;
    res.writeHead(req.headers.range ? 206 : 200, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file, {start, end});
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

const server = http.createServer((req,res)=>{
  let pathname;
  try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400).end();return; }
  if (pathname.startsWith('/local-music/')) {
    return serveMusic(req, res, pathname.slice('/local-music/'.length));
  }
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
});
const port = Number(process.env.OFFICE_ESCAPE_PORT || 3000);
server.listen(port,'0.0.0.0',()=>console.log('Office Escape: http://localhost:' + server.address().port));
