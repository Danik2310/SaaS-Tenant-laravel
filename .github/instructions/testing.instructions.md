---
applyTo: "tests/**/*.php, resources/js/**/*.{test,spec}.{js,jsx,ts,tsx}"
---

# Testing instructions

Use the repo’s test conventions and CI rules.

- Prefer the tenant test helpers: `createTestTenant()`, `initializeTenant($tenant)`, and `forgetTenant()`.
- Do not reimplement teardown logic already handled by `Tests\TestCase`.
- PHP tests in CI are explicitly sharded in `.github/workflows/ci.yml`; every new `*Test.php` file must be assigned to exactly one shard.
- New features should include or update a focused test that exercises the changed behavior.
- For tenant flows, initialize tenant context before assertions and end it cleanly.
- Inertia responses should be asserted as Inertia pages, not by raw HTML fragments.
- Tests that provision real tenant databases or wipe the central schema belong in the `slow` group: add `#[Group('slow')]` to the class. `composer test:fast` skips them; CI and `composer test:slow` still run them.
- Vitest keeps the default pool and `isolate: true`; use `pnpm run test:run` for one-shot runs (`pnpm run test` is watch mode).

When adding tests, read the relevant current test file patterns before writing new ones.
