# Aurora Reports Service

Builds the Aurora reporting database. It listens to Kafka events from the other Aurora services (users, cohorts, attendance, events, course and content tracking, assessments, projects, surveys) and keeps one wide, report-friendly PostgreSQL database up to date. A daily job also copies course, question set and content details from the content platform (through the gateway).

The service has no user-facing API. Reports and dashboards read the reporting database directly.

## How it works

| Kafka topic | Events | Tables |
|---|---|---|
| `user-topic` | `USER_CREATED`, `USER_UPDATED`, `USER_DELETED`, `USER_TENANT_*`, `COHORT_CREATED/UPDATED/DELETED`, `COHORT_MEMBER_CREATED/UPDATED/DELETED`, `COHORT_ACADEMIC_YEAR_CREATED` | `Users`, `RegistrationTracker`, `Cohort`, `CohortMember`, `CohortAcYr_Mapping` |
| `attendance-topic` | `ATTENDANCE_CREATED/UPDATED/DELETED` | `AttendanceTracker` (one row per user, context and month; one column per day) |
| `event-topic` | `EVENT_CREATED/UPDATED/DELETED` | `Events` |
| `tracking-topic` | `ASSESSMENT_*`, `COURSE_ENROLLMENT_CREATED`, `COURSE_STATUS_UPDATED`, `CONTENT_TRACKING_CREATED` | `AssessmentTracker`, `CourseTracker`, `ContentTracker` |
| `project-topic`, `project-sync-topic`, `project-update-topic` | project and task events | `Project`, `ProjectTask`, `ProjectTaskTracking` |
| `survey-topic` | survey and response events | `SurveyList`, `SurveyTracker` |
| Sunbird content topics (`knowlg.content.postpublish.request`, `assessment.publish.request`, `knowlg.learning.graph.events`, with any environment prefix such as `dev.`) | publish and status changes | `Course`, `QuestionSet`, `Content` |

Behaviour worth knowing:
- **Updates are partial.** A field that is not in the event leaves the stored value unchanged. A field sent with no value clears it.
- **Deletes use the record's ID only.** `ATTENDANCE_DELETED` clears one day (it needs `userId`, `tenantId`, `attendanceDate` and, for cohort or event attendance, `contextId`); otherwise it is skipped with a warning.
- **Attendance** is stored per context (cohort or event), so a learner in two cohorts has two rows for the month.
- **Course, content and assessment names** are looked up through the gateway (`MIDDLEWARE_SERVICE_BASE_URL`).
- **Level1-Level4** in `Course` and `QuestionSet` are filled from the content fields set in `CONTENT_LEVEL_MAPPING`. If not set, the default maps SCP content (`scp-channel` / `scp-framework`: grade, board, medium, subject).

## HTTP endpoints

The service listens on port **4000**.

| Method | Path | Purpose |
|---|---|---|
| GET | `/cron/health` | Health check, including whether the gateway can be reached |
| GET | `/cron/status` | Daily content sync: run counts and last result |
| POST | `/cron/trigger` | Run the daily content sync now |

A Postman collection is in `postman/reports.postman_collection.json`. These endpoints have no authentication: do not expose them publicly.

## Setup

### Prerequisites
- Node.js 22
- PostgreSQL **15 or newer**
- Kafka, reachable from the service
- PostgreSQL client tools (`psql`, `pg_restore`) with the same major version as the server, for `npm run db:setup`

### First-time setup
```bash
npm ci
cp .env.example .env          # then fill in the DB_*, KAFKA_* and MIDDLEWARE_SERVICE_BASE_URL values
createdb reports              # a NEW, EMPTY database (or create it any other way)
npm run db:setup              # creates the reporting tables from database/init/init-db.dump
npm run build
npm run start:prod
```

The topics in `KAFKA_TOPICS` must exist (or Kafka must allow automatic topic creation) and their names must match the producing services' settings.

### Subsequent starts
```bash
npm run start:prod
```
Run `npm run migration:run` after an upgrade that adds migrations (take a backup first).

## Database setup (`npm run db:setup`)

`db:setup` initializes an **empty** PostgreSQL database from the product database dump (schema + default records). It is meant for **first-time initialization only**. It is a separate, explicit command: the application never imports the dump, runs migrations or synchronizes the schema on startup (`synchronize` stays `false`).

