const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Builds the run date from "day" (YYYY-MM-DD or a weekday name) and "time" (HH:mm[:ss], 24h)
 * in the server's timezone. Returns null if either value is invalid.
 */
function resolveRunAt(day, time, now = new Date()) {
  if (typeof day !== 'string' || typeof time !== 'string') return null;

  const t = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(time.trim());
  if (!t) return null;
  const [hours, minutes, seconds] = [Number(t[1]), Number(t[2]), Number(t[3] || 0)];

  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (d) {
    const [year, month, date] = [Number(d[1]), Number(d[2]), Number(d[3])];
    const runAt = new Date(year, month - 1, date, hours, minutes, seconds);
    return runAt.getMonth() === month - 1 && runAt.getDate() === date ? runAt : null;
  }

  const weekday = WEEKDAYS.indexOf(day.trim().toLowerCase());
  if (weekday === -1) return null;

  const runAt = new Date(now);
  runAt.setHours(hours, minutes, seconds, 0);
  runAt.setDate(runAt.getDate() + ((weekday - runAt.getDay() + 7) % 7));
  if (runAt <= now) runAt.setDate(runAt.getDate() + 7);
  return runAt;
}

module.exports = { resolveRunAt };
