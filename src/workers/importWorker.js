// Runs in a separate thread so parsing and writing never block the request loop.
const { parentPort, workerData } = require('node:worker_threads');
const mongoose = require('mongoose');
const { importFile } = require('../services/importer');

(async () => {
  try {
    // A worker has its own memory, so it needs its own database connection.
    await mongoose.connect(workerData.mongoUri);
    const summary = await importFile(workerData.filePath, workerData.extension);
    parentPort.postMessage({ ok: true, summary });
  } catch (error) {
    parentPort.postMessage({ ok: false, error: error.message });
  } finally {
    await mongoose.disconnect();
  }
})();