> **Safety rule:** `db:setup` may create state in an empty database, but it never modifies or destroys existing state. It never drops, truncates, alters, repairs, re-creates, migrates or seeds an existing database. The only statements it sends, apart from the restore itself, are read-only catalog queries and advisory-lock calls.

It uses the same connection settings as the service (`DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, read through `src/database/data-source.ts`). `database/setup/cli.ts` copies them to the `POSTGRES_*` names that the shared setup code expects; a `POSTGRES_*` value, if set, wins.

### What it does
1. Validates the database settings. `DB_PORT` is optional and defaults to `5432`.
2. Connects to the database.
3. Looks for existing application tables. **If any exist, it stops here and changes nothing.**
4. Validates the dump and checks that `psql` / `pg_restore` is installed.
5. Takes a PostgreSQL advisory lock so that only one `db:setup` runs at a time against the database, then **checks again for existing tables**.
6. Restores the dump in a **single transaction**: either everything is imported or nothing is.
7. Verifies that tables were created and reports the state of the TypeORM migration history.

### Existing databases are never modified
If the database contains **even one** application table or view, in **any** non-system schema (not only `public`), `db:setup` skips initialization completely:

```text
Checking existing database tables...
Existing application tables detected:
  - public.AttendanceTracker

Database already contains tables.
Skipping initialization to protect existing data.

No database changes have been made.
```

This also applies when the database is only partially initialized, is missing some tables, has a different or older schema, contains unexpected tables, or contains only the `migrations` table. In all of these cases `db:setup` does not import the dump, create or alter tables, run migrations or seeds, insert, update or delete records, or drop or truncate anything.

**Partially initialized or outdated databases need manual DBA intervention.** A DBA decides how to bring them up to date (for example with reviewed TypeORM migrations) or whether to start again with a new empty database. `db:setup` will not attempt it.

These are not counted as application tables: PostgreSQL system schemas (`pg_catalog`, `information_schema`, `pg_toast*`, `pg_temp_*`) and tables owned by extensions (for example PostGIS `spatial_ref_sys`).

To initialize from scratch, point `DB_DATABASE` at a **new empty database** that you created yourself. `db:setup` never drops or resets a database.

### Database dump
| | |
|---|---|
| Location | `database/init/` |
| Expected name | exactly **one** of `init-db.sql`, `init-db.dump`, `init-db.tar` or the directory `init-db/` |
| Supported formats | plain SQL (restored with `psql`), custom `-Fc`, tar `-Ft` or directory `-Fd` (restored with `pg_restore`) |
| Format detection | automatic, from the file contents (`PGDMP` header = custom, tar header = tar, directory with `toc.dat` = directory, anything else = plain SQL) |

The reports dump contains the 19 reporting tables (`Users`, `Tenant`, `Cohort`, `CohortMember`, `CohortAcYr_Mapping`, `RegistrationTracker`, `AttendanceTracker`, `Events`, `AssessmentTracker`, `CourseTracker`, `ContentTracker`, `Course`, `QuestionSet`, `Content`, `Project`, `ProjectTask`, `ProjectTaskTracking`, `SurveyList`, `SurveyTracker`), their indexes and unique keys, and the TypeORM `migrations` table with its records. It has no default records and no user data.

The product dump is committed as `database/init/init-db.dump` (custom format, produced with `pg_dump` 15 from a database built by `npm run migration:run`, so it can be restored with `pg_restore` 15 or newer).

**Producing or replacing the dump.** No code change is needed. Put the new file in `database/init/` under one of the expected names and remove the old one: if more than one candidate exists, `db:setup` refuses to guess. To produce it, run the migrations on a new empty database, then dump that database:

```bash
# 1. Build the schema on a new empty database (use the oldest PostgreSQL version you support, e.g. 15)
DB_DATABASE=<empty_db> npm run migration:run

# 2. Custom format (recommended: compressed, restored with pg_restore)
pg_dump --format=custom --no-owner --no-privileges -d <empty_db> -f database/init/init-db.dump

#    or plain SQL (restored with psql)
pg_dump --format=plain --no-owner --no-privileges -d <empty_db> -f database/init/init-db.sql
```

Dump requirements:
- It must contain the **schema and the default records** of a single database. Do not use `--create` or `--clean`, and use `pg_dump`, not `pg_dumpall`.
- It must be restorable in **one transaction**. Avoid `CREATE INDEX CONCURRENTLY`, `\connect` and other statements that cannot run inside a transaction block.
- Plain SQL dumps must not be gzip-compressed.
- It should include the TypeORM `migrations` table and its rows (see below).
- It must not contain real user or session data.

`pg_restore` is run with `--no-owner --no-privileges`, so restored objects belong to `DB_USERNAME`. A plain SQL dump is executed exactly as written, so produce it with `--no-owner --no-privileges`.

**Optional overrides** (in `.env`):

| Variable | Purpose |
|---|---|
| `DB_SETUP_DUMP_PATH` | Use a dump at another path instead of `database/init/init-db.*` |
| `DB_SETUP_DUMP_FORMAT` | Force `plain`, `custom`, `tar` or `directory` instead of auto-detection |
| `DB_SETUP_LOCK_TIMEOUT_SECONDS` | How long to wait for another running `db:setup` (default `300`) |

### TypeORM migrations
- `db:setup` **never runs migrations**, and `synchronize` stays `false`.
- The dump should include the TypeORM migrations table (`migrations`) with one row for **every migration whose changes are already in the dump**. Without it, `npm run migration:run` would try to replay every migration in `src/migrations` on top of the restored schema.
- After a restore, `db:setup` compares the recorded migrations with the migration files in `src/migrations`. It prints a warning when the table is missing or when migrations are not recorded, and it never runs them.

### Future upgrades
Database upgrades for existing installations are **not** handled by `db:setup`. They are done intentionally with the existing TypeORM commands:

```bash
npm run migration:create   # start a new, empty migration file in src/migrations
npm run migration:run      # apply pending migrations (take a backup first)
npm run migration:revert   # roll back the last migration
```

The migrations are written so that existing installations can run them safely:
- `CreateReportsTables` only creates what is missing, so on a database that already has the tables it changes nothing and just records the migration.
- `AddMissingReportColumns` adds columns the service already writes but older databases lack (`AssessmentTracker."evaluatedBy"`, `Course.level1-level4`, `QuestionSet.status`) and makes `AssessmentTracker."CourseID"` optional.
- `AddReportUniqueKeys` adds the unique keys used by the "insert or update" writes (attendance month row, course tracker). If a table already has duplicate rows, that key is skipped with a warning and the migration still succeeds; the service then uses its slower find-then-save path. Remove the duplicates and run the migration again to add the key. The unique key on `AttendanceTracker` needs PostgreSQL 15 or newer.

When a release adds migrations, regenerate the dump (with the new `migrations` rows) so new installations start at the latest schema.

### Exit codes
| Code | Meaning |
|---|---|
| 0 | Initialized, or skipped because tables already exist |
| 2 | Invalid configuration (missing or invalid environment variables) |
| 3 | Cannot connect to PostgreSQL |
| 4 | Dump missing or invalid |
| 5 | `psql` / `pg_restore` not installed |
| 6 | Timed out waiting for another `db:setup` run |
| 7 | Restore failed (rolled back) |
| 8 | Restore reported success but created no tables |
| 1 | Unexpected error |

### Troubleshooting
| Symptom | Cause / fix |
|---|---|
| `POSTGRES_… is not set` | The matching `DB_*` setting is missing (`DB_HOST` for `POSTGRES_HOST`, and so on). Create `.env` from `.env.example` and fill in the `DB_*` values. |
| `ECONNREFUSED` / `timeout` | PostgreSQL is not running, or the host or port is wrong. Check with `pg_isready -h <host> -p <port>`. |
| `password authentication failed` | Wrong `DB_USERNAME` / `DB_PASSWORD`. |
| `database "…" does not exist` | Create it first (e.g. `createdb reports`). `db:setup` does not create databases. |
| `permission denied for schema public` / `must be owner of …` | Grant the user rights on the database or schema (PostgreSQL 15+: `GRANT CREATE ON SCHEMA public TO <user>;`), or regenerate a plain dump with `--no-owner --no-privileges`. |
| `role "…" does not exist` | The plain SQL dump contains ownership or grants. Regenerate it with `--no-owner --no-privileges`. |
| `Database dump not found` | Add `database/init/init-db.{sql,dump,tar}` (or `init-db/`), or set `DB_SETUP_DUMP_PATH`. |
| `More than one database dump found` | Keep only one `init-db.*` in `database/init/`. |
| `"psql"` / `"pg_restore" was not found` | Install the PostgreSQL client tools (see Prerequisites). |
| `unrecognized configuration parameter "transaction_timeout"` | Your `pg_restore` is newer than the PostgreSQL server. Use client tools with the same major version as the server. |
| `unsupported version (…) in file header` / `invalid command \restrict` | Your `pg_restore` / `psql` is older than the `pg_dump` that created the dump (15). Use client tools 15 or newer, matching your server's major version. |
| `Database restore failed` | Read the PostgreSQL error printed above it. The restore was rolled back, so fix the cause and run `npm run db:setup` again. |
| `Existing application tables detected` but you expected a fresh install | `DB_DATABASE` points to a database that is not empty. Use a new empty database. |
| `Another db:setup run is in progress` | Another run against the same database holds the lock. Wait for it to finish; your run will then detect its tables and skip. |

### Running the db:setup tests
```bash
npm run test:db-setup          # unit tests (no database needed)

# Optional integration tests against a THROWAWAY PostgreSQL. Never point them at a shared server.
docker run --rm -d --name db-setup-it -e DB_PASSWORD=it -p 127.0.0.1:55432:5432 postgres:16-alpine
DB_SETUP_IT_ADMIN_URL=postgres://postgres:it@127.0.0.1:55432/postgres npm run test:db-setup
```

**The integration tests retain their temporary databases.** Each test creates its own database named `db_setup_it_<8 hex characters>`, and the tests **never delete any database automatically**. At the end of the run they print the list of databases they created, with a ready-made `DROP DATABASE` statement for each. Deleting them is a deliberate manual decision: check that you are connected to the same **test** server first. **Never run those statements against a production database.** For a throwaway container, removing the container (`docker rm -f db-setup-it`) also discards its databases.

## Environment variables

See `.env.example` for the full list with comments.

| Variable | Required | Purpose |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | yes | Reporting database |
| `KAFKA_BROKERS` | yes | Comma-separated broker list |
| `KAFKA_TOPICS` | yes | Comma-separated topics to consume |
| `KAFKA_CLIENT_ID`, `KAFKA_CONSUMER_GROUP_ID` | no | Kafka client and consumer group names |
| `MIDDLEWARE_SERVICE_BASE_URL` | yes for names and content sync | Gateway base URL, ending with `/`. Empty turns the content sync off |
| `EXTERNAL_API_ENDPOINT`, `EXTERNAL_API_TIMEOUT` | no | Content search path and timeout (ms) |
| `CONTENT_BASE_URL`, `ASSESSMENT_BASE_URL` | no | Base URLs for course and question set hierarchy calls |
| `CONTENT_LEVEL_MAPPING` | no | JSON mapping of channel or framework to the four content fields for Level1-Level4; default = SCP mapping |
| `CRON_SCHEDULE` | no | Daily content sync schedule (default `0 12 * * *`) |
| `CRON_USE_CURRENT_DATE`, `CRON_CUSTOM_DATE`, `CRON_ENABLE_DETAILED_LOGGING`, `CRON_LOG_API_RESPONSES`, `GRAPH_EVENTS_LOG_SKIPPED` | no | Content sync and logging options |
| `DB_SETUP_DUMP_PATH`, `DB_SETUP_DUMP_FORMAT`, `DB_SETUP_LOCK_TIMEOUT_SECONDS` | no | `db:setup` overrides |

## One-off data migration scripts

`shiksha-migration/` holds standalone Node scripts for copying existing data from the source services' databases into the reporting database (attendance, cohort members, registrations, events, surveys, projects). They are run by hand, once, when moving an existing installation onto this service. See `shiksha-migration/sample_env` for their settings and `shiksha-migration/package.json` for the commands. They are not part of the service build or the Docker image.

## Tests
```bash
npm test                 # all unit tests, including src/reports.fixes.spec.ts and the db:setup tests
npm run test:db-setup    # db:setup tests only
```
