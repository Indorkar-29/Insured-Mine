require('dotenv').config({ quiet: true });

const num = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);

module.exports = {
  port: num(process.env.PORT, 3000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/insurance_db',
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 10),
  cpu: {
    threshold: num(process.env.CPU_THRESHOLD, 70),
    sampleMs: num(process.env.CPU_SAMPLE_MS, 1000),
    sustainedSamples: num(process.env.CPU_SUSTAINED_SAMPLES, 3),
  },
  schedulerPollMs: num(process.env.SCHEDULER_POLL_MS, 1000),
  enableDebugRoutes: process.env.ENABLE_DEBUG_ROUTES === 'true',
};
