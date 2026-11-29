import http from 'node:http';
import { readFile, stat, realpath } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { musicLibrary, audioExtensions } from './music-library.mjs';
import { getVideos } from './youtube-feed.mjs';
import { getObjekts } from './objekt-feed.mjs';
const root = new URL('./', import.meta.url);
const types = { html:'text/html; charset=utf-8', css:'text/css', js:'text/javascript', png:'image/png', ttf:'font/ttf', cur:'image/x-icon' };
const publicFiles = new Set(['index.html','style.css','script.js','gallery.js','favicon.png','frame.png','goto.png','product-sans.ttf','sullin-profile.png','twitter.png','watermark.png','window-top.png','xcom.png','youtube.png','cursors/normal.cur','cursors/link.cur','cursors/unavailable.cur']);
publicFiles.add('videos.js');
publicFiles.add('deployment-config.js');
publicFiles.add('poppi.js');
publicFiles.add('poppi.png');
publicFiles.add('music.js');
const json = (res, code, data, headers = {}) => { res.writeHead(code, { 'Content-Type':'application/json', 'Cache-Control':'no-store', ...headers }); res.end(JSON.stringify(data)); };
export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/api/music') return json(res, 200, await musicLibrary());
    if (['GET','HEAD'].includes(req.method) && url.pathname.startsWith('/Music/')) {
      const relative = decodeURIComponent(url.pathname.slice(7));
      if (!audioExtensions.has(relative.split('.').pop().toLowerCase()) && !/\.(png|svg)$/i.test(relative)) { res.writeHead(404); return res.end(); }
      const musicRoot = await realpath(fileURLToPath(new URL('Music/', root)));
      let filename;
      try { filename = await realpath(path.resolve(musicRoot, relative)); }
      catch { res.writeHead(404); return res.end(); }
      if (!filename.startsWith(musicRoot + path.sep)) { res.writeHead(404); return res.end(); }
      const info = await stat(filename);
      if (!info.isFile()) { res.writeHead(404); return res.end(); }
      const extension = relative.split('.').pop().toLowerCase();
      const mime = {svg:'image/svg+xml',png:'image/png',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',wav:'audio/wav',flac:'audio/flac',webm:'audio/webm'}[extension];
      let start = 0, end = info.size - 1, code = 200;
      if (req.headers.range) {
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        if (!range || (!range[1] && !range[2])) { res.writeHead(416, {'Content-Range':`bytes */${info.size}`}); return res.end(); }
        start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
        end = range[1] && range[2] ? Math.min(Number(range[2]), end) : end;
        if (start > end || start >= info.size) { res.writeHead(416, {'Content-Range':`bytes */${info.size}`}); return res.end(); }
        code = 206;
      }
      const headers = {'Content-Type':mime,'Accept-Ranges':'bytes','Content-Length':Math.max(0,end-start+1)};
      if (code === 206) headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
      res.writeHead(code,headers);
      if (req.method === 'HEAD' || !info.size) return res.end();
      const stream = createReadStream(filename,{start,end});
      stream.on('error',()=>res.destroy()); res.on('close',()=>stream.destroy());
      return stream.pipe(res);
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'GET' && url.pathname === '/api/objekts') {
        try { return json(res, 200, await getObjekts()); }
        catch { return json(res, 502, { error:'objekts_unavailable' }); }
      }
      if (req.method === 'GET' && url.pathname === '/api/videos') {
        try { return json(res, 200, await getVideos()); }
        catch { return json(res, 502, { error:'youtube_unavailable' }); }
      }
      return json(res, 404, { error:'not_found' });
    }
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!publicFiles.has(file)) { res.writeHead(404); return res.end('Not found'); }
    const content = await readFile(new URL(file, root));
    res.writeHead(200, { 'Content-Type':types[file.split('.').pop()] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch { json(res, 400, { error:'invalid_request' }); }
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log('SullinExplorer server ready'));
