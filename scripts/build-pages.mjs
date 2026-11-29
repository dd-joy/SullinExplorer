import { mkdir, copyFile, cp, writeFile, rm } from 'node:fs/promises';
import { musicLibrary } from '../music-library.mjs';
await mkdir('_site', { recursive:true });
const files = ['index.html','style.css','script.js','gallery.js','videos.js','favicon.png','frame.png','goto.png','product-sans.ttf','sullin-profile.png','twitter.png','watermark.png','window-top.png','xcom.png','youtube.png'];
for (const file of files) await copyFile(file, `_site/${file}`);
for (const file of ['poppi.js','poppi.png']) await copyFile(file, `_site/${file}`);
await copyFile('music.js','_site/music.js');
const tracks = await musicLibrary();
// Clear only generated audio so deleted tracks are absent from the next deployment.
await rm(new URL('../_site/Music/', import.meta.url), { recursive:true, force:true });
await mkdir('_site/Music', { recursive:true });
for (const track of tracks) {
  const parts = track.file.split('/');
  await mkdir(`_site/Music/${parts.slice(0,-1).join('/')}`, { recursive:true });
  await copyFile(`Music/${track.file}`, `_site/Music/${track.file}`);
  if (track.coverFile) {
    await mkdir(`_site/Music/${track.coverFile.split('/').slice(0,-1).join('/')}`, {recursive:true});
    await copyFile(`Music/${track.coverFile}`, `_site/Music/${track.coverFile}`);
  }
  if (track.titleFile) {
    await mkdir(`_site/Music/${track.titleFile.split('/').slice(0,-1).join('/')}`, {recursive:true});
    await copyFile(`Music/${track.titleFile}`, `_site/Music/${track.titleFile}`);
  }
}
await writeFile('_site/Music/tracks.json', JSON.stringify(tracks));
await cp('cursors','_site/cursors',{recursive:true});
await cp('data','_site/data',{recursive:true});
await writeFile('_site/deployment-config.js','window.sullinDeployment = { static: true };\n');
await writeFile('_site/.nojekyll','');
