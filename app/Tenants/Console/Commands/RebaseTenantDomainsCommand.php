<?php

declare(strict_types=1);

namespace App\Tenants\Console\Commands;

use App\Models\Domain;
use App\Tenants\Support\TenantDomain;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * `tenants:rebase-domains` — moves tenant domains from one workspace suffix to
 * another (for example `sasapp` to `app.example.com`).
 *
 * Only domains that end with the old suffix are touched. Custom domains,
 * secondary domains and `is_primary` flags are preserved. The command aborts
 * before writing when a target host already exists or two rows would collide.
 *
 * Run it with `--dry-run` first after changing `TENANT_DOMAIN_SUFFIX`.
 *
 * @see docs/architecture/03-multi-tenancy.md
 */
class RebaseTenantDomainsCommand extends Command
{
    protected $signature = 'tenants:rebase-domains
        {from : Existing suffix without a leading dot (e.g. sasapp)}
        {to : New suffix without a leading dot (e.g. app.example.com)}
        {--dry-run : Show the changes without writing them}
        {--force : Skip the confirmation prompt}';

    protected $description = 'Rebase tenant domains from one workspace suffix to another';

    public function handle(): int
    {
        $from = TenantDomain::normalize((string) $this->argument('from'));
        $to = TenantDomain::normalize((string) $this->argument('to'));

        if (! TenantDomain::isValid($from) || ! TenantDomain::isValid($to)) {
            $this->error('Both suffixes must be valid DNS names (e.g. sasapp, app.example.com).');

            return self::INVALID;
        }

        if ($from === $to) {
            $this->warn('The old and new suffixes are identical; nothing to do.');

            return self::SUCCESS;
        }

        $oldTail = '.'.$from;

        // Fetch a superset and match in PHP so a stored FQDN with a trailing
        // root dot is still migrated.
        $domains = Domain::query()
            ->whereRaw('LOWER(domain) LIKE ?', ['%'.$from.'%'])
            ->orderBy('domain')
            ->get();

        $changes = [];
        $targets = [];

        foreach ($domains as $domain) {
            $host = strtolower(rtrim(trim((string) $domain->domain), '.'));

            if (! str_ends_with($host, $oldTail)) {
                continue;
            }

            $label = substr($host, 0, -strlen($oldTail));

            if ($label === '') {
                continue;
            }

            $newHost = $label.'.'.$to;

            if (! TenantDomain::isValid($newHost)) {
                $this->error("Cannot derive a valid host from {$domain->domain}.");

                return self::FAILURE;
            }

            if (isset($targets[$newHost])) {
                $this->error("Two domains would become {$newHost}; aborting.");

                return self::FAILURE;
            }

            $targets[$newHost] = $domain->getKey();

            $changes[] = [
                'id' => $domain->getKey(),
                'tenant_id' => $domain->tenant_id,
                'old' => (string) $domain->domain,
                'new' => $newHost,
                'primary' => $domain->is_primary ? 'yes' : 'no',
            ];
        }

        if ($changes === []) {
            $this->info("No domains end with .{$from}; nothing to do.");

            return self::SUCCESS;
        }

        $existing = Domain::query()
            ->whereIn('domain', array_keys($targets))
            ->whereNotIn('id', array_column($changes, 'id'))
            ->pluck('domain')
            ->all();

        if ($existing !== []) {
            $this->error('The following target domains already exist:');

            foreach ($existing as $host) {
                $this->line('  - '.$host);
            }

            return self::FAILURE;
        }

        $this->table(
            ['Tenant', 'Old host', 'New host', 'Primary'],
            array_map(
                static fn (array $change): array => [
                    $change['tenant_id'],
                    $change['old'],
                    $change['new'],
                    $change['primary'],
                ],
                $changes,
            ),
        );

        if ($this->option('dry-run')) {
            $this->info('Dry run: no domains were changed.');

            return self::SUCCESS;
        }

        if (! $this->option('force')
            && ! $this->confirm(sprintf('Rebase %d domain(s) to .%s?', count($changes), $to))) {
            $this->warn('Aborted.');

            return self::FAILURE;
        }

        DB::transaction(function () use ($targets): void {
            foreach ($targets as $newHost => $id) {
                Domain::query()->whereKey($id)->update([
                    'domain' => $newHost,
                    'updated_at' => now(),
                ]);
            }
        });

        $this->info(sprintf('Rebased %d domain(s) to .%s.', count($changes), $to));

        return self::SUCCESS;
    }
}
