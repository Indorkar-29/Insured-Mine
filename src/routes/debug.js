const express = require('express');

const router = express.Router();

// POST /debug/cpu?seconds=10  burns CPU to demonstrate the restart.
// It yields every 100 ms so the server stays able to measure itself.
router.post('/cpu', (req, res) => {
  const seconds = Math.min(Number(req.query.seconds) || 10, 60);
  const stopAt = Date.now() + seconds * 1000;
  const burn = () => {
    const sliceEnd = Date.now() + 95;
    while (Date.now() < sliceEnd) { /* busy */ }
    if (Date.now() < stopAt) setTimeout(burn, 5);
  };
  setImmediate(burn);
  res.status(202).json({ burningForSeconds: seconds });
});

module.exports = router;
