<?php

namespace App\Http\Resources;

use App\Models\Subscription;
use Illuminate\Http\Resources\Json\JsonResource;

class TenantResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'reference_id' => $this->reference_id,
            'name' => $this->name ?? 'N/A',
            'email' => $this->email ?? 'N/A',
            'domain' => $this->whenLoaded('domains', fn () => $this->domains->first()?->domain ?? 'N/A'),
            'all_domains' => $this->whenLoaded('domains', fn () => $this->domains->map(fn ($d) => [
                'id' => $d->id,
                'domain' => $d->domain,
                'is_primary' => $d->domain === $this->domains->first()?->domain,
            ])->values()),
            'status' => $this->status,
            'plan' => $this->whenLoaded('plan', fn () => new PlanResource($this->plan)),
            'plan_name' => $this->whenLoaded('plan', fn () => $this->plan?->name),
            'plan_slug' => $this->whenLoaded('plan', fn () => $this->plan?->slug),
            'subscription_ends_at' => $this->whenLoaded('activeSubscription', fn () => $this->resolveSubscriptionEndsAt($this->activeSubscription)),
            'subscription_plan_name' => $this->whenLoaded('activeSubscription', fn () => $this->activeSubscription?->plan?->name),
            'subscription_duration_months' => $this->whenLoaded('activeSubscription', fn () => $this->activeSubscription?->plan?->duration_months),
            'subscription_starts_at' => $this->whenLoaded('activeSubscription', fn () => $this->activeSubscription?->starts_at?->format('Y-m-d H:i')),
            'has_active_subscription' => $this->whenLoaded('activeSubscription', fn () => $this->activeSubscription !== null),
            'trial_ends_at' => $this->trial_ends_at,
            'is_on_trial' => $this->status === 'Trial' && $this->trial_ends_at !== null && $this->trial_ends_at->isFuture(),
            'trial_has_expired' => $this->status === 'Trial' && $this->trial_ends_at !== null && $this->trial_ends_at->isPast(),
            'owner_email_verified_at' => $this->owner_email_verified_at,
            'owner_email_verified' => $this->owner_email_verified_at !== null,
            'usage' => $this->whenLoaded('resourceUsage', fn () => $this->usagePayload()),
            'deleted_at' => $this->deleted_at,
            'is_deleted' => $this->trashed(),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'company_name' => $this->company_name,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'phone' => $this->phone,
            'address_line1' => $this->address_line1,
            'address_line2' => $this->address_line2,
            'city' => $this->city,
            'state' => $this->state,
            'postal_code' => $this->postal_code,
            'country' => $this->country,
            'payment_card' => [
                'linked' => $this->stripe_customer_id !== null && $this->stripe_customer_id !== '',
                'brand' => $this->pm_type,
                'last4' => $this->pm_last_four,
                'exp_month' => $this->pm_exp_month,
                'exp_year' => $this->pm_exp_year,
                'card_count' => (int) ($this->pm_card_count ?? 0),
                'synced_at' => $this->pm_synced_at?->toISOString(),
            ],
        ];
    }

    /**
     * Shape the latest resource snapshot with the tenant's plan limits.
     *
     * Storage limits are stored in MB while usage is tracked in KB, so the
     * comparison and utilisation are normalised here.
     */
    private function usagePayload(): ?array
    {
        if ($this->resourceUsage === null) {
            return null;
        }

        $usage = [
            'users_count' => (int) $this->resourceUsage->users_count,
            'products_count' => (int) $this->resourceUsage->products_count,
            'orders_count' => (int) $this->resourceUsage->orders_count,
            'warehouses_count' => (int) $this->resourceUsage->warehouses_count,
            'categories_count' => (int) $this->resourceUsage->categories_count,
            'storage_kb' => (int) $this->resourceUsage->storage_kb,
            'db_size_kb' => (int) $this->resourceUsage->db_size_kb,
            'collected_at' => $this->resourceUsage->collected_at?->toISOString(),
        ];

        $plan = $this->relationLoaded('plan') ? $this->plan : null;

        $limits = [
            'users' => $plan?->max_users,
            'storage' => $plan?->max_storage,
            'products' => $plan?->max_products,
            'warehouses' => $plan?->max_warehouses,
            'categories' => $plan?->max_categories,
        ];

        $utilization = [];

        if ($limits['users'] !== null && $limits['users'] > 0) {
            $utilization['users'] = round($usage['users_count'] / $limits['users'] * 100, 1);
        }

        if ($limits['storage'] !== null && $limits['storage'] > 0) {
            $utilization['storage'] = round(($usage['storage_kb'] / 1024) / $limits['storage'] * 100, 1);
        }

        if ($limits['products'] !== null && $limits['products'] > 0) {
            $utilization['products'] = round($usage['products_count'] / $limits['products'] * 100, 1);
        }

        if ($limits['warehouses'] !== null && $limits['warehouses'] > 0) {
            $utilization['warehouses'] = round($usage['warehouses_count'] / $limits['warehouses'] * 100, 1);
        }

        if ($limits['categories'] !== null && $limits['categories'] > 0) {
            $utilization['categories'] = round($usage['categories_count'] / $limits['categories'] * 100, 1);
        }

        $overLimit = ($limits['users'] !== null && $usage['users_count'] > $limits['users'])
            || ($limits['storage'] !== null && $usage['storage_kb'] > $limits['storage'] * 1024)
            || ($limits['products'] !== null && $usage['products_count'] > $limits['products'])
            || ($limits['warehouses'] !== null && $usage['warehouses_count'] > $limits['warehouses'])
            || ($limits['categories'] !== null && $usage['categories_count'] > $limits['categories']);

        return [
            ...$usage,
            'limits' => $limits,
            'utilization' => $utilization,
            'max_utilization_pct' => $utilization === [] ? null : max($utilization),
            'over_limit' => $overLimit,
        ];
    }

    /**
     * Resolve the subscription end date from the plan's allocated duration.
     *
     * The duration is read live from the plans table (Infrastructure & Plans),
     * so editing a plan's duration reflects immediately. Falls back to the
     * stored ends_at for Trial plans, null durations, or legacy rows.
     */
    private function resolveSubscriptionEndsAt(?Subscription $subscription): ?string
    {
        if ($subscription === null) {
            return null;
        }

        $durationMonths = $subscription->plan?->duration_months;

        if ($durationMonths !== null && $subscription->starts_at !== null) {
            return $subscription->starts_at->addMonths($durationMonths)->format('Y-m-d H:i');
        }

        return $subscription->ends_at?->format('Y-m-d H:i');
    }
}
