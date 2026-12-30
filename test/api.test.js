// Needs a running MongoDB. Uses its own database, which is dropped before and after.
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/insurance_test';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const config = require('../src/config');
const { createApp } = require('../src/app');
const { processDueMessages } = require('../src/services/scheduler');
const { Message, ScheduledMessage } = require('../src/models');

let server;
let base;

test.before(async () => {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server?.close();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const upload = (content, name) => {
  const form = new FormData();
  form.append('file', new Blob([content]), name);
  return fetch(`${base}/api/upload`, { method: 'POST', body: form });
};
const sample = fs.readFileSync(path.join(__dirname, '../sample-data/sample.csv'));

test('upload imports each entity once and is safe to repeat', async () => {
  const first = await upload(sample, 'sample.csv');
  assert.equal(first.status, 201);
  assert.deepEqual((await first.json()).newDocuments,
    { agents: 2, users: 2, accounts: 2, lobs: 3, carriers: 2, policies: 3 });

  const again = await (await upload(sample, 'sample.csv')).json();
  assert.equal(Object.values(again.newDocuments).reduce((a, b) => a + b, 0), 0);
});

test('upload rejects other file types and missing columns', async () => {
  assert.equal((await upload('hello', 'a.txt')).status, 400);
  assert.equal((await upload('a,b\n1,2\n', 'a.csv')).status, 422);
});

test('search finds policies by username, ignoring case', async () => {
  const body = await (await fetch(`${base}/api/policies/search?username=asha`)).json();
  assert.equal(body.total, 2);
  assert.ok(body.data[0].carrier && body.data[0].category);
  assert.equal((await fetch(`${base}/api/policies/search?username=nobody`)).status, 404);
  assert.equal((await fetch(`${base}/api/policies/search`)).status, 400);
});

test('aggregate groups policies by user', async () => {
  const body = await (await fetch(`${base}/api/policies/aggregate`)).json();
  assert.equal(body.totalUsers, 2);
  assert.equal(body.data[0].username, 'Asha Demo');
  assert.equal(body.data[0].totalPolicies, 2);
  assert.equal(body.data[0].totalPremium, 2000.5);
  assert.equal(body.data[0].policies.length, 2);
});

test('a scheduled message is inserted only when due, and only once', async () => {
  const post = (body) => fetch(`${base}/api/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await post({ message: 'x', day: '2000-01-01', time: '10:00' })).status, 400);
  const res = await post({ message: 'hello', day: '2099-01-01', time: '10:00' });
  assert.equal(res.status, 202);

  await processDueMessages();
  assert.equal(await Message.countDocuments(), 0);

  const later = new Date('2100-01-01');
  await processDueMessages(later);
  await ScheduledMessage.updateMany({}, { status: 'pending' }); // simulate a crash mid-job
  await processDueMessages(later);
  assert.equal(await Message.countDocuments(), 1);
});
