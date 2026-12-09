<?php

declare(strict_types=1);

namespace App\Tenants;

use App\Shared\Contracts\TenantCurrencyResolverInterface;
use App\Shared\Contracts\TenantLifecycleInterface;
use App\Tenants\Builders\TenantBuilder;
use App\Tenants\Console\Commands\CheckTenantDomainCommand;
use App\Tenants\Console\Commands\CollectTenantMetricsCommand;
use App\Tenants\Console\Commands\ExpireTrialsCommand;
use App\Tenants\Console\Commands\PruneOrphanTenantsCommand;
use App\Tenants\Console\Commands\RebaseTenantDomainsCommand;
use App\Tenants\Contracts\DatabaseServiceInterface;
use App\Tenants\Contracts\TenantBuilderInterface;
use App\Tenants\Contracts\TenantManagerInterface;
use App\Tenants\Contracts\TenantRepositoryInterface;
use App\Tenants\Decorators\CachedTenantRepository;
use App\Tenants\Repositories\TenantRepository;
use App\Tenants\Services\DatabaseService;
use App\Tenants\States\TenantLifecycle;
use App\Tenants\Support\TenantCurrencyResolver;
use App\Tenants\Support\TenantDomain;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;

/**
 * Tenants module provider — container bindings for tenant lifecycle services.
 *
 * Flow (`register()`):
 *  1. {@see TenantManagerInterface} → {@see TenantManager} (singleton — the
 *     façade for provisioning and lifecycle operations).
 *  2. {@see TenantRepositoryInterface} → {@see CachedTenantRepository} wrapping
 *     {@see TenantRepository} (decorator, singleton).
 *  3. {@see TenantBuilderInterface} → {@see TenantBuilder} (bind, not singleton:
 *     the builder is stateful per provision call).
 *  4. {@see DatabaseServiceInterface} → {@see DatabaseService} (bind).
 *
 * `boot()` warns when production still uses a local-only suffix and registers
 * the module's console commands.
 */
class TenantServiceProvider extends ServiceProvider
{
    /** Avoid repeating the same critical log on every request in a worker. */
    private static bool $domainWarningLogged = false;

    public function register(): void
    {
        $this->app->singleton(TenantManagerInterface::class, TenantManager::class);

        $this->app->singleton(TenantRepositoryInterface::class, function () {
            return new CachedTenantRepository(app(TenantRepository::class));
        });

        $this->app->bind(TenantBuilderInterface::class, TenantBuilder::class);
        $this->app->bind(DatabaseServiceInterface::class, DatabaseService::class);
        $this->app->singleton(TenantLifecycleInterface::class, TenantLifecycle::class);
        $this->app->singleton(TenantCurrencyResolverInterface::class, TenantCurrencyResolver::class);
    }

    public function boot(): void
    {
        if (! self::$domainWarningLogged && $this->app->isProduction() && TenantDomain::isDemo()) {
            self::$domainWarningLogged = true;

            Log::critical('Tenant workspace suffix is local-only; external tenants cannot resolve their workspace.', [
                'suffix' => TenantDomain::suffix(),
            ]);
        }

        $this->commands([
            CheckTenantDomainCommand::class,
            CollectTenantMetricsCommand::class,
            ExpireTrialsCommand::class,
            PruneOrphanTenantsCommand::class,
            RebaseTenantDomainsCommand::class,
        ]);
    }
}
