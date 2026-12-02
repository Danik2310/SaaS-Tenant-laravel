<?php

declare(strict_types=1);

namespace App\Shared\Observers;

use App\Shared\Events\DashboardUpdated;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Invalidates dashboard caches and broadcasts a non-sensitive refresh signal.
 */
class DashboardBroadcastObserver
{
    public function saved(Model $model): void
    {
        $this->notify($model, 'saved');
    }

    public function deleted(Model $model): void
    {
        $this->notify($model, 'deleted');
    }

    public function restored(Model $model): void
    {
        $this->notify($model, 'restored');
    }

    private function notify(Model $model, string $action): void
    {
        try {
            if (tenancy()->initialized) {
                $tenantKey = (string) tenant('id');
                $tag = 'tenant_'.$tenantKey;

                try {
                    Cache::tags([$tag])->forget('dash_current_counts');
                    Cache::tags([$tag])->forget('dash_low_stock_count');
                    Cache::tags([$tag])->forget('dash_previous_counts');
                } catch (\BadMethodCallException) {
                    // Array cache cannot tag individual dashboard keys.
                }

                DashboardUpdated::dispatch(
                    'tenant',
                    class_basename($model),
                    $action,
                    $tenantKey,
                );

                return;
            }

            Cache::forget('admin_dashboard_stats_active');
            Cache::forget('admin_dashboard_stats_trashed');

            DashboardUpdated::dispatch(
                'admin',
                class_basename($model),
                $action,
            );
        } catch (\Throwable $e) {
            Log::warning('Failed to broadcast dashboard update', [
                'model' => class_basename($model),
                'action' => $action,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
