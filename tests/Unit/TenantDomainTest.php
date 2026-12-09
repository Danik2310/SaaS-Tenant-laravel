<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Tenants\Support\TenantDomain;
use Tests\TestCase;

class TenantDomainTest extends TestCase
{
    public function test_normalizes_urls_wildcards_and_trailing_dots(): void
    {
        $this->assertSame('example.com', TenantDomain::normalize('https://example.com/path'));
        $this->assertSame('app.example.com', TenantDomain::normalize('*.app.example.com'));
        $this->assertSame('app.example.com', TenantDomain::normalize('.app.example.com.'));
        $this->assertSame('app.example.com', TenantDomain::normalize('  APP.Example.COM.  '));
        $this->assertSame('', TenantDomain::normalize('   '));
    }

    public function test_reads_the_configured_suffix(): void
    {
        config(['tenancy.tenant_domain_suffix' => 'App.Example.com.']);

        $this->assertSame('app.example.com', TenantDomain::suffix());
    }

    public function test_builds_workspace_hosts(): void
    {
        config(['tenancy.tenant_domain_suffix' => 'app.example.com']);

        $this->assertSame('acme.app.example.com', TenantDomain::hostFor('acme'));
        $this->assertSame('acme.app.example.com', TenantDomain::hostFor(' ACME. '));
        $this->assertSame('app.example.com', TenantDomain::hostFor(''));
    }

    public function test_flags_local_only_suffixes(): void
    {
        $this->assertTrue(TenantDomain::isDemo('sasapp'));
        $this->assertTrue(TenantDomain::isDemo('localhost'));
        $this->assertTrue(TenantDomain::isDemo('127.0.0.1'));
        $this->assertTrue(TenantDomain::isDemo('app.local'));
        $this->assertTrue(TenantDomain::isDemo('app.test'));
        $this->assertTrue(TenantDomain::isDemo('app.example'));
        $this->assertTrue(TenantDomain::isDemo(''));
    }

    public function test_accepts_public_suffixes(): void
    {
        $this->assertFalse(TenantDomain::isDemo('app.example.com'));
        $this->assertFalse(TenantDomain::isDemo('127.0.0.1.nip.io'));
        $this->assertFalse(TenantDomain::isDemo('tenants.shoppingli.com'));
        $this->assertTrue(TenantDomain::isPubliclyResolvable('app.example.com'));
    }

    public function test_validates_dns_suffixes(): void
    {
        $this->assertTrue(TenantDomain::isValid('app.example.com'));
        $this->assertTrue(TenantDomain::isValid('sasapp'));
        $this->assertTrue(TenantDomain::isValid('127.0.0.1'));

        $this->assertFalse(TenantDomain::isValid(''));
        $this->assertFalse(TenantDomain::isValid('app_example.com'));
        $this->assertFalse(TenantDomain::isValid('app..example.com'));
        $this->assertFalse(TenantDomain::isValid('-app.example.com'));
        $this->assertFalse(TenantDomain::isValid('app.example.com:8000'));
    }
}
