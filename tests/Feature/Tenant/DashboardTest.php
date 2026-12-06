<?php

declare(strict_types=1);

namespace Tests\Feature\Tenant;

use App\Models\InventoryMovement;
use App\Models\Order;
use App\Models\Plan;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * The dashboard must return its recent tables with the first Inertia response.
 *
 * A separate lazy reload costs every dashboard visit an extra request; these
 * tests guard the eager props and the `advanced` feature gate.
 */
class DashboardTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenant = $this->createTestTenant();
    }

    protected function tearDown(): void
    {
        $this->forgetTenant();
        if (isset($this->tenant)) {
            DB::statement("DROP DATABASE IF EXISTS `{$this->tenant->database()->getName()}`");
        }
        parent::tearDown();
    }

    public function test_dashboard_returns_recent_orders_without_a_second_request(): void
    {
        $this->initializeTenant($this->tenant);
        $user = User::factory()->create();
        $order = Order::factory()->create();

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Tenant/Dashboard', false)
                ->has('recentOrders', 1)
                ->where('recentOrders.0.id', $order->id)
                ->where('recentOrders.0.customer_name', $order->customer->name)
                ->has('recentMovements', 0));
    }

    public function test_advanced_plan_receives_recent_inventory_movements_on_first_response(): void
    {
        $this->usePlan('growth');
        $this->initializeTenant($this->tenant);
        $user = User::factory()->create();
        $product = Product::factory()->create(['name' => 'Advanced Widget']);
        $warehouse = Warehouse::factory()->create(['name' => 'Main Warehouse']);

        InventoryMovement::create([
            'product_id' => $product->id,
            'warehouse_id' => $warehouse->id,
            'type' => 'in',
            'quantity' => 12,
            'reason' => 'Initial stock',
        ]);

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recentMovements', 1)
                ->where('recentMovements.0.product_name', 'Advanced Widget')
                ->where('recentMovements.0.warehouse_name', 'Main Warehouse')
                ->where('recentMovements.0.quantity', 12));
    }

    private function usePlan(string $slug): void
    {
        $plan = Plan::where('slug', $slug)->firstOrFail();

        $this->tenant->plan_id = $plan->id;
        $this->tenant->saveQuietly();
    }
}
