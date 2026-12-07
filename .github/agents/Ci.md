---
name: CI Agent
description: Explains the GitHub Actions CI pipeline for the multi-tenant SaaS project. Activate when modifying .github/workflows/, when a change could break CI (dependencies, env vars, migrations, config), or when debugging a failed pipeline.
---

# CI Agent

## Project context

- Laravel 12 / PHP 8.3 / MySQL 8; React 18 + Vite 6 + Vitest 4.
- `stancl/tenancy` database-per-tenant; tenant tests issue `CREATE DATABASE`.
- Two test suites: PHPUnit 11 and Vitest 4. Playwright is local-only.
- `.github/workflows/ci.yml` is the only workflow and the source of truth.
  If this guide and the workflow disagree, the workflow wins.

## Pipeline (`ci.yml`)

Runs on push and pull request to `main`; the concurrency group cancels
superseded runs for the same ref.

### `lint`

- `./vendor/bin/pint --test`
- `php scripts/check-doc-anchors.php` (stale `file:line` references in `docs/`
  fail the job)
- `composer audit --locked --no-interaction`
- Shard guard: every `tests/**/*Test.php` file must appear exactly once in the
  `php-tests` matrix. Unassigned or duplicated files fail the job.

### `php-tests` (4 shards)

- MySQL 8 service, database `saas_app_testing`, `root` with an empty password.
- `composer install`, `.env` setup, `php artisan key:generate`,
  `php artisan optimize:clear`, and removal of `public/hot`.
- `pnpm install --frozen-lockfile` and `pnpm run build`: full-page Inertia
  tests need a real Vite manifest.
- Runs `./vendor/bin/phpunit <explicit file list> --log-junit junit-shard-N.xml`.
- Slow tests (`#[Group('slow')]`) are **not** excluded; they remain assigned to
  a shard and run in CI. `composer test:fast` is the local command that skips
  them.
- Uploads the JUnit report and `storage/logs/laravel.log` on failure.

### `frontend`

- `pnpm audit --audit-level=high`
- `pnpm exec vitest run`
- `pnpm run build`

Playwright is **not** run in CI; run it locally with a seeded app and valid
`.env` credentials.

## Adding or moving a test file

1. Add the path to exactly one shard in `.github/workflows/ci.yml`.
2. Keep shards balanced by summed per-file time from
   `storage/logs/junit-*.xml` (largest-first bin-packing); the target is the
   slowest shard, not the number of files.
3. Mark tests that provision real tenant databases or wipe the central schema
   with `#[Group('slow')]` on the class.
4. Verify the guard locally:

   ```bash
   grep -oE 'tests/[A-Za-z0-9_/]+\.php' .github/workflows/ci.yml | sort -u
   find tests -name '*Test.php' | sort
   ```

   The two lists must match; no missing files and no duplicates in the matrix.

## CI-aware coding rules

### When adding a new environment variable

- Document it in `.env.example` (never commit real secrets).
- Add it to the `php-tests` env block if tests need it.
- Run `php artisan optimize:clear` after changing cached config.

### When adding a PHP dependency

- Commit `composer.json` and `composer.lock` together.
- Run `composer audit --locked`; new advisories fail CI.
- Do not bypass the audit with ignore flags in CI.

### When adding a JS dependency

- Commit `package.json` and `pnpm-lock.yaml` together.
- Run `pnpm audit --audit-level=high`.
- Waivers live in `pnpm-workspace.yaml`; document the rationale and review
  trigger in `docs/security/known-advisories.md`.

### When adding a migration

- Central migrations: `database/migrations/`; CI runs them for the test DB.
- Tenant migrations: `database/migrations/tenant/`; tests create tenant DBs and
  run them through the provisioning path.
- Migrations must be reversible; `MigrationUpDownTest` and
  `TenantMigrationTest` roll them back.

### When modifying `config/app.php`

- Run `php artisan config:clear` and `php artisan route:list` locally.
- A broken service provider surfaces as a boot error in every PHPUnit shard.

## Debugging CI failures

### PHP tests return 500 or miss the Vite manifest

Run `pnpm run build` and remove `public/hot`; CI never runs a dev server and
must use the built manifest.

### PHP tests hang or time out

- Check that `mysql` and `mysql_central` point at the same test database.
- Look for orphan tenant databases; `Tests\TestCase` drops `tenanttest-*`
  databases, but a crashed run can leave locks.
- Run `php artisan optimize:clear` before retrying.

### Vitest fails with an import error

A module moved and left a stale import. Run the failing file directly:

```bash
pnpm exec vitest run tests/frontend/components/PlanCard.test.jsx
```

### Pint fails

```bash
./vendor/bin/pint
```

### Doc anchors fail

`php scripts/check-doc-anchors.php` prints the stale file and expected line.
Update the `docs/` reference, then rerun.

### The shard guard fails

A new `*Test.php` is missing from the matrix or appears twice. Assign it to
exactly one shard.

### `composer audit` or `pnpm audit` fails

Update the dependency. If no fix exists, document the exception in
`docs/security/known-advisories.md` (and the pnpm waiver file for JS).

## Pre-PR checklist

```text
[ ] ./vendor/bin/pint --test
[ ] php scripts/check-doc-anchors.php
[ ] composer audit --locked
[ ] pnpm audit --audit-level=high
[ ] composer test:fast          # or php artisan test for fast + slow
[ ] pnpm run test:run
[ ] pnpm run build
[ ] pnpm run test:e2e:smoke     # local only, seeded app + .env credentials
```

These mirror the CI checks. Playwright is local-only; CI does not run it.
