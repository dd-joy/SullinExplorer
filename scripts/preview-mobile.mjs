import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const candidates = [
  ['PROGRAMFILES','BraveSoftware/Brave-Browser/Application/brave.exe'],
  ['PROGRAMFILES','Google/Chrome/Application/chrome.exe'],
  ['PROGRAMFILES(X86)','Microsoft/Edge/Application/msedge.exe'],
  ['LOCALAPPDATA','BraveSoftware/Brave-Browser/Application/brave.exe'],
  ['LOCALAPPDATA','Google/Chrome/Application/chrome.exe'],
];
const browser = candidates.map(([root,file])=>path.join(process.env[root] || '',file)).find(existsSync);
if (!browser) throw new Error('Chrome, Brave, or Edge is required for the mobile preview.');

// An available loopback port keeps this separate from the normal local server.
process.env.PORT = '0'; process.env.HOST = '127.0.0.1';
const { server } = await import('../server.mjs');
if (!server.listening) await once(server,'listening');
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = await mkdtemp(path.join(tmpdir(),'sullin-mobile-'));
console.log(`Mobile preview: ${url}`);
console.log('Close the preview window or press Ctrl+C to stop.');
const child = spawn(browser,[`--app=${url}`,'--window-size=406,850',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check'],{stdio:'ignore'});
const stop = () => { server.closeAllConnections(); server.close(); };
child.once('exit',stop);
child.once('error',error=>{console.error(error.message);stop();process.exitCode=1;});
process.once('SIGINT',()=>{child.kill();stop();});
