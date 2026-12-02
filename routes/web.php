<?php

declare(strict_types=1);

use App\Billing\Http\Controllers\Admin\PaymentMethodController;
use App\Billing\Http\Controllers\Admin\SubscriptionController;
use App\Billing\Http\Controllers\Admin\SubscriptionPaymentController;
use App\Billing\Http\Controllers\Admin\TenantPaymentCardController;
use App\Http\Controllers\Auth\GoogleOAuthController;
use App\Plans\Http\Controllers\Admin\FeatureFlagController;
use App\Plans\Http\Controllers\Admin\PlanController;
use App\Shared\Constants\PermissionNames;
use App\Shared\Contracts\PublicPlanCatalogInterface;
use App\Shared\Http\Controllers\Admin\ActivityLogController;
use App\Shared\Http\Controllers\Admin\AdminProfileController;
use App\Shared\Http\Controllers\Admin\Auth\AdminAuthController;
use App\Shared\Http\Controllers\Admin\CurrencyController;
use App\Shared\Http\Controllers\Admin\DashboardController;
use App\Shared\Http\Controllers\Admin\ExchangeRateController;
use App\Shared\Http\Controllers\Admin\ExportController;
use App\Shared\Http\Controllers\Admin\ImpersonationController;
use App\Shared\Http\Controllers\Admin\RolePermissionController;
use App\Shared\Http\Controllers\Admin\SettingController;
use App\Shared\Http\Controllers\Admin\StaffController;
use App\Tenants\Http\Controllers\Admin\AdminLocationController;
use App\Tenants\Http\Controllers\Admin\TenantController;
use App\Tenants\Http\Controllers\Admin\TenantDomainController;
use App\Tenants\Http\Controllers\Admin\TenantMetricsController;
use App\Tenants\Http\Controllers\Public\PendingRegistrationController;
use App\Tenants\Http\Controllers\Public\RegistrationCheckoutController;
use App\Tenants\Http\Controllers\Public\RegistrationLocationController;
use App\Tenants\Http\Controllers\Public\TenantRegistrationController;
use App\Tenants\Http\Controllers\Public\WorkspaceLookupController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

/*
|--------------------------------------------------------------------------
| Web Routes — central domains only
|--------------------------------------------------------------------------
|
| Loaded by RouteServiceProvider under the `web` middleware group.
|
| Flow:
|  1. Public marketing homepage (`/`) — registered once per central domain and
|     domain-constrained, so it does not clash with the tenant root route
|     (routes/tenant.php) that shares the same URI.
|  2. Public tenant self-service registration + Stripe checkout callbacks —
|     central-domain constrained, `guest`, and throttled.
|  3. Admin authentication (`/central/login`, `/central/logout`).
|  4. Protected admin API (`/admin/*`) — behind `central.domain`, JWT-cookie
|     auth, `auth:admin`, throttling, session/impersonation expiry, and Spatie
|     permission middleware.
|
| Every admin route carries an explicit permission via the
| PermissionNames::middleware() helper — see docs/architecture/05-*.
|
*/

// Public marketing homepage — central domains only. Each central domain gets an
// explicit domain-constrained route because the tenant root route
// (routes/tenant.php) shares the same URI with no domain constraint; an
// unconstrained duplicate would be silently overwritten by Laravel's
// method+domain+URI route keying.
//
// `/login` gets the same treatment: on tenant hosts it stays the real tenant
// login, while on central hosts it is the workspace finder. Because
// `route('login')` generates the bare path `/login`, every existing marketing
// link (Nav, FinalCta) then resolves correctly on both kinds of host with no
// component change.
foreach ((array) config('tenancy.central_domains', []) as $index => $centralDomain) {
    Route::domain($centralDomain)->middleware(['central.domain'])->group(function () use ($index) {
        Route::get('/', function (PublicPlanCatalogInterface $publicPlans) {
            return Inertia::render('Welcome', [
                'public_plans' => $publicPlans->allSignupPlans(),
            ]);
        });

        // Names must be unique for route:cache, so only the first central
        // domain claims the canonical name; the others register the same
        // domain-constrained route unnamed.
        Route::get('/login', [WorkspaceLookupController::class, 'create'])
            ->when($index === 0, fn ($route) => $route->name('workspace.find'));
    });
}

