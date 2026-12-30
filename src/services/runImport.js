const path = require('node:path');
const { Worker } = require('node:worker_threads');
const config = require('../config');
const { HttpError } = require('../utils/http');

function runImport(filePath, extension) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, '../workers/importWorker.js'), {
      workerData: { filePath, extension, mongoUri: config.mongoUri },
    });
    worker.once('message', (msg) =>
      (msg.ok ? resolve(msg.summary) : reject(new HttpError(422, msg.error))));
    worker.once('error', reject);
    // Has no effect if the promise is already settled.
    worker.once('exit', (code) => reject(new Error(`Import worker exited with code ${code}`)));
  });
}

module.exports = { runImport };
