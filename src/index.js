// Supervisor: runs the API as a child process and starts a new one whenever it exits.
const path = require('node:path');
const { fork } = require('node:child_process');
const config = require('./config');

const HANG_TIMEOUT_MS = Math.max(config.cpu.sampleMs * 10, 10_000);
const MAX_BACKOFF_MS = 30_000;

let child;
let stopping = false;
let failures = 0;

function start() {
  const startedAt = Date.now();
  let watchdog;
  child = fork(path.join(__dirname, 'server.js'));

  // If the event loop is stuck, the child cannot check its own CPU, so kill it from here.
  child.on('message', (msg) => {
    if (msg?.type !== 'heartbeat') return;
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      console.warn('[supervisor] server stopped responding, killing it');
      child.kill('SIGKILL');
    }, HANG_TIMEOUT_MS);
  });

  child.on('exit', (code, signal) => {
    clearTimeout(watchdog);
    if (stopping) process.exit(0);
    // Back off when the server keeps dying right after start, e.g. MongoDB is down.
    failures = Date.now() - startedAt < 10_000 ? failures + 1 : 0;
    const delay = Math.min(500 * 2 ** failures, MAX_BACKOFF_MS);
    console.log(`[supervisor] server exited (${signal || code}), restarting in ${delay} ms`);
    setTimeout(start, delay);
  });
}

function stop() {
  if (stopping) return;
  stopping = true;
  if (child?.connected) child.send({ type: 'shutdown' });
  else process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
start();
