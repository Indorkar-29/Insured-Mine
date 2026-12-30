const test = require('node:test');
const assert = require('node:assert');
const { normalizeRow, parseDate } = require('../src/utils/rows');
const { resolveRunAt } = require('../src/utils/schedule');

test('parseDate rejects impossible and badly formatted dates', () => {
  assert.equal(parseDate('2019-02-30'), null);
  assert.equal(parseDate('30/01/2019'), null);
  assert.equal(parseDate('2019-02-28').toISOString(), '2019-02-28T00:00:00.000Z');
});

test('normalizeRow reports missing required fields', () => {
  assert.match(normalizeRow({ agent: 'A' }).error, /missing .*policy_number/);
});

test('resolveRunAt handles dates, weekdays and bad input', () => {
  const now = new Date(2026, 11, 29, 17, 0); // a Tuesday
  assert.equal(resolveRunAt('2027-01-15', '14:30', now).getHours(), 14);
  assert.equal(resolveRunAt('Tuesday', '18:00', now).getDate(), 29);
  assert.equal(resolveRunAt('tuesday', '09:00', now).getDate(), 5); // next week
  assert.equal(resolveRunAt('2027-02-30', '10:00', now), null);
  assert.equal(resolveRunAt('Monday', '25:00', now), null);
});
