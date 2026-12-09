<?php

declare(strict_types=1);

namespace App\Tenants\Console\Commands;

use App\Tenants\Support\TenantDomain;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * `tenants:check-domain` — reports whether the configured workspace suffix can
 * be resolved by tenants outside this machine.
 *
 * `sasapp` is a local demo suffix: it only works where Acrylic (or a hosts
 * entry) maps it to this server. Production needs a real domain with wildcard
 * DNS (`*.app.example.com`) and a matching wildcard certificate. The command
 * exits non-zero in production when the configured suffix is local-only, so it
 * can gate a deployment, and can optionally probe DNS for a random host.
 *
 * @see docs/architecture/03-multi-tenancy.md
 */
class CheckTenantDomainCommand extends Command
{
    protected $signature = 'tenants:check-domain
        {--check-dns : Query DNS for a random workspace host}
        {--json : Print the result as JSON}';

    protected $description = 'Report whether tenant workspace hosts are publicly resolvable';

    public function handle(): int
    {
        $suffix = TenantDomain::suffix();
        $centralDomains = array_values(array_filter(array_map(
            static fn (mixed $domain): string => trim((string) $domain),
            (array) config('tenancy.central_domains', []),
        )));
        $central = $centralDomains[0] ?? '';
        $demo = TenantDomain::isDemo($suffix);
        $production = app()->isProduction();
        $failed = $production && $demo;

        $probe = 'probe-'.Str::lower(Str::random(8)).'.'.$suffix;
        $dns = null;

        if ($this->option('check-dns') && TenantDomain::isValid($suffix)) {
            $dns = @checkdnsrr($probe, 'A') || @checkdnsrr($probe, 'AAAA');
            $failed = $failed || ! $dns;
        }

        if ($this->option('json')) {
            $this->line((string) json_encode([
                'environment' => app()->environment(),
                'suffix' => $suffix,
                'central_domain' => $central,
                'local_only' => $demo,
                'production' => $production,
                'dns_probe' => $dns === null ? null : [
                    'host' => $probe,
                    'resolves' => $dns,
                ],
                'ok' => ! $failed,
            ], JSON_UNESCAPED_SLASHES));

            return $failed ? self::FAILURE : self::SUCCESS;
        }

        $this->line('Tenant domain check');
        $this->line('  Environment:   '.app()->environment());
        $this->line('  Suffix:        '.($suffix !== '' ? $suffix : '(empty)'));
        $this->line('  Central host:  '.($central !== '' ? $central : '(not configured)'));
        $this->line('  Local only:    '.($demo ? 'yes' : 'no'));

        if ($dns !== null) {
            $this->line('  DNS probe:     '.$probe.' => '.($dns ? 'resolves' : 'does not resolve'));
        }

        if ($demo) {
            $this->newLine();
            $this->warn('This suffix is local-only. Tenant hosts resolve only on machines with an Acrylic/hosts wildcard.');
        }

        if ($production && $demo) {
            $this->newLine();
            $this->error('Production is using a local-only tenant suffix, so external tenants cannot open their workspace.');
            $this->line('Set TENANT_DOMAIN_SUFFIX to a real domain you control, configure wildcard DNS, then rebase the stored domains.');
        }

        $host = $central !== '' ? $central : 'app.example.com';
        $wildcard = '*.'.($suffix !== '' ? $suffix : 'app.example.com');
        $publicHost = $demo ? 'app.<your-domain>' : $host;
        $publicWildcard = $demo ? '*.app.<your-domain>' : $wildcard;

        $this->newLine();
        $this->line('Production DNS:');
        $this->line('  A    '.$publicHost.'   <server-ip>');
        $this->line('  A    '.$publicWildcard.'   <server-ip>');
        $this->line('  TLS  '.$publicHost.' and '.$publicWildcard);

        $this->newLine();
        $this->line('Local resolver (AcrylicHosts.txt; hosts files do not support wildcards):');
        $this->line('  127.0.0.1 '.$host);
        $this->line('  127.0.0.1 '.$wildcard);

        $this->newLine();
        $this->line('Apache: ServerAlias '.$wildcard);
        $this->line('Nginx:  server_name '.$host.' '.$wildcard.';');

        $this->newLine();
        $this->line('To switch to a real domain:');
        $this->line('  1. Set APP_URL=https://app.<your-domain> and TENANT_DOMAIN_SUFFIX=app.<your-domain> in .env.');
        $this->line('  2. Add the DNS records above and a matching certificate.');
        $this->line('  3. Run: php artisan tenants:rebase-domains '.$suffix.' app.<your-domain> --dry-run');
        $this->line('  4. Run the same command without --dry-run.');

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
