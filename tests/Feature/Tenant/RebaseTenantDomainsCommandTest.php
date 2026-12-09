<?php

declare(strict_types=1);

namespace Tests\Feature\Tenant;

use App\Models\Domain;
use App\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RebaseTenantDomainsCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_rebases_matching_domains_and_preserves_primary_and_custom_domains(): void
    {
        $acme = $this->makeTenant('TEN-000001');
        $beta = $this->makeTenant('TEN-000002');

        Domain::create([
            'tenant_id' => $acme->id,
            'domain' => 'acme.sasapp',
            'is_primary' => true,
        ]);
        Domain::create([
            'tenant_id' => $acme->id,
            'domain' => 'shop.acme.com',
            'is_primary' => false,
        ]);
        Domain::create([
            'tenant_id' => $beta->id,
            'domain' => 'beta.sasapp',
            'is_primary' => true,
        ]);

        $this->artisan('tenants:rebase-domains', [
            'from' => 'sasapp',
            'to' => 'app.example.com',
            '--force' => true,
        ])->assertExitCode(0);

        $this->assertDatabaseHas('domains', [
            'tenant_id' => $acme->id,
            'domain' => 'acme.app.example.com',
            'is_primary' => true,
        ]);
        $this->assertDatabaseHas('domains', [
            'tenant_id' => $acme->id,
            'domain' => 'shop.acme.com',
        ]);
        $this->assertDatabaseHas('domains', [
            'tenant_id' => $beta->id,
            'domain' => 'beta.app.example.com',
            'is_primary' => true,
        ]);
        $this->assertDatabaseMissing('domains', ['domain' => 'acme.sasapp']);
        $this->assertDatabaseMissing('domains', ['domain' => 'beta.sasapp']);
    }

    public function test_dry_run_reports_but_does_not_write(): void
    {
        $tenant = $this->makeTenant('TEN-000001');

        Domain::create([
            'tenant_id' => $tenant->id,
            'domain' => 'acme.sasapp',
            'is_primary' => true,
        ]);

        $this->artisan('tenants:rebase-domains', [
            'from' => 'sasapp',
            'to' => 'app.example.com',
            '--dry-run' => true,
        ])
            ->expectsOutputToContain('Dry run')
            ->assertExitCode(0);

        $this->assertDatabaseHas('domains', ['domain' => 'acme.sasapp']);
        $this->assertDatabaseMissing('domains', ['domain' => 'acme.app.example.com']);
    }

    public function test_aborts_when_a_target_domain_already_exists(): void
    {
        $acme = $this->makeTenant('TEN-000001');
        $other = $this->makeTenant('TEN-000002');

        Domain::create([
            'tenant_id' => $acme->id,
            'domain' => 'acme.sasapp',
            'is_primary' => true,
        ]);
        Domain::create([
            'tenant_id' => $other->id,
            'domain' => 'acme.app.example.com',
            'is_primary' => true,
        ]);

        $this->artisan('tenants:rebase-domains', [
            'from' => 'sasapp',
            'to' => 'app.example.com',
            '--force' => true,
        ])
            ->expectsOutputToContain('already exist')
            ->assertExitCode(1);

        $this->assertDatabaseHas('domains', ['domain' => 'acme.sasapp']);
    }

    public function test_does_nothing_when_no_domains_match(): void
    {
        $tenant = $this->makeTenant('TEN-000001');

        Domain::create([
            'tenant_id' => $tenant->id,
            'domain' => 'acme.example.com',
            'is_primary' => true,
        ]);

        $this->artisan('tenants:rebase-domains', [
            'from' => 'sasapp',
            'to' => 'app.example.com',
            '--force' => true,
        ])
            ->expectsOutputToContain('No domains end with .sasapp')
            ->assertExitCode(0);

        $this->assertDatabaseHas('domains', ['domain' => 'acme.example.com']);
    }

    public function test_rejects_invalid_suffixes(): void
    {
        $this->artisan('tenants:rebase-domains', [
            'from' => 'sasapp',
            'to' => 'bad_domain',
        ])->assertExitCode(2);
    }

    private function makeTenant(string $id): Tenant
    {
        return Tenant::withoutEvents(fn (): Tenant => Tenant::create(['id' => $id]));
    }
}
