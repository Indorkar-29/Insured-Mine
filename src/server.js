// The API process. In production it is started and restarted by src/index.js.
const mongoose = require('mongoose');
const config = require('./config');
const { createApp } = require('./app');
const { startScheduler } = require('./services/scheduler');
const { startCpuMonitor } = require('./services/cpuMonitor');

const RESTART_EXIT_CODE = 75;
const DRAIN_TIMEOUT_MS = 30_000;

async function main() {
  await mongoose.connect(config.mongoUri);

  let cpuPercent = 0;
  let shuttingDown = false;
  const app = createApp({ getCpuPercent: () => Math.round(cpuPercent * 10) / 10 });

  const server = app.listen(config.port, (error) => {
    if (error) {
      console.error('[server]', error.message);
      process.exit(1);
    }
    console.log(`[server] pid ${process.pid} listening on port ${config.port}`);
  });

  const stopScheduler = startScheduler(config.schedulerPollMs);

  // Stop accepting requests, let running ones (such as an import) finish, then exit.
  function shutdown(exitCode) {
    if (shuttingDown) return;
    shuttingDown = true;
    const schedulerStopped = stopScheduler();
    setTimeout(() => process.exit(exitCode), DRAIN_TIMEOUT_MS).unref();
    server.close(async () => {
      await schedulerStopped;
      await mongoose.disconnect();
      process.exit(exitCode);
    });
    server.closeIdleConnections();
  }

  startCpuMonitor({
    ...config.cpu,
    onSample: (percent) => {
      cpuPercent = percent;
      // The heartbeat lets the supervisor detect a completely blocked event loop.
      if (process.connected) process.send({ type: 'heartbeat' });
    },
    onOverload: (percent) => {
      console.warn(`[cpu] ${percent.toFixed(1)}% >= ${config.cpu.threshold}%, restarting`);
      shutdown(RESTART_EXIT_CODE);
    },
  });

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
  process.on('message', (msg) => msg?.type === 'shutdown' && shutdown(0));
}

main().catch((error) => {
  console.error('[server] failed to start:', error.message);
  process.exit(1);
});
