// Network plumbing for training on several computers: length-prefixed binary frames (v8 serialisation keeps typed
// arrays intact) and a RemoteWorker that looks like a worker thread to train.mjs.
import v8 from 'node:v8';
import os from 'node:os';
import net from 'node:net';
import { EventEmitter } from 'node:events';

export const MAGIC = 'AIRTRAIN1';

export function frame(msg) {
  const body = v8.serialize(msg);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  return Buffer.concat([head, body]);
}

/** Incremental frame decoder: push(chunk) calls onFrame(message) for every complete frame. */
export class Frames {
  constructor(onFrame) { this.buf = Buffer.alloc(0); this.onFrame = onFrame; }
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    while (this.buf.length >= 4) {
      const len = this.buf.readUInt32BE(0);
      if (this.buf.length < 4 + len) break;
      const body = this.buf.subarray(4, 4 + len);
      this.buf = this.buf.subarray(4 + len);
      this.onFrame(v8.deserialize(body));
    }
  }
}

/** A worker living in a helper process on another computer. Same surface as worker_threads.Worker for train.mjs. */
export class RemoteWorker extends EventEmitter {
  constructor(socket, name) {
    super();
    this.socket = socket;
    this.name = name;
    this.frames = new Frames(m => this.emit('message', m));
    socket.on('data', c => this.frames.push(c));
    socket.on('close', () => this.emit('lost', this));
    socket.on('error', () => {});
  }
  postMessage(msg) { this.socket.write(frame(msg)); }
  terminate() { this.socket.destroy(); }
}

/**
 * Accepts helper connections into pool until `expect` have joined (or, when expect is 0, until startNow() is called).
 * Helpers that disconnect before the start are dropped; after the start onLost(worker) is called instead.
 */
export function listenForHelpers({ port, key, init, expect, pool, onLost }) {
  return new Promise((resolve, reject) => {
    let started = false, joined = 0;
    const server = net.createServer(socket => {
      socket.setNoDelay(true);
      const who = `${socket.remoteAddress}:${socket.remotePort}`;
      let head = '';
      const onHello = chunk => {
        head += chunk.toString('latin1');
        const nl = head.indexOf('\n');
        if (nl < 0) { if (head.length > 200) socket.destroy(); return; }
        socket.off('data', onHello);
        if (head.slice(0, nl).trim() !== `${MAGIC} ${key}`.trim()) { socket.end('rejected: wrong key or version\n'); return; }
        if (started) { socket.destroy(); return; }
        const worker = new RemoteWorker(socket, who);
        worker.on('lost', w => {
          const at = pool.indexOf(w);
          if (!started) { if (at >= 0) pool.splice(at, 1); joined--; console.log(`helper left (${w.name}), ${joined} remote workers connected`); }
          else onLost(w);
        });
        pool.push(worker);
        joined++;
        socket.write(frame({ type: 'init', data: init }));
        console.log(`helper joined (${who}), ${joined} remote workers connected`);
        if (expect > 0 && joined >= expect) setTimeout(go, 3000); // grace period: a helper opens all its workers at once
      };
      socket.on('data', onHello);
      socket.on('error', () => {});
    });
    const go = () => { if (started) return; started = true; resolve(); };
    server.on('error', reject);
    server.listen(port, () => {
      const ips = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address);
      console.log(`waiting for helpers on port ${port}. On the other computer run:`);
      for (const ip of ips) console.log(`  node training/helper.mjs ${ip}:${port}${key ? ' --key ' + key : ''}`);
      if (expect > 0) console.log(`starting when ${expect} remote workers have joined`);
      else {
        console.log('press Enter to start once the helpers have joined');
        process.stdin.once('data', go);
      }
    });
  });
}
