<?php

declare(strict_types=1);

namespace Tests\Feature\Tenant;

use Tests\TestCase;

class CheckTenantDomainCommandTest extends TestCase
{
    public function test_reports_a_local_only_suffix_without_failing_outside_production(): void
    {
        config(['tenancy.tenant_domain_suffix' => 'sasapp']);

        $this->artisan('tenants:check-domain')
            ->expectsOutputToContain('local-only')
            ->assertExitCode(0);
    }

    public function test_accepts_a_public_suffix(): void
    {
        config([
            'tenancy.central_domains' => ['app.example.com'],
            'tenancy.tenant_domain_suffix' => 'app.example.com',
        ]);

        $this->artisan('tenants:check-domain')
            ->expectsOutputToContain('Local only:    no')
            ->assertExitCode(0);
    }

    public function test_fails_in_production_with_a_local_only_suffix(): void
    {
        $this->app['env'] = 'production';
        config(['tenancy.tenant_domain_suffix' => 'sasapp']);

        $this->artisan('tenants:check-domain')
            ->expectsOutputToContain('Production is using a local-only tenant suffix')
            ->assertExitCode(1);
    }

    public function test_json_output_includes_the_suffix_and_status(): void
    {
        config(['tenancy.tenant_domain_suffix' => 'app.example.com']);

        $this->artisan('tenants:check-domain', ['--json' => true])
            ->expectsOutputToContain('"suffix":"app.example.com"')
            ->assertExitCode(0);
    }
}
