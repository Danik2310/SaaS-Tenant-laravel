<?php

declare(strict_types=1);

namespace App\Shared\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Broadcasting\PublicChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Signals an open dashboard to refresh server-rendered state.
 *
 * The payload contains only the changed resource and action. Clients re-fetch
 * through permission-protected routes; dashboard data never rides the socket.
 */
class DashboardUpdated implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;
    use SerializesModels;

    public function __construct(
        public readonly string $scope,
        public readonly string $model,
        public readonly string $action,
        public readonly ?string $tenantKey = null,
    ) {}

    public function broadcastOn(): PrivateChannel|PublicChannel
    {
        return $this->scope === 'tenant'
            ? new PrivateChannel('tenant-dashboard.'.($this->tenantKey ?? ''))
            : new PublicChannel('admin-dashboard');
    }

    public function broadcastAs(): string
    {
        return 'dashboard.updated';
    }

    public function broadcastWith(): array
    {
        return [
            'model' => $this->model,
            'action' => $this->action,
        ];
    }
}
