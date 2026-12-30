const express = require('express');
const { ScheduledMessage } = require('../models');
const { resolveRunAt } = require('../utils/schedule');
const { HttpError } = require('../utils/http');

const router = express.Router();

// POST /api/messages  { "message": "...", "day": "2027-01-15", "time": "14:30" }
router.post('/', async (req, res) => {
  const { message, day, time } = req.body || {};
  if (typeof message !== 'string' || !message.trim()) {
    throw new HttpError(400, '"message" is required');
  }
  const runAt = resolveRunAt(day, time);
  if (!runAt) {
    throw new HttpError(400, '"day" must be YYYY-MM-DD or a weekday name, and "time" HH:mm (24h)');
  }
  if (runAt <= new Date()) throw new HttpError(400, 'The day and time must be in the future');

  const job = await ScheduledMessage.create({ message, runAt });
  res.status(202).json({ id: job._id, status: job.status, runAt: job.runAt });
});

module.exports = router;
