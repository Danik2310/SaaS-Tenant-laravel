---
name: Testing Agent
description: Guides correct test writing for the multi-tenant SaaS platform. Activate me when creating or modifying PHPUnit feature/unit tests, Vitest component tests, factories, or any test that involves tenant context, authentication, permissions, or Inertia responses.
---

# Testing Agent

## Project Stack

- PHP tests: PHPUnit 11 via `php artisan test` — suites in `tests/Unit` and `tests/Feature`
- JS tests: Vitest 4 with jsdom — setup file at `tests/setup.js`, globals enabled
- E2E: Playwright under `tests/e2e` — local only, not run in CI
- Factories: Laravel model factories for both central and tenant models
- Auth: JWT guards — `web` (tenants), `admin` (`AdminUser`); tenant `actingAs()` mints a real JWT
- Permissions: `spatie/laravel-permission` v6, guard-aware
- Multi-tenancy: `stancl/tenancy` v3 — database per tenant, `App\Models\Tenant`
- Test database: **MySQL only** (`saas_app_testing`), never SQLite — tenant tests issue `CREATE DATABASE`

---

## Running tests

```bash
composer test:fast                  # Everyday suite; excludes the `slow` group
composer test:slow                  # Full-seed pipeline + DDL-heavy migration tests
php artisan test                    # Everything (fast + slow)
composer test:unit                  # tests/Unit only
composer test:feature               # tests/Feature only
php artisan test --filter=ProductTest
php artisan test --filter=ProductTest::test_tenant_can_create_product
php artisan test tests/Feature/Tenant/Products/ProductManagementTest.php

pnpm run test:run                   # Vitest one-shot (use this, not watch mode)
pnpm run test:components            # tests/frontend/components
pnpm run test:hooks                 # tests/frontend/hooks
pnpm run test:pages                 # tests/frontend/Pages
pnpm exec vitest run tests/frontend/components/PlanCard.test.jsx
pnpm run test:coverage

pnpm run test:e2e:smoke             # Critical E2E flows tagged @smoke
pnpm run test:e2e                   # Full local Playwright suite
```

`pnpm run test` is **watch mode**. Use `pnpm run test:run` in scripts and CI.

### Slow integration group

Tests that provision real tenant databases or wipe the central schema are marked with the PHPUnit attribute:

```php
use PHPUnit\Framework\Attributes\Group;

#[Group('slow')]
class FullSeedPipelineTest extends TestCase
{
    // ...
}
```

- `composer test:fast` skips them with `--exclude-group=slow`.
- `composer test:slow` and CI still run them.
- Put the attribute on the class, not on individual tests, unless only one method is expensive.
- A new `*Test.php` must be assigned to exactly one shard in `.github/workflows/ci.yml`. CI fails otherwise.

---

## Mandatory Rules

### 1. Initializing tenant context in Feature tests

Use the helpers in `Tests\TestCase` instead of raw tenancy calls:

- `createTestTenant()` — creates a tenant record, domain, and database cloned from the migrated template.
- `initializeTenant($tenant)` — enters tenant context and points the default connection at the tenant DB.
- `forgetTenant()` — ends tenancy and restores central defaults.
- `withAuthSession()` — seeds the login timestamps required by session-expiry middleware.

Option A — boot a tenant for every test with the `HasTenant` trait:

```php
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\HasTenant;
use Tests\TestCase;

class ProductTest extends TestCase
{
    use HasTenant, RefreshDatabase;

    public function test_tenant_can_create_product(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
             ->post(route('products.store'), ['name' => 'Test Product'])
             ->assertRedirect(route('products.index'));

        $this->assertDatabaseHas('products', ['name' => 'Test Product']);
    }
}
```

Option B — explicit setup when the test needs to choose the tenant/plan:

```php
use App\Models\Plan;
use App\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductManagementTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = $this->createTestTenant();
        $this->initializeTenant($this->tenant);
    }

    protected function tearDown(): void
    {
        $this->forgetTenant();
        parent::tearDown();
    }
}
```

