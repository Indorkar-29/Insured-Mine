// Pure functions that turn spreadsheet rows into clean records.
const REQUIRED = ['agent', 'firstname', 'account_name', 'category_name', 'company_name',
  'policy_number', 'policy_start_date', 'policy_end_date'];

const clean = (v) => (v === null || v === undefined ? '' : String(v).trim());

// Accepts YYYY-MM-DD text or a real Excel date cell. Returns null for anything else.
function parseDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(value));
  if (!match) return null;
  const date = new Date(`${match[0]}T00:00:00.000Z`);
  // Rejects values such as 2019-02-30, which JavaScript would roll over to March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(match[0]) ? date : null;
}

function normalizeRow(raw) {
  const missing = REQUIRED.filter((key) => clean(raw[key]) === '');
  if (missing.length) return { error: `missing ${missing.join(', ')}` };

  const startDate = parseDate(raw.policy_start_date);
  const endDate = parseDate(raw.policy_end_date);
  if (!startDate || !endDate) return { error: 'invalid policy date (expected YYYY-MM-DD)' };
  if (endDate < startDate) return { error: 'policy end date is before start date' };

  const premium = clean(raw.premium_amount);
  return {
    record: {
      agent: clean(raw.agent),
      accountName: clean(raw.account_name),
      categoryName: clean(raw.category_name),
      companyName: clean(raw.company_name),
      user: {
        firstName: clean(raw.firstname),
        dob: parseDate(raw.dob),
        email: clean(raw.email).toLowerCase(),
        address: clean(raw.address),
        city: clean(raw.city),
        phone: clean(raw.phone),
        state: clean(raw.state),
        zip: clean(raw.zip),
        gender: clean(raw.gender),
        userType: clean(raw.userType),
      },
      policy: {
        policyNumber: clean(raw.policy_number),
        startDate,
        endDate,
        policyType: clean(raw.policy_type),
        premiumAmount: premium === '' || Number.isNaN(Number(premium)) ? undefined : Number(premium),
      },
    },
  };
}

module.exports = { REQUIRED, normalizeRow, parseDate };
