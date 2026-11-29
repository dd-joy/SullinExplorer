import { readdir } from 'node:fs/promises';
import { musicMetadata } from './music-metadata.mjs';
export const audioExtensions = new Set(['mp3','m4a','aac','ogg','oga','wav','flac','webm','opus']);
export async function musicLibrary(root = new URL('./Music/', import.meta.url)) {
  const tracks = [];
  const images = [];
  const typography = [];
  async function scan(directory, prefix = '') {
    let entries;
    try { entries = await readdir(directory, { withFileTypes:true }); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    for (const entry of entries) {
      const relative = prefix + entry.name;
      if (entry.isDirectory()) await scan(new URL(`${encodeURIComponent(entry.name)}/`, directory), `${relative}/`);
      else if (entry.isFile() && /\.png$/i.test(entry.name)) images.push(relative);
      else if (entry.isFile() && /\.svg$/i.test(entry.name)) typography.push(relative);
      else if (entry.isFile() && audioExtensions.has(entry.name.split('.').pop().toLowerCase())) {
        const metadata = await musicMetadata(new URL(encodeURIComponent(entry.name), directory));
        const filename = entry.name.replace(/\.[^.]+$/, '');
        tracks.push({ ...metadata, title:metadata.title || filename, filename, file:relative, src:`Music/${relative.split('/').map(encodeURIComponent).join('/')}` });
      }
    }
  }
  await scan(root);
  const key = value => value.normalize('NFC').replace(/\s+/gu,'').toLowerCase();
  const songCoverTitles = new Set(['andless','iwantyoutoknow']);
  for (const track of tracks) {
    const directory = track.file.slice(0,track.file.lastIndexOf('/')+1);
    const titles = typography.filter(file => key(file.split('/').pop().replace(/\.svg$/i,'')) === key(track.title));
    const titleFile = titles.find(file=>file.startsWith(directory)&&!file.slice(directory.length).includes('/')) || titles[0];
    if (titleFile) { track.titleFile=titleFile; track.titleImage=`Music/${titleFile.split('/').map(encodeURIComponent).join('/')}`; }
    const coverName = songCoverTitles.has(key(track.title)) ? track.title : (track.album || track.title);
    if (!coverName) continue;
    const matches = images.filter(file => key(file.split('/').pop().replace(/\.png$/i,'')) === key(coverName));
    const cover = matches.find(file=>file.startsWith(directory)&&!file.slice(directory.length).includes('/')) || matches[0];
    if (cover) { track.coverFile=cover; track.cover=`Music/${cover.split('/').map(encodeURIComponent).join('/')}`; }
  }
  return tracks.sort((a,b) => a.file.localeCompare(b.file, 'ko', { numeric:true }));
}