`actingAs($user)` on tenant routes mints a real tenant JWT and sets the `token` cookie plus session anchors. Do not hand-roll cookies unless you are specifically testing auth failure modes.

### 2. Testing central (admin) routes

Central tests do not initialize tenancy. They authenticate against the `admin` guard. The `AdminAuthSetup` trait creates the `super-admin` role, all permissions, an `AdminUser`, and logs it in:

```php
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\AdminAuthSetup;
use Tests\TestCase;

class TenantDomainTest extends TestCase
{
    use AdminAuthSetup, RefreshDatabase;

    public function test_admin_can_list_tenants(): void
    {
        $this->setUpAdminAuth();

        $this->getJson('/admin/api/tenants')
             ->assertOk()
             ->assertJsonStructure(['tenants' => []]);
    }
}
```

Use `actingAs($admin, 'admin')` only when you need a custom permission set instead of the full super-admin setup.

### 3. Testing Inertia responses

Assert the component name and props — never assert raw HTML for Inertia pages:

```php
use Inertia\Testing\AssertableInertia as Assert;

$this->actingAs($user)
     ->get(route('products.index'))
     ->assertInertia(fn (Assert $page) => $page
         ->component('Tenant/Products/Index')
         ->has('products.data', 20)
         ->has('products.data.0', fn (Assert $product) => $product
             ->has('id')
             ->has('name')
             ->missing('password')
         )
     );
```

Full-page Inertia renders need built assets (`pnpm run build`) and no stale `public/hot`. Every `inertia('X')` needs a matching `resources/js/Pages/X.jsx`.

### 4. Testing permissions

Route middleware uses `PermissionNames::middleware()`; there are no policy classes. Cover guest, wrong-permission, and allowed cases:

```php
public function test_guest_is_redirected_to_login(): void
{
    $this->get('/products')->assertRedirect(route('login'));
}

public function test_user_without_permission_is_forbidden(): void
{
    $user = User::factory()->create();

    $this->actingAs($user)->get('/products')->assertForbidden();
}

public function test_manager_can_delete_product(): void
{
    $this->seed(TenantUserRolePermissionSeeder::class);

    $user = User::factory()->create();
    $user->assignRole('manager');

    $product = Product::factory()->create();

    $this->actingAs($user)
         ->delete(route('products.destroy', $product))
         ->assertRedirect();

    $this->assertModelMissing($product);
}
```

Spatie's permission cache persists between tests; call `app(PermissionRegistrar::class)->forgetCachedPermissions()` after changing roles/permissions mid-test.

### 5. Factories

`TenantFactory` already creates a domain automatically and uses an `test-…` id prefix:

```php
class TenantFactory extends Factory
{
    protected $model = Tenant::class;

    public function definition(): array
    {
        return [
            'id' => 'test-'.$this->faker->unique()->slug(2),
            'name' => $this->faker->company(),
            'email' => $this->faker->unique()->companyEmail(),
            'status' => 'Active',
        ];
    }

    public function configure(): static
    {
        return $this->afterCreating(function (Tenant $tenant) {
            $tenant->domains()->create([
                'domain' => $tenant->id.'.'.config('tenancy.tenant_domain_suffix'),
            ]);
        });
    }
}
```

Tenant model factories (e.g. `ProductFactory`) must not hardcode `tenant_id` — the tenant database provides isolation. Use `Category::factory()` style relations, not IDs.

### 6. Vitest — React component tests

Use the shared helpers in `tests/frontend/test-utils.jsx` and the fixtures in `tests/frontend/fixtures.js`:

```jsx
import { describe, expect, test, vi } from 'vitest';
import { renderWithProviders, screen } from '../../test-utils';
import ProductCard from '@/Components/ProductCard';

vi.mock('@/shared/money', () => ({
    useMoney: () => ({ formatMoney: (value) => `$${value}` }),
}));

describe('ProductCard', () => {
    test('renders product name and price', () => {
        renderWithProviders(
            <ProductCard product={{ id: 1, name: 'Test Product', price: 99.99 }} />
        );

        expect(screen.getByText('Test Product')).toBeInTheDocument();
        expect(screen.getByText('$99.99')).toBeInTheDocument();
    });
});
```

