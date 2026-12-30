# Insurance Policy API

Node.js technical assessment built with JavaScript, Express 5, MongoDB (Mongoose) and worker threads.

## Features

| Requirement | Implementation |
|---|---|
| Upload XLSX/CSV into MongoDB | `POST /api/upload`, parsed and written in a worker thread |
| Search policy info by username | `GET /api/policies/search?username=` |
| Aggregated policy by user | `GET /api/policies/aggregate` |
| Separate collections | `agents`, `users`, `accounts`, `lobs`, `carriers`, `policies` |
| Restart server at 70% CPU | CPU monitor in the server, plus a supervisor process |
| Insert a message at a given day and time | `POST /api/messages` with a persistent scheduler |

## Setup

Requirements: Node.js 20.19 or later, and a running MongoDB (local or Atlas).

```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env
npm start
```

The server listens on `http://localhost:3000`. `npm start` runs the supervisor, which is needed for automatic restarts. `npm run dev` runs the API alone.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | 3000 | HTTP port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/insurance_db` | Database |
| `TZ` | system timezone | Timezone for scheduled messages |
| `MAX_UPLOAD_MB` | 10 | Upload size limit |
| `CPU_THRESHOLD` | 70 | Restart threshold, percent of one core |
| `CPU_SAMPLE_MS` | 1000 | Sampling interval |
| `CPU_SUSTAINED_SAMPLES` | 3 | Consecutive high samples before restarting |
| `SCHEDULER_POLL_MS` | 1000 | How often due messages are checked |
| `ENABLE_DEBUG_ROUTES` | false | Enables `POST /debug/cpu` for demos |

## API

### Upload a data sheet
```bash
curl -F "file=@sample-data/sample.csv" http://localhost:3000/api/upload
```
```json
{ "totalRows": 3, "importedRows": 3, "skippedRows": 0,
  "newDocuments": { "agents": 2, "users": 2, "accounts": 2, "lobs": 3, "carriers": 2, "policies": 3 },
  "errors": [] }
```
Uploading the same file again updates records instead of duplicating them. Invalid rows are skipped and reported with their row number (first 50). A second upload while one is running returns `409`.

Required columns: `agent`, `firstname`, `account_name`, `category_name`, `company_name`, `policy_number`, `policy_start_date`, `policy_end_date`. Dates use `YYYY-MM-DD` or Excel date cells. For XLSX files the first sheet is read.

### Search by username
```bash
curl "http://localhost:3000/api/policies/search?username=asha&page=1&limit=20"
```
Matches the start of the user's name, ignoring case.

### Aggregated policies per user
```bash
curl "http://localhost:3000/api/policies/aggregate?page=1&limit=20"
```
Returns each user's policy count, total premium, date range and policy list.

### Schedule a message
```bash
curl -X POST http://localhost:3000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"message":"Renewal reminder","day":"2027-01-15","time":"14:30"}'
```
`day` is `YYYY-MM-DD` or a weekday name (next occurrence). `time` is 24-hour `HH:mm` or `HH:mm:ss`. The job is stored in `scheduledmessages` immediately, and the message is inserted into `messages` at the requested time.

### Health
```bash
curl http://localhost:3000/health
```
Returns status, process id, uptime and current CPU percent.

## Data model

```
Policy ──> User        (userId)
       ──> Lob         (categoryId)
       ──> Carrier     (companyId)
       ──> Agent       (agentId)
       ──> Account     (accountId)
Account ─> User        (userId)
```

Uniqueness: agent name, category name, company name, policy number, user (name + dob + email), account (user + name).

## CPU restart

The server samples its own CPU time every second. After 3 consecutive samples at or above 70% it stops accepting requests, lets running ones finish (30 s limit) and exits. The supervisor starts a new process. If the event loop is blocked and heartbeats stop for 10 s, the supervisor kills the server. Repeated quick crashes are retried with increasing delay.

To try it, set `ENABLE_DEBUG_ROUTES=true`, start the server and run:
```bash
curl -X POST "http://localhost:3000/debug/cpu?seconds=20"
```

## Tests

```bash
npm test
```
Needs a running MongoDB. Tests use the `insurance_test` database (override with `TEST_MONGO_URI`), which is dropped before and after the run.

## Project structure

```
src/
  index.js          supervisor
  server.js         API process: database, scheduler, CPU monitor, shutdown
  app.js            Express app and error handling
  config.js
  models/           Mongoose schemas
  routes/           upload, policies, messages, debug
  services/         importer, worker launcher, scheduler, CPU monitor
  workers/          import worker thread
  utils/            row validation, date and time parsing, HTTP helpers
test/
sample-data/        fictional sample file
```

## Assumptions

- "Username" is the `firstname` column, which holds the full name.
- "User's Account" is linked to a user; "LOB" is the policy category.
- 70% means percent of one CPU core used by the server process.
- Day and time are read in the server's timezone.

## Limitations

- No authentication or rate limiting.
- A restart causes a brief downtime because one server process runs at a time.
- An import is not wrapped in a transaction. If it fails midway, upload the file again.
- The file is parsed in memory, which suits files within the upload limit.
