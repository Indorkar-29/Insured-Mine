const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const config = require('./config');

function createApp({ getCpuPercent = () => null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({
      status: dbUp ? 'ok' : 'database unavailable',
      pid: process.pid,
      uptimeSeconds: Math.round(process.uptime()),
      cpuPercent: getCpuPercent(),
    });
  });

  app.use('/api/upload', require('./routes/upload'));
  app.use('/api/policies', require('./routes/policies'));
  app.use('/api/messages', require('./routes/messages'));
  if (config.enableDebugRoutes) app.use('/debug', require('./routes/debug'));

  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

  // Express 5 forwards errors thrown in async handlers to this function.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    let status = error.status || 500;
    if (error instanceof multer.MulterError) {
      status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    }
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : error.message });
  });

  return app;
}

module.exports = { createApp };
