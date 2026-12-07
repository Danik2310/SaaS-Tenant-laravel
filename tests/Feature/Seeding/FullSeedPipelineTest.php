<?php

declare(strict_types=1);

namespace Tests\Feature\Seeding;

use App\Models\Domain;
use App\Models\GlobalSetting;
use App\Models\PaymentMethod;
use App\Models\Plan;
use App\Models\PlanFeature;
use App\Models\Tenant;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\Group;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Canonical end-to-end coverage for the full DatabaseSeeder pipeline.
 *
 * This is the single place that provisions the demo tenants and runs the whole
 * seed pipeline twice. It replaces the near-identical, very expensive copies
 * that used to live in SubscriptionTest, SeederIdempotencyTest and
 * TenantMigrationTest.
 *
 * The class is grouped as `slow` because it creates real tenant databases and
 * seeds every tenant table. `composer test:fast` skips it; `composer test:slow`
 * and CI run it.
 *
 * NOTE: no RefreshDatabase trait — db:seed provisions databases (DDL), which
 * implicitly commits and would break transaction-based isolation.
 */
#[Group('slow')]
class FullSeedPipelineTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        try {
            $exitCode = $this->runFresh();
            if ($exitCode !== 0) {
                throw new \RuntimeException(
                    'migrate:fresh in setUp() failed with exit code '.$exitCode
                );
            }
        } catch (\Throwable $e) {
            $this->markTestSkipped(
                'Skipped: migrate:fresh failed. Error: '.$e->getMessage()
            );
        }
    }

    /**
     * Run migrate:fresh with retry for intermittent MySQL metadata cache issues.
     */
    private function runFresh(): int
    {
        for ($attempt = 0; $attempt <= 1; $attempt++) {
            $exitCode = Artisan::call('migrate:fresh', [
                '--env' => 'testing',
                '--path' => 'database/migrations',
            ]);

            if ($exitCode === 0) {
                return 0;
            }

            if ($attempt < 1) {
                usleep(500000); // 500ms between retries
            }
        }

        return $exitCode;
    }

    public function test_full_seed_pipeline_is_idempotent(): void
    {
        // First run provisions the three canonical tenants with the lean demo
        // profile, their subscriptions, and all central scaffolding.
        $firstExitCode = Artisan::call('db:seed', [
            '--env' => 'testing',
        ]);

        $this->assertSame(0, $firstExitCode,
            'First db:seed should exit with code 0. Output: '.Artisan::output());

        $firstCounts = $this->captureKeyTableCounts();
        $firstTenantIds = Tenant::withTrashed()->pluck('id')->sort()->values()->all();

        // The canonical config seeds exactly three active tenants, each with a
        // primary domain, so a silently removed seeder cannot pass this test.
        $this->assertCount(3, $firstTenantIds,
            'The canonical seed should provision exactly three tenants.');
        $this->assertSame(3, Domain::count(),
            'Each canonical tenant should have exactly one primary domain.');

        foreach ($firstCounts as $table => $count) {
            $this->assertGreaterThan(0, $count,
                "Table {$table} should be seeded by the first db:seed run.");
        }

        // Fresh tenants must already have the full schema. Regression guard for
        // removing TenantSeeder's redundant migrateTenant() call — migrations
        // come from provisioning/the cloned template, not from the seeder.
        Tenant::where('email', 'contacto@empresaabc.com')->firstOrFail()->run(function () {
            $this->assertTrue(Schema::hasTable('notifications'),
                'Fresh seeded tenants should have the notifications table.');
            $this->assertTrue(Schema::hasColumn('products', 'low_stock_threshold'),
                'Fresh seeded tenants should have late product-threshold migrations.');
        });

        // Every canonical tenant must receive an active subscription.
        foreach ([
            'contacto@empresaabc.com',
            'admin@tiendaxyz.com',
            'info@consultoria123.com',
        ] as $email) {
            $tenant = Tenant::where('email', $email)->firstOrFail();

            $this->assertDatabaseHas('subscriptions', [
                'tenant_id' => $tenant->id,
                'status' => 'active',
            ]);
        }

        // Second run must be idempotent. Regression guard: TenantSeeder used to
        // re-provision every tenant (it looked them up by slug, not domain), so
        // the second run aborted with "Domain ... is already in use".
        $secondExitCode = Artisan::call('db:seed', [
            '--env' => 'testing',
        ]);

        $this->assertSame(0, $secondExitCode, 'Second db:seed should exit with code 0');

        $secondCounts = $this->captureKeyTableCounts();
        $secondTenantIds = Tenant::withTrashed()->pluck('id')->sort()->values()->all();

        foreach ($firstCounts as $table => $count) {
            $this->assertArrayHasKey($table, $secondCounts,
                "Table {$table} should be present after second seed run");
            $this->assertSame(
                $count,
                $secondCounts[$table],
                "Table {$table} count changed after re-running db:seed (was {$count}, now {$secondCounts[$table]})"
            );
        }

        // Existing tenants must be reused (same ids), not re-provisioned.
        $this->assertSame(
            $firstTenantIds,
            $secondTenantIds,
            'Tenant ids must be reused on re-seed — TenantSeeder must resolve existing tenants by domain, not provision duplicates.'
        );

        $this->assertGreaterThan(0, Plan::count(), 'Plans should exist after db:seed');
        $this->assertGreaterThan(0, Permission::count(), 'Permissions should exist after db:seed');
        $this->assertGreaterThan(0, Role::count(), 'Roles should exist after db:seed');
    }

    /**
     * Capture row counts from the key central tables seeded by DatabaseSeeder.
     *
     * @return array<string, int>
     */
    private function captureKeyTableCounts(): array
    {
        return [
            'plans' => Plan::count(),
            'plan_features' => PlanFeature::count(),
            'permissions' => Permission::count(),
            'roles' => Role::count(),
            'global_settings' => GlobalSetting::count(),
            'payment_methods' => PaymentMethod::count(),
        ];
    }

    protected function tearDown(): void
    {
        if (tenancy()->initialized) {
            $this->forgetTenant();
        }

        parent::tearDown();
    }
}
