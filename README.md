<p align="center">
  <img src="docs/images/logo.svg" alt="ShoppingLi logo" width="96" height="96" />
</p>

<h1 align="center">ShoppingLi</h1>

<p align="center">
  Inventory &amp; product management for your shop.<br />
  Products, warehouses, and stock in one clean workspace.
</p>

<p align="center">
  <a href="https://github.com/Danik2310/SaaS-Tenant-laravel/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Danik2310/SaaS-Tenant-laravel/ci.yml?branch=main&amp;label=CI" /></a>
  <img alt="Laravel 12" src="https://img.shields.io/badge/Laravel-12-FF2D20?logo=laravel&amp;logoColor=white" />
  <img alt="PHP 8.3" src="https://img.shields.io/badge/PHP-8.3-777BB4?logo=php&amp;logoColor=white" />
  <img alt="React 18" src="https://img.shields.io/badge/React-18-149ECA?logo=react&amp;logoColor=white" />
  <img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&amp;logoColor=white" />
  <img alt="MySQL 8" src="https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&amp;logoColor=white" />
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#testing">Testing</a> ·
  <a href="#documentation">Documentation</a>
</p>

## Overview

ShoppingLi is a multi-tenant SaaS platform built as a modular monolith. It gives each business its own isolated workspace for catalog and inventory operations, while a central admin panel manages tenants, plans, billing, and platform operations.

**Two surfaces, one codebase:**

- **Central admin** — tenant lifecycle, staff, roles/permissions, plans, subscriptions, payment methods, activity logs, exports, and God Mode impersonation.
- **Tenant workspace** — products, categories, warehouses, inventory movements, dashboard metrics, billing/plan settings, notifications, and workspace settings.

**Core capabilities:**

- Database-per-tenant isolation with automatic provisioning and tenant-scoped context.
- Plan-based feature and resource gating (users, storage, warehouses, products).
- JWT-cookie authentication for both tenant and admin guards, with separate secrets.
- Inertia.js SPA experience with React 18 and MUI.
- Real-time-ready stack with Laravel Reverb/Echo and Stripe billing integrations.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Laravel 12, PHP 8.3+ |
| Frontend | React 18, Inertia.js (Laravel adapter v2, React adapter v1.3), Tailwind CSS 3 |
| UI | MUI v7, Material React Table v3, Emotion |
| Charts | Chart.js v4 + react-chartjs-2 |
| Auth & access | JWT (`php-open-source-saver/jwt-auth`) for `web` and `admin` guards, Spatie Laravel Permission v6, Sanctum v4 (tokens/SPA support) |
| Multi-tenancy | `stancl/tenancy` v3 (database-per-tenant) |
| Billing | Laravel Cashier v16, Stripe PHP SDK |
| Build | Vite 6, Laravel Vite Plugin, pnpm |
| Testing | PHPUnit 11, Vitest 4, Playwright |
| API docs | Scribe v5 |

## Architecture

The codebase is organized by business domain, not by technical layer. Cross-module communication should go through `app/Shared/Contracts/`, container bindings, or events; prefer those boundaries when adding new code.

```mermaid
flowchart LR
    U[Browser] --> C[Central host]
    U --> T[Tenant host]

    C --> CA[Admin Inertia app]
    T --> TA[Tenant Inertia app]

    CA --> L[Laravel 12]
    TA --> L

    L --> CD[(Central MySQL)]
    L --> TD[(Tenant MySQL DBs)]

    L --> Q[Queue / Scheduler]
    L --> R[Reverb / Broadcasting]
    L --> S[Stripe]
```

### Module layout

```text
app/
├── Billing/      # Subscriptions, payments, Stripe/webhook flows
├── Plans/        # Plan definitions, limits, feature gating
├── Products/     # Products, categories, warehouses, inventory
├── Tenants/      # Tenant lifecycle, provisioning, state, metrics
├── Shared/       # Contracts, middleware, jobs, support, cross-cutting services
├── Http/         # Tenant auth/profile controllers and admin form requests
├── Models/       # Eloquent models (central + tenant)
└── Onboarding/   # Onboarding flow

resources/js/
├── app.jsx                 # Tenant-facing Inertia entry
├── landlord/app.jsx        # Admin Inertia entry
├── Pages/                  # Inertia pages
├── modules/                # Feature UI
├── Layouts/                # Shared layouts
└── Components/             # Reusable UI components
```

