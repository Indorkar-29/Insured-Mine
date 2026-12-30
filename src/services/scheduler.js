const { Message, ScheduledMessage } = require('../models');

// Jobs live in MongoDB, so a restart (including a CPU restart) cannot lose them.
async function processDueMessages(now = new Date()) {
  const due = await ScheduledMessage.find({ status: 'pending', runAt: { $lte: now } })
    .sort({ runAt: 1 })
    .limit(100);

  for (const job of due) {
    // Upsert on jobId: repeating this after a crash cannot create a duplicate message.
    await Message.updateOne(
      { jobId: job._id },
      { $setOnInsert: { message: job.message, scheduledFor: job.runAt } },
      { upsert: true },
    );
    await ScheduledMessage.updateOne({ _id: job._id }, { status: 'done', processedAt: new Date() });
  }
  return due.length;
}

function startScheduler(intervalMs) {
  let current = null;
  const tick = () => {
    if (current) return;
    current = processDueMessages()
      .catch((error) => console.error('[scheduler]', error.message))
      .finally(() => { current = null; });
  };
  tick(); // picks up jobs that became due while the server was down
  const timer = setInterval(tick, intervalMs);
  // Stopping waits for a running tick, so the database is not closed underneath it.
  return async () => {
    clearInterval(timer);
    await current;
  };
}

module.exports = { startScheduler, processDueMessages };
