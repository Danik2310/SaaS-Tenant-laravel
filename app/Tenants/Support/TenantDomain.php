<?php

declare(strict_types=1);

namespace App\Tenants\Support;

/**
 * Normalizes the tenant workspace suffix and flags local-only values.
 *
 * The suffix is the part appended to a workspace label to make a tenant host:
 * `acme` + `app.example.com` => `acme.app.example.com`.
 *
 * `sasapp` is a demo suffix. It is not a delegated TLD and only resolves on
 * machines with an Acrylic/hosts wildcard. Production must use a real domain
 * that tenants can resolve from their own network.
 */
final class TenantDomain
{
    /**
     * Suffixes that only work with local DNS/hosts configuration.
     *
     * @var list<string>
     */
    public const DEMO_SUFFIXES = ['sasapp', 'localhost', '127.0.0.1'];

    /**
     * TLDs reserved for local, testing or documentation use.
     *
     * @var list<string>
     */
    private const DEMO_TLDS = ['local', 'localhost', 'test', 'invalid', 'example'];

    /** The configured suffix, normalized for use as a hostname suffix. */
    public static function suffix(): string
    {
        return self::normalize((string) config('tenancy.tenant_domain_suffix', 'sasapp'));
    }

    /**
     * Reduce a configured value to a bare suffix.
     *
     * Accepts a pasted URL (`https://acme.example.com`), a wildcard record
     * (`*.example.com`) or a value with a trailing root dot (`example.com.`).
     */
    public static function normalize(string $suffix): string
    {
        $suffix = strtolower(trim($suffix));

        if (preg_match('~^[a-z][a-z0-9+.\-]*://~i', $suffix) === 1) {
            $suffix = (string) (parse_url($suffix, PHP_URL_HOST) ?? '');
        }

        $suffix = ltrim($suffix, '*.');
        $suffix = trim($suffix, '.');

        return $suffix;
    }

    /** Build a full tenant host from a workspace label. */
    public static function hostFor(string $label): string
    {
        $label = strtolower(trim($label));
        $label = trim($label, '.');

        return $label === '' ? self::suffix() : $label.'.'.self::suffix();
    }

    /**
     * Whether the suffix only works with local DNS or is otherwise not a
     * public domain. A suffix without a dot is a single label and cannot be a
     * real public hostname.
     */
    public static function isDemo(?string $suffix = null): bool
    {
        $suffix = $suffix === null ? self::suffix() : self::normalize($suffix);

        if ($suffix === '' || ! str_contains($suffix, '.')) {
            return true;
        }

        if (in_array($suffix, self::DEMO_SUFFIXES, true)) {
            return true;
        }

        $tld = substr($suffix, (int) strrpos($suffix, '.') + 1);

        return in_array($tld, self::DEMO_TLDS, true);
    }

    public static function isPubliclyResolvable(?string $suffix = null): bool
    {
        return ! self::isDemo($suffix);
    }

    /** Whether a value can be used as a DNS suffix for a workspace host. */
    public static function isValid(string $suffix): bool
    {
        $suffix = self::normalize($suffix);

        if ($suffix === '' || strlen($suffix) > 253 || str_contains($suffix, '..')) {
            return false;
        }

        foreach (explode('.', $suffix) as $label) {
            if ($label === '' || strlen($label) > 63) {
                return false;
            }

            if (preg_match('/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/', $label) !== 1) {
                return false;
            }
        }

        return true;
    }
}