### Design patterns in use

| Pattern | Where it shows up |
|---|---|
| Strategy | Plan/resource behavior and notification behavior |
| Factory | Payment gateway and plan-feature resolution |
| Adapter | Stripe / MercadoPago integrations |
| State | Tenant lifecycle transitions |
| Observer | Tenant and domain-model side effects |
| Command | Reversible admin operations |
| Decorator | Cached tenant repository |
| Template Method | Onboarding flows |
| Builder | Tenant provisioning pipeline |
| Facade-style entry point | Tenant management service |

For the real request flow and tenancy behavior, start with [`docs/architecture/README.md`](docs/architecture/README.md).

## Getting started

### Prerequisites

- PHP 8.3+
- Composer
- Node.js 20+ (recommended for the current Vite/Vitest toolchain)
- pnpm
- MySQL 8.0+

### Install

```bash
# Install dependencies
composer install
pnpm install

# Environment
cp .env.example .env
php artisan key:generate
```

Configure your database and app values in `.env`, then run:

```bash
php artisan migrate
php artisan db:seed

# One-time world catalog (countries/states/cities)
php -d memory_limit=1G artisan world:install

# Refresh cached lookups after the catalog changes
php artisan optimize:clear
```

### Important setup notes

- `php artisan db:seed` expects `QUEUE_CONNECTION=sync` and a taggable cache driver (`array` or `redis`). The default `.env.example` uses `QUEUE_CONNECTION=database` and `CACHE_DRIVER=redis`; adjust local values before seeding if needed.
- `world:install` is separate from `db:seed`. It is safe to re-run and does not overwrite tracked `config/world.php`. Do not add the world seeder to `DatabaseSeeder`.
- The first host in `CENTRAL_DOMAINS` owns canonical route names and should be the host you browse.
- `localhost` and `127.0.0.1` are different cookie hosts. Use the same host as `APP_URL`, and register that exact callback URL for Google OAuth.
- Set `FRONTEND_URL` to the exact frontend origin (scheme + host + port, no trailing slash). In production, CORS fails closed when this is missing.
- Create the MySQL test database once before running PHPUnit:

```sql
CREATE DATABASE IF NOT EXISTS saas_app_testing;
```

### Local development

```bash
# Laravel (:8000) + Vite (:5174) + Reverb (:8080)
# Requires DEV_STACK=true in .env
php artisan serve

# If Laravel is served by Laragon/Nginx/Valet, run frontend/realtime separately
pnpm run dev
php artisan reverb:start
```

Tenant subdomains are resolved by host. The default `TENANT_DOMAIN_SUFFIX=sasapp` is a **local-only demo**: it is not a delegated public TLD and only resolves on this machine through Acrylic/hosts. With `php artisan serve`, tenant sites are reachable at `http://<tenant>.sasapp:8000` after adding the host to your hosts file (or a wildcard resolver such as Acrylic). External tenants cannot resolve `.sasapp`.

For any deployment tenants can reach, use a real domain you control:

- Set `APP_URL=https://app.example.com`, `CENTRAL_DOMAINS=app.example.com`, and `TENANT_DOMAIN_SUFFIX=app.example.com` in `.env`. Tenant hosts become `<slug>.app.example.com`.
- Add DNS `A`/`AAAA` records for `app.example.com` and `*.app.example.com`, plus a TLS certificate covering both.
- Rebase existing rows: `php artisan tenants:rebase-domains sasapp app.example.com --dry-run`, then run the same command without `--dry-run`.
- Verify with `php artisan tenants:check-domain --check-dns`.

`tenants:rebase-domains` only touches domains that end in the old suffix, preserves `is_primary` and custom domains, and aborts on collisions.

