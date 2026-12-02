<?php

declare(strict_types=1);

namespace App\Tenants\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Shared\Contracts\LocationCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * @group Tenant Locations
 *
 * Reference location data for the tenant management forms.
 */
class AdminLocationController extends Controller
{
    public function __construct(
        private LocationCatalog $locations,
    ) {}

    /**
     * Countries and states for location selectors.
     *
     * @authenticated
     *
     * @responseField data.countries array Countries as {code, name}.
     * @responseField data.states object State names keyed by ISO2 country code.
     */
    public function catalog(): JsonResponse
    {
        return response()->json([
            'data' => [
                'countries' => $this->locations->countries(),
                'states' => $this->locations->statesByCountry(),
            ],
        ]);
    }

    /**
     * City names for a country and optional state scope.
     *
     * @authenticated
     *
     * @queryParam country string required Country name as stored on the tenant. Example: United States
     * @queryParam state string State / province name. Example: Illinois
     *
     * @responseField data array Alphabetically ordered city names.
     */
    public function cities(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'country' => ['required', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
        ]);

        $countryCode = $this->locations->countryCodeByName($validated['country']);

        if ($countryCode === null) {
            return response()->json(['data' => []]);
        }

        return response()->json([
            'data' => $this->locations->cityNamesForScope(
                $countryCode,
                $validated['state'] ?? null
            ),
        ]);
    }
}
