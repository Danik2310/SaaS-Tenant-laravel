<?php

declare(strict_types=1);

namespace Tests\Unit\Shared;

use App\Shared\Events\DashboardUpdated;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\PrivateChannel;
use PHPUnit\Framework\TestCase;

class DashboardUpdatedTest extends TestCase
{
    public function test_admin_updates_broadcast_on_the_public_admin_channel(): void
    {
        $channel = (new DashboardUpdated('admin', 'Tenant', 'saved'))->broadcastOn();

        $this->assertInstanceOf(Channel::class, $channel);
        $this->assertNotInstanceOf(PrivateChannel::class, $channel);
        $this->assertSame('admin-dashboard', $channel->name);
    }

    public function test_tenant_updates_broadcast_on_the_tenant_private_channel(): void
    {
        $channel = (new DashboardUpdated('tenant', 'Tenant', 'saved', 'acme'))->broadcastOn();

        $this->assertInstanceOf(PrivateChannel::class, $channel);
        $this->assertSame('private-tenant-dashboard.acme', $channel->name);
    }

    public function test_payload_only_contains_the_changed_resource_and_action(): void
    {
        $event = new DashboardUpdated('admin', 'Tenant', 'saved');

        $this->assertSame('dashboard.updated', $event->broadcastAs());
        $this->assertSame([
            'model' => 'Tenant',
            'action' => 'saved',
        ], $event->broadcastWith());
    }
}
