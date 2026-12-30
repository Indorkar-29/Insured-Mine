/**
 * Samples the CPU time used by this process (all threads) as a percent of one core.
 * Calls onSample every interval and onOverload once, after N samples in a row
 * are at or above the threshold.
 */
function startCpuMonitor({ threshold, sampleMs, sustainedSamples, onSample, onOverload }) {
  let lastUsage = process.cpuUsage();
  let lastTime = process.hrtime.bigint();
  let breaches = 0;

  const timer = setInterval(() => {
    const usage = process.cpuUsage(lastUsage);
    const now = process.hrtime.bigint();
    const elapsedMicros = Number(now - lastTime) / 1000;
    const percent = ((usage.user + usage.system) / elapsedMicros) * 100;
    lastUsage = process.cpuUsage();
    lastTime = now;

    onSample?.(percent);
    breaches = percent >= threshold ? breaches + 1 : 0;
    if (breaches >= sustainedSamples) {
      clearInterval(timer);
      onOverload(percent);
    }
  }, sampleMs);

  return () => clearInterval(timer);
}

module.exports = { startCpuMonitor };
