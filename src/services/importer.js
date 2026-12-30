const fs = require('node:fs/promises');
const { parse } = require('csv-parse/sync');
const { readSheet } = require('read-excel-file/node');
const { Agent, User, Account, Lob, Carrier, Policy } = require('../models');
const { REQUIRED, normalizeRow } = require('../utils/rows');

async function readRows(filePath, extension) {
  if (extension === '.csv') {
    return parse(await fs.readFile(filePath), {
      columns: true, bom: true, skip_empty_lines: true, trim: true,
    });
  }
  const [header = [], ...data] = await readSheet(filePath);
  return data.map((cells) =>
    Object.fromEntries(header.map((name, i) => [String(name).trim(), cells[i]])));
}

// Upserts the unique documents of one collection and returns a key -> _id map.
async function upsertAll(Model, docs, keyFields) {
  const keyOf = (doc) => JSON.stringify(keyFields.map((f) => doc[f] ?? null));
  const unique = [...new Map(docs.map((d) => [keyOf(d), d])).values()];
  const filterOf = (d) => Object.fromEntries(keyFields.map((f) => [f, d[f] ?? null]));

  const result = await Model.bulkWrite(
    unique.map((d) => ({ updateOne: { filter: filterOf(d), update: { $set: d }, upsert: true } })),
    { ordered: false },
  );

  const found = await Model.find({ [keyFields[0]]: { $in: unique.map((d) => d[keyFields[0]]) } })
    .select(keyFields.join(' '))
    .lean();

  return {
    ids: new Map(found.map((d) => [keyOf(d), d._id])),
    idOf(doc) { return this.ids.get(keyOf(doc)); },
    inserted: result.upsertedCount,
  };
}

async function importFile(filePath, extension) {
  const rows = await readRows(filePath, extension);
  if (!rows.length) throw new Error('The file has no data rows');

  const missingColumns = REQUIRED.filter((column) => !(column in rows[0]));
  if (missingColumns.length) throw new Error(`Missing columns: ${missingColumns.join(', ')}`);

  const records = [];
  const errors = [];
  rows.forEach((row, index) => {
    const { record, error } = normalizeRow(row);
    if (record) records.push(record);
    else errors.push({ row: index + 2, error }); // +2: header line and 1-based numbering
  });

  // Unique indexes must exist before upserting.
  await Promise.all([Agent, User, Account, Lob, Carrier, Policy].map((m) => m.init()));

  const agents = await upsertAll(Agent, records.map((r) => ({ name: r.agent })), ['name']);
  const lobs = await upsertAll(Lob, records.map((r) => ({ categoryName: r.categoryName })), ['categoryName']);
  const carriers = await upsertAll(Carrier, records.map((r) => ({ companyName: r.companyName })), ['companyName']);
  const users = await upsertAll(User, records.map((r) => r.user), ['firstName', 'dob', 'email']);

  const accountDoc = (r) => ({ name: r.accountName, userId: users.idOf(r.user) });
  const accounts = await upsertAll(Account, records.map(accountDoc), ['name', 'userId']);

  const policies = await upsertAll(Policy, records.map((r) => ({
    ...r.policy,
    agentId: agents.idOf({ name: r.agent }),
    categoryId: lobs.idOf({ categoryName: r.categoryName }),
    companyId: carriers.idOf({ companyName: r.companyName }),
    userId: users.idOf(r.user),
    accountId: accounts.idOf(accountDoc(r)),
  })), ['policyNumber']);

  return {
    totalRows: rows.length,
    importedRows: records.length,
    skippedRows: errors.length,
    newDocuments: {
      agents: agents.inserted,
      users: users.inserted,
      accounts: accounts.inserted,
      lobs: lobs.inserted,
      carriers: carriers.inserted,
      policies: policies.inserted,
    },
    errors: errors.slice(0, 50),
  };
}

module.exports = { importFile };
