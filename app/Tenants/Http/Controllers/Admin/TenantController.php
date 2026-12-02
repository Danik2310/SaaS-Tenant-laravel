<?php

namespace App\Tenants\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BulkTenantOperationRequest;
use App\Http\Requests\Admin\ChangeTenantPlanRequest;
use App\Http\Requests\Admin\DeleteTenantRequest;
use App\Http\Requests\Admin\StoreTenantRequest;
use App\Http\Requests\Admin\UpdateTenantRequest;
use App\Http\Resources\TenantResource;
use App\Models\Plan;
use App\Models\Tenant;
use App\Tenants\Contracts\TenantManagerInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * @group Tenant Management
 *
 * APIs for managing tenants in the admin panel.
 * Includes CRUD, bulk operations, state transitions, plan changes, and database management.
 */
class TenantController extends Controller
{
    public function __construct(
        private TenantManagerInterface $tenantManager,
    ) {}

    /**
     * List all tenants.
     *
     * Paginated list of tenants with optional search, filtering, and sorting.
     *
     * @authenticated
     *
     * @queryParam trashed boolean Include soft-deleted tenants. Default false. Example: true
     * @queryParam search string Search across name, email, domain, and reference ID. Example: acme
     * @queryParam status string Filter by tenant status (Active, Trial, Suspended). Example: Active
     * @queryParam plan_id integer Filter by plan ID. Example: 2
     * @queryParam plan_name string Filter by plan name (exact). Example: Pro
     * @queryParam date_from string Filter by created_at from date (Y-m-d). Example: 2026-01-01
     * @queryParam date_to string Filter by created_at to date (Y-m-d). Example: 2026-07-09
     * @queryParam attention string Filter by attention state (trial_ending_soon, trial_expired, no_card, over_limit). Example: trial_ending_soon
     * @queryParam sort string Column to sort by (name, email, status, plan_id, created_at). Default: created_at
     * @queryParam order string Sort direction (asc, desc). Default: desc
     * @queryParam per_page integer Number of results per page (max 100). Default 5. Example: 10
     *
     * @responseField tenants array[] List of tenant resources, including plan-limit usage when available.
     * @responseField total integer Total number of tenants matching the query.
     * @responseField summary object Tenant counts for the summary cards (total, active, trial, suspended, deleted, trial_ending_soon, no_card_tenants, over_limit_tenants, new_last_30_days).
     * @responseField meta object Pagination metadata (current_page, last_page, per_page, total).
     */
    public function index()
    {
        $baseQuery = Tenant::query();

        if (request()->boolean('trashed')) {
            $baseQuery->withTrashed();
        }

        $summary = $this->tenantSummary($baseQuery);

        $query = (clone $baseQuery)->with([
            'domains',
            'plan.featureGates',
            'activeSubscription.plan',
            'resourceUsage',
        ]);

        if ($search = request('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('reference_id', 'like', "%{$search}%")
                    ->orWhereHas('domains', fn ($q) => $q->where('domain', 'like', "%{$search}%"))
                    ->orWhereHas('plan', fn ($q) => $q->where('name', 'like', "%{$search}%"));
            });
        }

        if ($status = request('status')) {
            $query->where('status', $status);
        }

        if ($planId = request('plan_id')) {
            $query->where('plan_id', $planId);
        }

        if ($planName = request('plan_name')) {
            $query->whereHas('plan', fn ($q) => $q->where('name', $planName));
        }

        if ($dateFrom = request('date_from')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }

        if ($dateTo = request('date_to')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        if ($attention = request('attention')) {
            $this->applyAttentionFilter($query, (string) $attention);
        }

        $sortableColumns = ['name', 'email', 'status', 'plan_id', 'created_at', 'id', 'reference_id'];
        $sort = in_array(request('sort', 'created_at'), $sortableColumns) ? request('sort', 'created_at') : 'created_at';
        $order = request('order', 'desc') === 'asc' ? 'asc' : 'desc';
        $query->orderBy($sort, $order);

        $perPage = min((int) request('per_page', 5), 100);
        $tenants = $query->paginate($perPage);

        return response()->json([
            'tenants' => TenantResource::collection($tenants->items()),
            'total' => $tenants->total(),
            'summary' => $summary,
            'meta' => [
                'current_page' => $tenants->currentPage(),
                'last_page' => $tenants->lastPage(),
                'per_page' => $tenants->perPage(),
                'total' => $tenants->total(),
            ],
        ]);
    }

