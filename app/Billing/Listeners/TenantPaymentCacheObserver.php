<?php

declare(strict_types=1);

namespace App\Billing\Listeners;

use App\Models\SubscriptionPayment;
use App\Shared\Events\DashboardUpdated;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Flushes a tenant's cached payment history whenever one of their payment
 * records changes.
 *
 * The flush is keyed by the payment's tenant_id directly and never initializes
 * tenancy. If the tenant's database has been dropped, DatabaseTenancyBootstrapper
 * would throw and leave the cache in a corrupt half-initialized state — so we
 * stay purely on the central columns and cache tags.
 */
class TenantPaymentCacheObserver
{
    public function saved(SubscriptionPayment $payment): void
    {
        $this->flushTenantHistory($payment, 'saved');
    }

    public function deleted(SubscriptionPayment $payment): void
    {
        $this->flushTenantHistory($payment, 'deleted');
    }

    private function flushTenantHistory(SubscriptionPayment $payment, string $action): void
    {
        Cache::tags([
            config('tenancy.cache.tag_base').$payment->tenant_id,
            'billing',
        ])->flush();

        try {
            DashboardUpdated::dispatch(
                'tenant',
                class_basename($payment),
                $action,
                (string) $payment->tenant_id,
            );
            DashboardUpdated::dispatch(
                'admin',
                class_basename($payment),
                $action,
            );
            Cache::forget('admin_dashboard_stats_active');
            Cache::forget('admin_dashboard_stats_trashed');
        } catch (\Throwable $e) {
            Log::warning('Failed to broadcast payment dashboard update', [
                'payment_id' => $payment->id,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