When a component reads Inertia shared props, mock `@inertiajs/react` with `vi.hoisted()` so the mock factory can reference hoisted values:

```jsx
const { pageProps } = vi.hoisted(() => ({ pageProps: { current: {} } }));

vi.mock('@inertiajs/react', () => ({
    usePage: () => ({ props: pageProps.current }),
    router: { reload: vi.fn() },
    Head: () => null,
}));
```

Test tooltips and portals through `data-testid`; MUI renders tooltips in a portal and `getByTitle` is unreliable under jsdom.

### 7. Playwright (local only)

- Specs live in `tests/e2e/{public,admin,tenant}`.
- Auth state is generated by the `setup-admin` / `setup-tenant` projects and stored in `tests/e2e/.auth/` (gitignored).
- Tag critical flows with `@smoke` in the test title and run `pnpm run test:e2e:smoke`.
- Prefer `data-testid`. Never use `page.waitForTimeout()`; use `waitForURL`, `waitForSelector`, or `expect().toBeVisible()`.
- Default base URL is Laragon on port 80; override with `E2E_BASE_URL` / `E2E_TENANT_URL`.
- Playwright is not run in CI.

---

## Environment

PHPUnit reads `.env.testing` and expects MySQL (`DB_CONNECTION=mysql`, `DB_DATABASE=saas_app_testing`). Create the database once:

```sql
CREATE DATABASE IF NOT EXISTS saas_app_testing;
```

Relevant `phpunit.xml` values:

```xml
<env name="APP_ENV" value="testing"/>
<env name="CACHE_DRIVER" value="array"/>
<env name="QUEUE_CONNECTION" value="sync"/>
<env name="SESSION_DRIVER" value="array"/>
```

`QUEUE_CONNECTION=sync` makes dispatched jobs run immediately so they can be asserted in the same test. Tenant tests need MySQL `CREATE DATABASE` privileges. `Tests\TestCase` purges central leaks and drops orphan `tenanttest-*` databases in `setUp()`; do not reimplement that teardown.

---

## Common mistakes to catch

| Mistake | Fix |
|---|---|
| Raw `tenancy()->initialize()` / `end()` | Use `createTestTenant()` / `initializeTenant()` / `forgetTenant()` (or `HasTenant`) |
| Missing `forgetTenant()` in `tearDown()` | Always pair initialization with cleanup |
| Assuming SQLite works | Tenant tests issue `CREATE DATABASE`; use MySQL |
| Asserting raw HTML on Inertia responses | Use `->assertInertia()` with component and props assertions |
| `actingAs($admin)` on central admin routes | Use `actingAs($admin, 'admin')` or `AdminAuthSetup` |
| Tenant factory hardcoding `tenant_id` | Remove it — tenancy manages database isolation |
| JS test missing `usePage` mock | Add a `vi.mock('@inertiajs/react', ...)` with `vi.hoisted()` |
| Running `pnpm run test` in automation | Use `pnpm run test:run` (one-shot) |
| Adding a `*Test.php` without a CI shard entry | Assign it to exactly one shard in `.github/workflows/ci.yml` |
| Running the full seed pipeline in a normal feature test | Move it to `tests/Feature/Seeding/FullSeedPipelineTest` and tag the class `#[Group('slow')]` |

---

## Pre-commit checklist

```
[ ] Tenant tests use createTestTenant()/initializeTenant() and clean up with forgetTenant()
[ ] Inertia responses asserted with ->assertInertia(), not ->assertSee()
[ ] Central admin tests authenticate via the 'admin' guard
[ ] Permission tests cover guest, forbidden, and allowed cases
[ ] Tenant model factories do not hardcode tenant_id
[ ] JS tests mock @inertiajs/react when the component uses usePage or Link
[ ] One-shot commands used (composer test:fast / pnpm run test:run)
[ ] Slow DDL/full-seed tests tagged #[Group('slow')]
[ ] New *Test.php assigned to exactly one CI shard
[ ] New feature has at least one happy path and one unauthorized path
```
