// Lends this computer's CPU cores to a training run started on another computer with --listen.
//   node training/helper.mjs 192.168.1.20:7777
//   node training/helper.mjs 192.168.1.20:7777 --workers 6 --key secret
// Needs the same copy of the repo as the main computer (same version of rl/ and training/).
import os from 'node:os';
import net from 'node:net';
import { Worker } from 'node:worker_threads';
import { MAGIC, frame, Frames } from './net.js';

const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const target = args.find(a => !a.startsWith('--') && /:\d+$/.test(a));
if (!target) { console.log('usage: node training/helper.mjs HOST:PORT [--workers N] [--key KEY]'); process.exit(1); }
const [host, port] = [target.slice(0, target.lastIndexOf(':')), Number(target.slice(target.lastIndexOf(':') + 1))];
const count = Number(arg('workers', Math.max(1, os.cpus().length - 1)));
const key = arg('key', '');

let open = 0;
for (let i = 0; i < count; i++) {
  const socket = net.connect(port, host);
  socket.setNoDelay(true);
  let worker = null;
  const frames = new Frames(msg => {
    if (msg.type === 'init') {
      worker = new Worker(new URL('./worker.js', import.meta.url), { workerData: msg.data });
      worker.on('message', m => socket.write(frame(m)));
    } else if (worker) {
      worker.postMessage(msg);
    }
  });
  socket.on('connect', () => { socket.write(`${MAGIC} ${key}\n`); open++; if (open === count) console.log(`connected to ${host}:${port} with ${count} workers, working until the main computer stops`); });
  let first = true;
  socket.on('data', c => {
    if (first && c.toString('latin1', 0, 8) === 'rejected') { console.log(c.toString().trim()); process.exit(1); }
    first = false;
    frames.push(c);
  });
  socket.on('close', () => { if (worker) worker.terminate(); if (--open <= 0) { console.log('main computer disconnected, exiting'); process.exit(0); } });
  socket.on('error', e => { console.log(`connection error: ${e.message}`); });
}