## Commands

### Frontend

```bash
pnpm run dev             # Vite dev server (port 5174)
pnpm run build           # Production build
pnpm run test:run        # Vitest one-shot
pnpm exec vitest run     # Vitest one-shot (equivalent)
pnpm run test            # Vitest watch mode
pnpm run test:ui         # Vitest UI
pnpm run test:coverage   # Vitest coverage
```

### Backend

```bash
php artisan serve                 # App server (optionally starts Vite/Reverb with DEV_STACK=true)
php artisan test                  # PHPUnit
php artisan test --filter=Name    # Single test
php artisan tenants:migrate       # Migrate all tenant DBs
php artisan tenants:rollback      # Roll back tenant migrations
php artisan optimize:clear        # Clear caches
php artisan optimize              # Rebuild optimized cache
php artisan scribe:generate       # Regenerate API docs
```

### Quality

```bash
./vendor/bin/pint                 # Fix PHP style
./vendor/bin/pint --test          # Check PHP style
php scripts/check-doc-anchors.php # Validate doc anchors
composer audit --locked           # PHP dependency audit
pnpm audit --audit-level=high     # JS dependency audit
```

## Testing

The project uses MySQL for automated tests. PHPUnit reads `.env.testing` and expects a `saas_app_testing` database.

```bash
# Backend (PHPUnit)
composer test:fast                  # Everyday suite; skips the slow integration group
composer test:slow                  # Full-seed pipeline + DDL-heavy migration tests
php artisan test                    # Entire PHP suite (fast + slow)
composer test:unit                  # tests/Unit only
composer test:feature               # tests/Feature only
php artisan test --filter=SubscriptionPaymentTest              # One class
php artisan test tests/Feature/Admin/TenantLifecycleTest.php   # One file

# Frontend (Vitest)
pnpm run test:run                   # All component, hook, layout, and page tests
pnpm run test:components            # tests/frontend/components
pnpm run test:hooks                 # tests/frontend/hooks
pnpm run test:pages                 # tests/frontend/Pages
pnpm exec vitest run tests/frontend/Pages/Tenant/Dashboard.test.jsx

# End-to-end (local Playwright)
pnpm run test:e2e:smoke             # Critical login, admin, and tenant flows
pnpm run test:e2e                   # Full local E2E suite
pnpm run test:e2e -- --project=public
pnpm run test:e2e -- --project=admin
pnpm run test:e2e -- --project=tenant
```

| Layer | Location | Covers |
|---|---|---|
| PHP unit | `tests/Unit` | Billing adapters and factories, model helpers, shared utilities |
| PHP feature | `tests/Feature` | Tenancy isolation, auth/JWT, permissions, billing, plans, seeders, admin and tenant endpoints, Inertia rendering |
| Slow integration | `tests/Feature/Seeding`, `TenantMigrationTest`, `MigrationUpDownTest` | Full `db:seed` pipeline, tenant provisioning/migrations/rollback, schema parity |
| React | `tests/frontend` | Shared components, hooks, layouts, and Inertia pages |
| E2E | `tests/e2e` | Login, tenant management, tenant dashboard, and payment-card flow |

Tests marked `#[Group('slow')]` run in CI and with `composer test:slow`, but are skipped by `composer test:fast` so day-to-day feedback stays quick.

**Testing notes:**

- Vitest excludes `tests/e2e/**`; Playwright runs those specs. `pnpm run test` is watch mode — use `pnpm run test:run` for one-shot runs.
- Full-page Inertia PHPUnit tests need built assets (`pnpm run build`) and no stale `public/hot`.
- Playwright is configured for local runs (not CI). It defaults to Laragon on port 80 and can be pointed elsewhere with `E2E_BASE_URL` / `E2E_TENANT_URL`.
- Tenant E2E runs use a tenant subdomain; the checked-in default is `empresaabc`, but you can target another active tenant with `E2E_TENANT_SUBDOMAIN` and `E2E_TENANT_EMAIL`.
- CI shards PHPUnit jobs explicitly; new `*Test.php` files must be assigned to exactly one shard in `.github/workflows/ci.yml`.