    /**
     * Get a single tenant.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID. Example: tenant-abc-123
     *
     * @responseField tenant object The tenant resource.
     * @responseField tenant.usage object|null Latest resource snapshot with plan limits when available.
     */
    public function show(string $id)
    {
        $tenant = Tenant::withTrashed()->with([
            'domains',
            'plan.featureGates',
            'activeSubscription.plan',
            'resourceUsage',
        ])->findOrFail($id);

        return response()->json([
            'tenant' => new TenantResource($tenant),
        ]);
    }

    /**
     * Create a new tenant.
     *
     * Provisions a new tenant with database, migrations, and seed data.
     *
     * @authenticated
     *
     * @bodyParam name string required The tenant name. Example: Acme Corp
     * @bodyParam email string required Tenant admin email. Example: admin@acme.com
     * @bodyParam domain string required Primary domain. Example: acme.sasapp
     * @bodyParam plan string optional Plan slug to assign. Example: pro
     *
     * @response 201 {"message":"Tenant created successfully","tenant":{"id":"...","name":"Acme Corp","email":"admin@acme.com","status":"Trial"}}
     *
     * @responseField errors object Field-level error messages when validation or provisioning fails.
     *
     * @response 422 {"message":"Cannot create tenant. The following conflicts were found:","errors":{"email":["A tenant with the email 'admin@example.com' already exists (ID: TEN-000003)."],"domain":["The domain 'example.sasapp' is already in use by 'Acme Corp'."]}}
     */
    public function store(StoreTenantRequest $request)
    {
        try {
            $tenant = $this->tenantManager->provision($request->validated());

            $tenant->load(['domains', 'plan']);

            return response()->json([
                'message' => 'Tenant created successfully',
                'tenant' => new TenantResource($tenant),
            ], 201);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => 'Cannot create tenant. The following conflicts were found:',
                'errors' => [
                    'provisioning' => [$e->getMessage()],
                ],
            ], 422);
        }
    }

    /**
     * Update a tenant.
     *
     * Update tenant attributes, status, and/or plan. Status transition uses the state machine.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID.
     *
     * @bodyParam name string optional Tenant name.
     * @bodyParam email string optional Tenant email.
     * @bodyParam status string optional New status (Active, Suspended, Deleted). Uses state machine.
     * @bodyParam plan_id integer optional New plan ID. Triggers plan change.
     *
     * @responseField message string Success message.
     * @responseField tenant object The updated tenant resource.
     *
     * @throws 422 If status transition or plan change is invalid.
     */
    public function update(string $id, UpdateTenantRequest $request)
    {
        $tenant = Tenant::with(['plan.featureGates'])->findOrFail($id);

        $data = $request->validated();
        $status = $data['status'] ?? null;
        $planId = $data['plan_id'] ?? null;
        unset($data['status'], $data['plan_id']);

        if ($planId !== null && $planId != $tenant->plan_id) {
            $newPlan = Plan::findOrFail($planId);
            $tenant->fill($data)->save();
            $this->tenantManager->changePlan($tenant, $newPlan);
        } else {
            $tenant->fill($data)->save();
        }

        // A status supplied alongside a plan change is still applied, after the
        // plan change, so both intents in one request are honoured.
        if ($status !== null) {
            try {
                $this->tenantManager->setStatus($tenant, $status);
            } catch (InvalidArgumentException $e) {
                \Log::warning('Invalid tenant status transition', [
                    'tenant_id' => $id,
                    'status' => $status,
                    'error' => $e->getMessage(),
                ]);

                return response()->json(['message' => 'Invalid status transition'], 422);
            }
        }

        $tenant->refresh();

        return response()->json([
            'message' => 'Tenant updated successfully',
            'tenant' => new TenantResource($tenant),
        ]);
    }

    /**
     * Delete (suspend) a tenant.
     *
     * Soft-deletes the tenant and transitions to Suspended/Deleted state.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID.
     *
     * @bodyParam workspace_name string required Exact workspace name confirming the disable action. Example: danikcompani
     *
     * @response 204 No content.
     *
     * @throws 422 If the workspace name does not match or the tenant cannot be deleted.
     */
    public function destroy(DeleteTenantRequest $request, string $id)
    {
        $tenant = Tenant::findOrFail($id);

        try {
            $this->tenantManager->delete($tenant);
        } catch (InvalidArgumentException $e) {
            \Log::warning('Failed to delete tenant', [
                'tenant_id' => $id,
                'error' => $e->getMessage(),
            ]);

            return response()->json(['message' => 'Cannot delete tenant in its current state'], 422);
        }

        return response()->noContent();
    }

    /**
     * Restore a soft-deleted tenant.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID.
     *
     * @responseField message string Success message.
     * @responseField tenant object The restored tenant resource.
     *
     * @throws 422 If the tenant cannot be restored in its current state.
     */
    public function restore(string $id)
    {
        $tenant = Tenant::withTrashed()->findOrFail($id);

        try {
            // No explicit activity() here: the Tenants domain change is audited by
            // ActivityLogObserver, which records the `restored` event fired inside
            // TenantManager::restore(). Logging here as well would duplicate it.
            $this->tenantManager->restore($tenant);
        } catch (\Throwable $e) {
            \Log::warning('Failed to restore tenant', [
                'tenant_id' => $id,
                'error' => $e->getMessage(),
            ]);

            return response()->json(['message' => 'Cannot restore tenant in its current state'], 422);
        }

        return response()->json(['message' => 'Tenant restored successfully', 'tenant' => new TenantResource($tenant->fresh())]);
    }

    /**
     * Perform bulk operations on tenants.
     *
     * Supported actions: suspend, activate, delete, restore, change_plan, extend_trial.
     *
     * @authenticated
     *
     * @bodyParam tenant_ids string[] required Array of tenant IDs. Example: ["tenant-1","tenant-2"]
     * @bodyParam action string required Action to perform. Example: suspend
     * @bodyParam payload object optional Additional payload for the action.
     * @bodyParam payload.plan_id integer required_if action=change_plan Target plan ID.
     * @bodyParam payload.days integer required_if action=extend_trial Number of days to extend trial (1-365).
     *
     * @responseField total integer Total number of tenants processed.
     * @responseField succeeded integer Number of successful operations.
     * @responseField failed integer Number of failed operations.
     * @responseField results object[] Per-tenant results with status and optional error.
     */
    public function bulkOperation(BulkTenantOperationRequest $request)
    {
        $validated = $request->validated();
        $action = $validated['action'];
        $payload = $validated['payload'] ?? [];
        $tenantIds = $validated['tenant_ids'];
        $adminUser = auth('admin')->user();

        $tenants = Tenant::withTrashed()
            ->with(['plan.featureGates', 'subscriptions', 'activeSubscription'])
            ->whereIn('id', $tenantIds)
            ->get()
            ->keyBy('id');

        if ($action === 'change_plan') {
            $newPlan = Plan::findOrFail($payload['plan_id']);
        }

        if ($action === 'start_trial') {
            $trialPlan = Plan::where('slug', 'trial')->firstOrFail();
        }

        if ($action === 'activate_trial') {
            $activatePlan = Plan::findOrFail($payload['plan_id']);
        }

        $results = [];
        $succeeded = 0;
        $failed = 0;

        foreach ($tenantIds as $id) {
            $needsTransaction = ! in_array($action, ['delete', 'start_trial', 'activate_trial']);

            if ($needsTransaction) {
                DB::beginTransaction();
            }

            try {
                $tenant = $tenants->get($id);

                if (! $tenant) {
                    throw new \RuntimeException('Tenant not found');
                }

                match ($action) {
                    'suspend' => $this->tenantManager->suspend($tenant),
                    'activate' => $this->tenantManager->activate($tenant),
                    'delete' => $this->tenantManager->delete($tenant),
                    'restore' => $this->tenantManager->restore($tenant),
                    'change_plan' => $this->tenantManager->changePlan($tenant, $newPlan),
                    'start_trial' => $this->tenantManager->changePlan($tenant, $trialPlan),
                    'activate_trial' => $this->tenantManager->changePlan($tenant, $activatePlan),
                    'extend_trial' => $this->extendTrial($tenant, $payload['days']),
                };

                activity($action === 'delete' ? 'tenant' : 'tenant')
                    ->performedOn($tenant)
                    ->causedBy($adminUser)
                    ->withProperties(['tenant_name' => $tenant->name, 'action' => $action, 'payload' => $payload])
                    ->log("Bulk {$action} for tenant {$tenant->name}");

                if ($needsTransaction) {
                    DB::commit();
                }

                $results[] = ['tenant_id' => $id, 'status' => 'success'];
                $succeeded++;
            } catch (\Throwable $e) {
                if ($needsTransaction) {
                    try {
                        DB::rollBack();
                    } catch (\Throwable) {
                    }
                }
                \Log::warning("Bulk operation failed for tenant {$id}: {$e->getMessage()}");
                $results[] = ['tenant_id' => $id, 'status' => 'failed', 'error' => 'An error occurred while processing this tenant.'];
                $failed++;
            }
        }

        return response()->json([
            'total' => count($tenantIds),
            'succeeded' => $succeeded,
            'failed' => $failed,
            'results' => $results,
        ]);
    }

    /**
     * Get tenant database info.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID.
     *
     * @responseField database.name string The tenant database name.
     * @responseField database.connection string The database driver.
     */
    public function database(string $id)
    {
        $tenant = Tenant::findOrFail($id);
        $db = $tenant->database();
        $dbName = $db->getName();

        $redacted = substr($dbName, 0, 6).'***'.substr($dbName, -4);

        return response()->json([
            'database' => [
                'name' => $redacted,
                'connection' => $db->connection()['driver'] ?? 'mysql',
            ],
        ]);
    }

    /**
     * Run migrations for a tenant.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID.
     *
     * @responseField message string Status message.
     * @responseField output string Console output from the migration command.
     * @responseField exit integer Exit code (0 = success).
     *
     * @throws 500 If migration fails.
     */
    public function migrate(string $id)
    {
        try {
            $tenant = Tenant::findOrFail($id);

            $result = $this->tenantManager->migrateTenant($tenant);

            $redactedOutput = preg_replace(
                '/[A-Za-z]:(?:\\\\[^\\\\\s]+)+|(?:\/[^\s]+)+\.php/i',
                '[redacted]',
                $result['output']
            );

            activity('tenant')
                ->performedOn($tenant)
                ->causedBy(auth('admin')->user())
                ->withProperties(['tenant_name' => $tenant->name])
                ->log("Ran migrations for tenant {$tenant->name}");

            $exitCode = $result['exit_code'];

            return response()->json([
                'message' => $exitCode === 0 ? 'Migrations executed successfully' : 'Migrations completed with warnings',
                'output' => $redactedOutput,
                'exit' => $exitCode,
            ]);
        } catch (\Exception $e) {
            \Log::error('Tenant migration failed', [
                'tenant_id' => $id,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'Migration failed',
                'error' => 'An internal error occurred. Please check the logs for details.',
                'output' => '',
            ], 500);
        }
    }

    /**
     * Change a tenant's plan.
     *
     * @authenticated
     *
     * @urlParam id string required The tenant ID.
     *
     * @bodyParam plan_id integer required The target plan ID. Example: 2
     *
     * @responseField message string Success message.
     * @responseField tenant object The tenant resource with updated plan.
     *
     * @throws 422 If the plan change is invalid.
     */
    public function changePlan(ChangeTenantPlanRequest $request, string $id)
    {
        $tenant = Tenant::with(['plan.featureGates'])->findOrFail($id);
        $newPlan = Plan::with('featureGates')->findOrFail($request->validated('plan_id'));
        $oldPlanName = $tenant->plan?->name ?? 'None';

        try {
            $this->tenantManager->changePlan($tenant, $newPlan);
        } catch (\Throwable $e) {
            \Log::warning('Failed to change tenant plan', [
                'tenant_id' => $id,
                'error' => $e->getMessage(),
            ]);

            return response()->json(['message' => 'Cannot change plan in the current state'], 422);
        }

        $tenant->refresh();

        activity('tenant')
            ->performedOn($tenant)
            ->causedBy(auth('admin')->user())
            ->withProperties([
                'tenant_name' => $tenant->name,
                'from_plan' => $oldPlanName,
                'to_plan' => $newPlan->name,
            ])
            ->log("Changed plan for {$tenant->name}: {$oldPlanName} → {$newPlan->name}");

        return response()->json([
            'message' => 'Tenant plan changed successfully',
            'tenant' => new TenantResource($tenant),
        ]);
    }

    /**
     * List all tenants for dropdowns.
     *
     * @authenticated
     *
     * @responseField tenants object[] List of tenant id, name, plan_id.
     */
    public function tenants()
    {
        $tenants = Tenant::select('id', 'name', 'plan_id')->get();

        return response()->json([
            'tenants' => $tenants,
        ]);
    }

    /**
     * List all available plans.
     *
     * Cached for 1 hour.
     *
     * @authenticated
     *
     * @responseField plans object[] List of plan resources.
     */
    public function plans()
    {
        $plans = Plan::select(
            'id', 'name', 'slug', 'price', 'duration_months',
            'max_users', 'max_storage', 'max_warehouses', 'max_categories', 'max_products'
        )
            ->where('status', 'active')
            ->orderBy('name')
            ->get();

        return response()->json([
            'plans' => $plans,
        ]);
    }

    private function tenantSummary(Builder $baseQuery): array
    {
        return [
            'total_tenants' => (clone $baseQuery)->count(),
            'active_tenants' => (clone $baseQuery)->where('status', 'Active')->count(),
            'trial_tenants' => (clone $baseQuery)->where('status', 'Trial')->count(),
            'suspended_tenants' => (clone $baseQuery)->where('status', 'Suspended')->count(),
            'deleted_tenants' => Tenant::onlyTrashed()->count(),
            'trial_ending_soon' => $this->countAttention($baseQuery, 'trial_ending_soon'),
            'no_card_tenants' => $this->countAttention($baseQuery, 'no_card'),
            'over_limit_tenants' => $this->countAttention($baseQuery, 'over_limit'),
            'new_last_30_days' => (clone $baseQuery)->where('created_at', '>=', now()->subDays(30))->count(),
        ];
    }

    private function countAttention(Builder $baseQuery, string $attention): int
    {
        $query = clone $baseQuery;
        $this->applyAttentionFilter($query, $attention);

        return $query->count();
    }

    private function applyAttentionFilter(Builder $query, string $attention): void
    {
        switch ($attention) {
            case 'trial_ending_soon':
                $query->where('status', 'Trial')
                    ->whereBetween('trial_ends_at', [now(), now()->addDays(7)]);
                break;

            case 'trial_expired':
                $query->where('status', 'Trial')
                    ->where('trial_ends_at', '<', now());
                break;

            case 'no_card':
                $query->where(function (Builder $q) {
                    $q->whereNull('stripe_customer_id')
                        ->orWhere('stripe_customer_id', '')
                        ->orWhereNull('pm_last_four')
                        ->orWhere('pm_last_four', '');
                });
                break;

            case 'over_limit':
                $this->applyOverLimitFilter($query);
                break;
        }
    }

    /**
     * Match tenants that exceed at least one limit on their assigned plan.
     *
     * Storage limits live on Plan in MB while usage is tracked in KB.
     */
    private function applyOverLimitFilter(Builder $query): void
    {
        $query->whereExists(function ($sub) {
            $sub->select(DB::raw(1))
                ->from('tenant_resource_usage as tru')
                ->join('plans', 'plans.id', '=', 'tenants.plan_id')
                ->whereColumn('tru.tenant_id', 'tenants.id')
                ->where(function ($q) {
                    $q->whereRaw('plans.max_users IS NOT NULL AND tru.users_count > plans.max_users')
                        ->orWhereRaw('plans.max_storage IS NOT NULL AND tru.storage_kb > plans.max_storage * 1024')
                        ->orWhereRaw('plans.max_products IS NOT NULL AND tru.products_count > plans.max_products')
                        ->orWhereRaw('plans.max_warehouses IS NOT NULL AND tru.warehouses_count > plans.max_warehouses')
                        ->orWhereRaw('plans.max_categories IS NOT NULL AND tru.categories_count > plans.max_categories');
                });
        });
    }

    private function extendTrial(Tenant $tenant, int $days): void
    {
        $this->tenantManager->extendTrial($tenant, $days);
    }
}