// Workspace finder lookup — resolves a typed address to the tenant login. The
// URI does not collide with a tenant route, so it is registered once;
// `central.domain` keeps it off tenant hosts and the throttle bounds bulk
// enumeration of workspace addresses.
Route::middleware(['central.domain', 'throttle:10,1'])->group(function () {
    Route::post('/find-workspace', WorkspaceLookupController::class)
        ->name('workspace.lookup');
});

/*
|--------------------------------------------------------------------------
| Admin Routes (Central Management)
|--------------------------------------------------------------------------
*/

// Central admin login/logout (restricted to central domains)
Route::middleware(['central.domain'])->group(function () {
    Route::get('/central/login', [AdminAuthController::class, 'showLogin'])->name('central.login');
    Route::post('/central/login', [AdminAuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/central/logout', [AdminAuthController::class, 'logout'])->middleware(['jwt.cookie', 'auth:admin'])->name('central.logout');
});

// Public tenant self-service registration (restricted to central domains).
// Each central domain gets an explicit domain-constrained route, because the
// tenant `/register` route (routes/tenant.php) shares the same URI and Laravel's
// route collection keys routes by method+domain+URI — an unconstrained
// duplicate would be silently overwritten.
foreach ((array) config('tenancy.central_domains', []) as $index => $centralDomain) {
    Route::domain($centralDomain)->middleware(['central.domain', 'guest'])->group(function () use ($index) {
        // Route names must be unique for route:cache, so only the first central
        // domain claims the canonical names. Every other central domain still
        // registers the same (domain-constrained) routes unnamed, so all central
        // hosts resolve them without a duplicate-name serialization error.
        $isPrimary = $index === 0;

        Route::get('/register', [TenantRegistrationController::class, 'create'])
            ->when($isPrimary, fn ($route) => $route->name('register.tenant'));

        Route::post('/register', [TenantRegistrationController::class, 'store'])
            ->middleware(['throttle:3,1', 'throttle:registration']);

        // Drop the verified Google identity parked by the signup callback, so
        // the visitor can complete the form with an email and password instead.
        Route::post('/register/oauth/forget', [TenantRegistrationController::class, 'forgetOAuth'])
            ->middleware('throttle:30,1')
            ->when($isPrimary, fn ($route) => $route->name('register.oauth.forget'));

        // Country-aware city lookup for the registration form. Bounded so a
        // guest cannot use it as a bulk-query or scraping endpoint.
        Route::get('/register/locations/cities', [RegistrationLocationController::class, 'cities'])
            ->middleware('throttle:60,1')
            ->when($isPrimary, fn ($route) => $route->name('register.locations.cities'));

        // Stripe-hosted checkout callbacks. Provisioning of a paid plan happens
        // only in RegistrationCheckoutController::success(), never in store().
        Route::get('/register/payment/success', [RegistrationCheckoutController::class, 'success'])
            ->middleware('throttle:10,1')
            ->when($isPrimary, fn ($route) => $route->name('register.payment.success'));
        Route::get('/register/payment/cancel', [RegistrationCheckoutController::class, 'cancel'])
            ->middleware('throttle:10,1')
            ->when($isPrimary, fn ($route) => $route->name('register.payment.cancel'));
    });
}

// Signed confirmation-waiting screen and its resend action. These live on the
// central domain and the signed URL is the credential: the owner has no session
// yet. Registered once (not per central domain) because the URI does not collide
// with a tenant route; `central.domain` keeps it off tenant hosts, and the forced
// central root in TenantVerificationUrl keeps the signature valid on the host
// that started the signup.
Route::middleware(['central.domain', 'guest'])->group(function () {
    Route::get('/register/pending', [PendingRegistrationController::class, 'show'])
        ->middleware(['signed', 'throttle:30,1'])
        ->name('register.pending');

    Route::post('/register/pending/resend', [PendingRegistrationController::class, 'resend'])
        ->middleware(['signed', 'throttle:6,1'])
        ->name('register.pending.resend');
});

// Google OAuth 2.0 — tenant login/registration only (central workspace signup
// does not use it). The whole flow runs on the central host because Google
// refuses wildcard redirect URIs and plain http outside loopback, so a
// per-tenant callback (`<slug>.sasapp/auth/google/callback`) cannot be
// registered. The tenant travels in the central session and is handed back a
// signed tenant URL; see GoogleOAuthController.
//
// Deliberately no `guest`: this endpoint has no tenant session to protect, and
// `guest` would bounce a visitor who is already signed in to the panel instead
// of letting them switch accounts. Registered once (no domain constraint) —
// `central.domain` keeps it off tenant hosts, like /register/pending above.
Route::middleware(['central.domain', 'throttle:20,1'])->group(function () {
    Route::get('/auth/google/redirect', [GoogleOAuthController::class, 'redirect'])
        ->name('oauth.google.redirect');

    // Settings-initiated connect. Signed because it carries the tenant user id.
    Route::get('/auth/google/connect', [GoogleOAuthController::class, 'connect'])
        ->middleware('signed')
        ->name('oauth.google.connect');

    Route::get('/auth/google/callback', [GoogleOAuthController::class, 'callback'])
        ->name('oauth.google.callback');
});

// Unauthorized page (accessible to authenticated admin users on central domain only)
Route::middleware(['central.domain', 'jwt.cookie', 'jwt.refresh:admin', 'auth:admin'])->get('/admin/unauthorized', function () {
    return Inertia::render('Unauthorized', [
        'message' => request()->query('message'),
    ]);
})->name('admin.unauthorized');

// Protected admin routes — only accessible on central domains
Route::middleware(['central.domain', 'jwt.cookie', 'session.expiry:admin', 'jwt.refresh:admin', 'auth:admin', 'throttle:100,1', 'impersonation.expiry'])->prefix('admin')->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('admin.dashboard');

    // Auth-state probe — no permission required; every authenticated admin may
    // read its own identity. The SPA treats 401 as logged out
    // (resources/js/hooks/useAuth.jsx already handles the rejection).
    Route::get('/user', [AdminAuthController::class, 'user']);

    // Dashboard statistics - requires read-level tenant access
    Route::get('/api/dashboard-stats', [DashboardController::class, 'stats'])->middleware(PermissionNames::middleware([PermissionNames::VIEW_TENANTS], 'admin'));

    // Admin profile endpoints (everyone authenticated should be able to manage own profile)
    Route::get('/api/profile', [AdminProfileController::class, 'show']);
    Route::put('/api/profile', [AdminProfileController::class, 'updateProfile']);
    Route::put('/api/profile/password', [AdminProfileController::class, 'updatePassword']);
    Route::delete('/api/profile', [AdminProfileController::class, 'deleteAccount']);

    // Tenant management - granular per-action permissions
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_TENANTS], 'admin')])->group(function () {
        Route::get('/api/tenants', [TenantController::class, 'index']);
        Route::get('/api/tenants/{id}', [TenantController::class, 'show']);
        Route::get('/api/tenants/{id}/database', [TenantController::class, 'database']);
    });
    Route::post('/api/tenants/bulk', [TenantController::class, 'bulkOperation'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS, PermissionNames::DELETE_TENANTS, PermissionNames::RESTORE_TENANTS], 'admin'));
    Route::post('/api/tenants', [TenantController::class, 'store'])->middleware(PermissionNames::middleware([PermissionNames::CREATE_TENANTS], 'admin'));
    Route::put('/api/tenants/{id}', [TenantController::class, 'update'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));
    Route::delete('/api/tenants/{id}', [TenantController::class, 'destroy'])->middleware(PermissionNames::middleware([PermissionNames::DELETE_TENANTS], 'admin'));
    Route::patch('/api/tenants/{id}/restore', [TenantController::class, 'restore'])->middleware(PermissionNames::middleware([PermissionNames::RESTORE_TENANTS], 'admin'));
    Route::post('/api/tenants/{id}/migrate', [TenantController::class, 'migrate'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));
    Route::put('/api/tenants/{id}/plan', [TenantController::class, 'changePlan'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));
    Route::post('/api/tenants/{id}/domains', [TenantDomainController::class, 'store'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));
    Route::delete('/api/tenants/{id}/domains/{domainId}', [TenantDomainController::class, 'destroy'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));

    // Lightweight dropdown endpoints - reference data used across permission boundaries
    Route::get('/api/locations/catalog', [AdminLocationController::class, 'catalog'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));
    Route::get('/api/locations/cities', [AdminLocationController::class, 'cities'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_TENANTS], 'admin'));
    Route::get('/api/tenants-list', [TenantController::class, 'tenants'])->middleware(PermissionNames::middleware([PermissionNames::VIEW_TENANTS], 'admin'));
    Route::get('/api/plans-list', [TenantController::class, 'plans'])->middleware(PermissionNames::middleware([PermissionNames::VIEW_PLANS, PermissionNames::VIEW_SUBSCRIPTIONS, PermissionNames::CREATE_TENANTS, PermissionNames::EDIT_TENANTS], 'admin'));

    // Staff management - granular per-action permissions
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_STAFF], 'admin')])->group(function () {
        // Specific routes must come BEFORE parameterized routes
        Route::get('/api/staff/get-roles', [StaffController::class, 'getRoles']);
        Route::get('/api/staff/get-permissions', [StaffController::class, 'getPermissions']);
        Route::get('/api/staff', [StaffController::class, 'index']);
        Route::get('/api/staff/{id}', [StaffController::class, 'show']);
    });
    Route::post('/api/staff', [StaffController::class, 'store'])->middleware(PermissionNames::middleware([PermissionNames::CREATE_STAFF], 'admin'));
    Route::middleware([PermissionNames::middleware([PermissionNames::EDIT_STAFF], 'admin')])->group(function () {
        Route::put('/api/staff/{id}', [StaffController::class, 'update']);
        Route::patch('/api/staff/{id}/restore', [StaffController::class, 'restore']);
        Route::patch('/api/staff/{id}/toggle-status', [StaffController::class, 'toggleStatus']);
        Route::post('/api/staff/{id}/roles', [StaffController::class, 'assignRoles']);
        Route::post('/api/staff/{id}/permissions', [StaffController::class, 'assignPermissions']);
    });
    Route::delete('/api/staff/{id}', [StaffController::class, 'destroy'])->middleware(PermissionNames::middleware([PermissionNames::DELETE_STAFF], 'admin'));

    // Plans management - granular per-action permissions
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_PLANS], 'admin')])->group(function () {
        Route::get('/api/plans', [PlanController::class, 'index']);
        Route::get('/api/plans/{id}', [PlanController::class, 'show']);
    });
    Route::post('/api/plans', [PlanController::class, 'store'])->middleware(PermissionNames::middleware([PermissionNames::CREATE_PLANS], 'admin'));
    Route::put('/api/plans/{id}', [PlanController::class, 'update'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_PLANS], 'admin'));
    Route::delete('/api/plans/{id}', [PlanController::class, 'destroy'])->middleware(PermissionNames::middleware([PermissionNames::DELETE_PLANS], 'admin'));

    // Feature flags - managed as a plan sub-feature
    Route::middleware([PermissionNames::middleware([PermissionNames::MANAGE_FEATURE_FLAGS], 'admin')])->group(function () {
        Route::get('/api/feature-flags', [FeatureFlagController::class, 'index']);
        Route::post('/api/feature-flags', [FeatureFlagController::class, 'store']);
        Route::get('/api/feature-flags/{id}', [FeatureFlagController::class, 'show']);
        Route::put('/api/feature-flags/{id}', [FeatureFlagController::class, 'update']);
        Route::delete('/api/feature-flags/{id}', [FeatureFlagController::class, 'destroy']);
    });

    // Payment methods management - granular per-action permissions
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_PAYMENT_METHODS], 'admin'), 'payment.rate.limit'])->group(function () {
        Route::get('/api/payment-methods', [PaymentMethodController::class, 'index']);
        Route::get('/api/payment-methods/{id}', [PaymentMethodController::class, 'show']);
    });
    Route::middleware([PermissionNames::middleware([PermissionNames::CREATE_PAYMENT_METHODS], 'admin'), 'payment.rate.limit'])->group(function () {
        Route::post('/api/payment-methods', [PaymentMethodController::class, 'store']);
    });
    Route::middleware([PermissionNames::middleware([PermissionNames::EDIT_PAYMENT_METHODS], 'admin'), 'payment.rate.limit'])->group(function () {
        Route::put('/api/payment-methods/{id}', [PaymentMethodController::class, 'update']);
        Route::patch('/api/payment-methods/{id}/toggle-active', [PaymentMethodController::class, 'toggleActive']);
    });
    Route::delete('/api/payment-methods/{id}', [PaymentMethodController::class, 'destroy'])->middleware(PermissionNames::middleware([PermissionNames::DELETE_PAYMENT_METHODS], 'admin'), 'payment.rate.limit');

    // Tenant registry card projection - masked summary only; cards stay in Stripe.
    Route::middleware([PermissionNames::middleware([PermissionNames::EDIT_PAYMENT_METHODS], 'admin'), 'payment.rate.limit'])->group(function () {
        Route::post('/api/tenants/{tenant}/payment-methods/refresh', [TenantPaymentCardController::class, 'refresh'])
            ->name('admin.tenants.payment-card.refresh');
        Route::post('/api/tenants/{tenant}/billing-portal', [TenantPaymentCardController::class, 'portal'])
            ->name('admin.tenants.payment-card.portal');
    });

    // Impersonation (God Mode) - requires 'impersonate tenants' permission
    Route::middleware([PermissionNames::middleware([PermissionNames::IMPERSONATE_TENANTS], 'admin'), 'impersonation.expiry'])->group(function () {
        Route::post('/api/impersonate', [ImpersonationController::class, 'start']);
        Route::post('/api/impersonate/stop', [ImpersonationController::class, 'stop']);
    });

    // Role & Permission management - granular per-action permissions
    Route::get('/api/roles', [RolePermissionController::class, 'indexRoles'])->middleware(PermissionNames::middleware([PermissionNames::VIEW_ROLES], 'admin'));
    Route::post('/api/roles', [RolePermissionController::class, 'storeRole'])->middleware(PermissionNames::middleware([PermissionNames::CREATE_ROLES], 'admin'));
    Route::put('/api/roles/{id}', [RolePermissionController::class, 'updateRole'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_ROLES], 'admin'));
    Route::delete('/api/roles/{id}', [RolePermissionController::class, 'destroyRole'])->middleware(PermissionNames::middleware([PermissionNames::DELETE_ROLES], 'admin'));

    Route::get('/api/permissions', [RolePermissionController::class, 'indexPermissions'])->middleware(PermissionNames::middleware([PermissionNames::VIEW_PERMISSIONS], 'admin'));
    Route::post('/api/permissions', [RolePermissionController::class, 'storePermission'])->middleware(PermissionNames::middleware([PermissionNames::CREATE_PERMISSIONS], 'admin'));
    Route::put('/api/permissions/{id}', [RolePermissionController::class, 'updatePermission'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_PERMISSIONS], 'admin'));
    Route::delete('/api/permissions/{id}', [RolePermissionController::class, 'destroyPermission'])->middleware(PermissionNames::middleware([PermissionNames::DELETE_PERMISSIONS], 'admin'));

    // Subscription management - read + payment actions
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_SUBSCRIPTIONS], 'admin')])->group(function () {
        Route::get('/api/subscriptions', [SubscriptionController::class, 'index']);
        Route::get('/api/subscriptions/{id}', [SubscriptionController::class, 'show']);
        Route::get('/api/subscriptions/{id}/payments', [SubscriptionPaymentController::class, 'index']);
    });
    Route::middleware([PermissionNames::middleware([PermissionNames::MANAGE_SUBSCRIPTION_PAYMENTS], 'admin')])->group(function () {
        Route::post('/api/subscriptions/{id}/payments', [SubscriptionPaymentController::class, 'store']);
        Route::put('/api/subscriptions/{id}/payments/{paymentId}', [SubscriptionPaymentController::class, 'update']);
    });

    // Activity Logs - requires 'view activity logs' permission
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_ACTIVITY_LOGS], 'admin')])->group(function () {
        Route::get('/api/activity-logs', [ActivityLogController::class, 'index']);
        Route::get('/api/activity-logs/log-names', [ActivityLogController::class, 'logNames']);
        Route::get('/api/activity-logs/causers', [ActivityLogController::class, 'causers']);
        Route::get('/api/activity-logs/{id}', [ActivityLogController::class, 'show']);
    });

    // Global settings - granular read/write permissions
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_SETTINGS], 'admin')])->group(function () {
        Route::get('/api/settings', [SettingController::class, 'index']);
        Route::get('/api/settings/{key}', [SettingController::class, 'get']);
        Route::get('/api/currencies', [CurrencyController::class, 'index']);
    });
    Route::put('/api/settings', [SettingController::class, 'update'])->middleware(PermissionNames::middleware([PermissionNames::EDIT_SETTINGS], 'admin'));

    // Reference data - any role that can view prices needs exchange rates
    Route::get('/api/exchange-rates', [ExchangeRateController::class, 'index'])
        ->middleware(PermissionNames::middleware([PermissionNames::VIEW_PLANS, PermissionNames::VIEW_SUBSCRIPTIONS, PermissionNames::CREATE_TENANTS, PermissionNames::EDIT_TENANTS], 'admin'));

    // Data export - POST uses ExportRequest for entity-level authorization.
    // Route-level permission middleware acts as a safety net covering all exportable entities.
    Route::post('/api/export/{entity}', [ExportController::class, 'export'])
        ->middleware(PermissionNames::middleware([PermissionNames::VIEW_TENANTS, PermissionNames::VIEW_SUBSCRIPTIONS, PermissionNames::VIEW_STAFF, PermissionNames::VIEW_PLANS, PermissionNames::VIEW_ACTIVITY_LOGS], 'admin'));
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_TENANTS], 'admin')])->group(function () {
        Route::get('/api/export/download/{filename}', [ExportController::class, 'download']);
        Route::get('/api/export/status/{jobId}', [ExportController::class, 'status']);
    });

    // Tenant resource usage metrics - read-level tenant access
    Route::middleware([PermissionNames::middleware([PermissionNames::VIEW_TENANTS], 'admin')])->group(function () {
        Route::get('/api/resource-usage', [TenantMetricsController::class, 'index']);
        Route::get('/api/resource-usage/summary', [TenantMetricsController::class, 'summary']);
        Route::get('/api/resource-usage/{tenantId}/history', [TenantMetricsController::class, 'history']);
        Route::get('/api/resource-usage/{tenantId}', [TenantMetricsController::class, 'show']);
    });
});