## Admin panel

The admin panel is served from the central domain and backed by guard-aware permissions.

| Area | What it covers |
|---|---|
| Overview | Platform stats, charts, and recent tenant activity |
| Tenants | Provisioning, lifecycle actions, plan changes, database/migration tools, resource usage |
| Staff & access | Staff accounts, roles, permissions, profile management |
| Billing | Plans, subscriptions, payment history, payment methods |
| Operations | Global settings, activity logs, exports, God Mode impersonation |

Permissions are granular and route-middleware driven (see `app/Shared/Constants/PermissionNames.php`), covering tenants, staff, roles, permissions, plans, subscriptions, payment methods, settings, activity logs, impersonation, and profile management.

## Multi-tenancy

ShoppingLi uses `stancl/tenancy` with a database-per-tenant model.

- **Central database** stores the tenant registry, domains, admin users, plans, subscriptions, and platform settings.
- **Tenant databases** store workspace data (users, products, inventory, orders, etc.).
- Tenant routes are resolved by domain and initialized with tenancy bootstrappers for database, cache, filesystem, and queue context.

Typical lifecycle:

```text
Trial / Free provisioning -> Active -> Suspended -> Active
                                         \-> Deleted (soft-deleted lifecycle)
```

The seeder pipeline provisions canonical demo tenants (Free, Pro, Enterprise) and fills them with tenant sample data. Tenant seeding runs through the tenancy provisioning flow, so it depends on a synchronous queue and a taggable cache.

## API and integrations

- **Admin API / web routes**: central admin endpoints are protected by the `admin` JWT guard and permission middleware.
- **Tenant app**: primarily Inertia routes under tenant domains, with JWT-cookie auth and plan/permission gating.
- **Webhooks**: Stripe webhooks are handled at `POST /api/v1/webhooks/stripe`.
- **API docs**: generate Scribe docs with `php artisan scribe:generate`.

## Production

Before deploying:

- Set `APP_URL`, `FRONTEND_URL`, `CENTRAL_DOMAINS`, and `TENANT_DOMAIN_SUFFIX` for the real environment. Use a real tenant suffix (for example `app.example.com`) with wildcard DNS and TLS; never ship `sasapp` to a public deployment. Run `php artisan tenants:check-domain --check-dns` and rebase stored domains with `tenants:rebase-domains`.
- Configure separate JWT secrets (`JWT_SECRET` and `JWT_ADMIN_SECRET`) and production database/Redis credentials.
- Configure queue workers, scheduler (`php artisan schedule:run`), and Reverb/broadcast settings as needed.
- Configure Stripe keys/webhook secret when billing is enabled.

Typical deploy steps:

```bash
composer install --no-dev --optimize-autoloader
pnpm install --frozen-lockfile
pnpm run build

php artisan migrate --force
php artisan tenants:migrate --force
php artisan tenants:check-domain --check-dns
php artisan optimize:clear
php artisan optimize
```

## Documentation

- [`docs/architecture/README.md`](docs/architecture/README.md) — architecture index and documentation standard
- [`docs/architecture/03-multi-tenancy.md`](docs/architecture/03-multi-tenancy.md) — tenancy model and bootstrapping
- [`docs/architecture/04-authentication.md`](docs/architecture/04-authentication.md) — JWT guards and cookie transport
- [`docs/architecture/05-permissions-and-plan-gating.md`](docs/architecture/05-permissions-and-plan-gating.md) — permissions and plan limits
- [`docs/security/known-advisories.md`](docs/security/known-advisories.md) — reviewed dependency advisories

Project-specific working rules live in [`.github/copilot-instructions.md`](.github/copilot-instructions.md) and the scoped files in [`.github/instructions/`](.github/instructions/). The repository currently has no `LICENSE` file; add one before treating the code as open-source licensed.

---

Built with Laravel, Inertia, React, and a database-per-tenant architecture.