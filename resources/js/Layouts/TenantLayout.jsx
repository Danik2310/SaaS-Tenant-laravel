import React, { useState, useCallback } from 'react';
import { usePage, router } from '@inertiajs/react';
import { alpha, useTheme } from '@mui/material/styles';
import useTenantLogout from '@/hooks/useTenantLogout';
import Wordmark from '@/Components/BrandLogo';
import DashboardIcon from '@mui/icons-material/Dashboard';
import InventoryIcon from '@mui/icons-material/Inventory';
import CategoryIcon from '@mui/icons-material/Category';
import WarehouseIcon from '@mui/icons-material/Warehouse';
import MoveUpIcon from '@mui/icons-material/MoveUp';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PaymentsIcon from '@mui/icons-material/Payments';
import SettingsIcon from '@mui/icons-material/Settings';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuOpenIcon from '@mui/icons-material/MenuOpen';
import GodModeIndicator from '@/Components/GodModeIndicator';
import NotificationsBell from '@/Components/NotificationsBell';

const navItems = [
    { id: 'tenant.dashboard', label: 'Dashboard', icon: <DashboardIcon />, section: 'Main' },
    { id: 'tenant.products.index', label: 'Products', icon: <InventoryIcon />, section: 'Inventory', permission: 'manage products' },
    { id: 'tenant.categories.index', label: 'Categories', icon: <CategoryIcon />, section: 'Inventory', permission: 'manage categories' },
    { id: 'tenant.warehouses.index', label: 'Warehouses', icon: <WarehouseIcon />, section: 'Inventory', permission: 'manage inventory' },
    { id: 'tenant.inventory.index', label: 'Movements', icon: <MoveUpIcon />, section: 'Inventory', permission: 'manage inventory' },
    { id: 'billing.payments.index', label: 'Payments', icon: <ReceiptLongIcon />, section: 'Billing', permission: 'manage payments' },
    { id: 'tenant.settings.index', label: 'Settings', icon: <SettingsIcon />, section: 'System', activePattern: 'tenant.settings' },
    { id: 'tenant.currency.settings', label: 'Currency', icon: <PaymentsIcon />, section: 'System', permission: 'manage settings' },
];

const sectionLabels = { Main: 'Main', Inventory: 'Inventory', Billing: 'Billing', System: 'System' };

const canSee = (item, permissions) =>
    !item.permission || permissions.includes('*') || permissions.includes(item.permission);

const TenantLayout = React.memo(function TenantLayout({ children }) {
    const { auth } = usePage().props;
    const permissions = auth?.permissions ?? [];
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const { palette } = useTheme();

    const white = palette.common.white;
    const ink = palette.ink.main;
    const inkSoft = palette.ink.soft;
    const brand = palette.brand[500];
    const line = alpha(white, 0.1);
    const navMuted = alpha(white, 0.65);
    const navDim = alpha(white, 0.55);
    const ledgerRadius = 2;

    const isActive = (routeName) => {
        try {
            return route().current(routeName + '*');
        } catch {
            return false;
        }
    };

    const isItemActive = (item) => isActive(item.activePattern ?? item.id);

    const handleNav = useCallback((routeName) => {
        router.visit(route(routeName));
        setMobileOpen(false);
    }, []);

    const handleLogout = useTenantLogout();

    const sidebarWidth = collapsed ? 64 : 260;

    const navContent = (
        <>
            <div style={{
                padding: collapsed ? '14px 8px' : '18px 20px',
                borderBottom: `1px solid ${line}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'space-between',
                gap: 8,
                minHeight: 68,
            }}>
                {!collapsed && (
                    <div style={{ minWidth: 0 }}>
                        <Wordmark size={32} />
                        <div style={{
                            fontSize: 9,
                            fontWeight: 700,
                            color: navDim,
                            letterSpacing: '0.14em',
                            marginTop: 4,
                            textTransform: 'uppercase',
                        }}>
                            Workspace console
                        </div>
                    </div>
                )}
                <button
                    className="tenant-collapse-toggle"
                    onClick={() => setCollapsed(!collapsed)}
                    aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    style={{
                        alignItems: 'center',
                        background: 'none',
                        border: 'none',
                        color: navDim,
                        cursor: 'pointer',
                        display: 'flex',
                        flexShrink: 0,
                        justifyContent: 'center',
                        padding: 4,
                    }}
                >
                    <MenuOpenIcon sx={{ fontSize: 20, transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                </button>
            </div>

            <nav style={{ flex: 1, padding: '10px 8px', overflowY: 'auto' }}>
                {Object.entries(
                    navItems
                        .filter((item) => canSee(item, permissions))
                        .reduce((acc, item) => {
                            if (!acc[item.section]) acc[item.section] = [];
                            acc[item.section].push(item);
                            return acc;
                        }, {})
                ).map(([section, items]) => (
                    <div key={section} style={{ marginBottom: 18 }}>
                        {!collapsed && (
                            <div style={{
                                color: navDim,
                                fontSize: 10,
                                fontWeight: 700,
                                letterSpacing: '0.14em',
                                marginBottom: 6,
                                padding: '0 10px',
                                textTransform: 'uppercase',
                            }}>
                                {sectionLabels[section] ?? section}
                            </div>
                        )}
                        {items.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => handleNav(item.id)}
                                aria-label={item.label}
                                aria-current={isItemActive(item) ? 'page' : undefined}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 10,
                                    width: '100%',
                                    padding: collapsed ? '10px' : '9px 10px',
                                    background: isItemActive(item) ? alpha(brand, 0.14) : 'transparent',
                                    color: isItemActive(item) ? white : navMuted,
                                    border: 'none',
                                    borderRadius: ledgerRadius,
                                    boxShadow: isItemActive(item) ? `inset 2px 0 0 ${brand}` : 'none',
                                    cursor: 'pointer',
                                    fontWeight: isItemActive(item) ? 600 : 500,
                                    fontSize: 13,
                                    textAlign: 'left',
                                    marginBottom: 2,
                                    justifyContent: collapsed ? 'center' : 'flex-start',
                                    transition: 'background-color 150ms ease-out, color 150ms ease-out',
                                }}
                                onMouseEnter={(e) => {
                                    if (!isItemActive(item)) {
                                        e.currentTarget.style.background = inkSoft;
                                        e.currentTarget.style.color = white;
                                    }
                                }}
                                onMouseLeave={(e) => {
                                    if (!isItemActive(item)) {
                                        e.currentTarget.style.background = 'transparent';
                                        e.currentTarget.style.color = navMuted;
                                    }
                                }}
                            >
                                {React.cloneElement(item.icon, { fontSize: 'small' })}
                                {!collapsed && item.label}
                            </button>
                        ))}
                    </div>
                ))}
            </nav>

            <div style={{ padding: collapsed ? '12px 8px' : '16px 20px', borderTop: `1px solid ${line}` }}>
                {!collapsed && (
                    <>
                        <div style={{ fontSize: 13, fontWeight: 600, color: white, marginBottom: 4 }}>
                            {auth?.user?.name}
                        </div>
                        <div style={{ fontSize: 11, color: navDim, marginBottom: 12 }}>
                            {auth?.user?.email}
                        </div>
                    </>
                )}
                <button
                    onClick={handleLogout}
                    aria-label="Logout"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        width: '100%',
                        padding: collapsed ? '10px' : '9px 10px',
                        background: 'transparent',
                        color: palette.error.light,
                        border: `1px solid ${alpha(palette.error.light, 0.3)}`,
                        borderRadius: ledgerRadius,
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 600,
                        justifyContent: collapsed ? 'center' : 'flex-start',
                    }}
                >
                    <LogoutIcon fontSize="small" />
                    {!collapsed && 'Logout'}
                </button>
            </div>
        </>
    );

    return (
        <div style={{ display: 'flex', minHeight: '100vh', background: palette.background.default }}>
            {/* Mobile overlay */}
            {mobileOpen && (
                <div onClick={() => setMobileOpen(false)}
                    style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 998 }} />
            )}

            {/* Mobile sidebar */}
            <aside className="tenant-sidebar-mobile" style={{
                position: 'fixed', top: 0, left: 0, bottom: 0, width: 260,
                background: ink, zIndex: 999,
                transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
                transition: 'transform 0.3s ease',
                display: 'none',
            }}>
                {navContent}
            </aside>

            {/* Desktop sidebar */}
            <aside className="tenant-sidebar-desktop" style={{
                width: sidebarWidth,
                background: ink,
                color: white,
                minHeight: '100vh',
                display: 'flex',
                flexDirection: 'column',
                transition: 'width 0.2s ease',
                borderRight: `1px solid ${line}`,
            }}>
                {navContent}
            </aside>

            {/* Mobile hamburger */}
            <button
                className="tenant-mobile-toggle"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                style={{
                    position: 'fixed', top: 12, left: 12, zIndex: 1000,
                    display: 'none',
                    background: ink, color: white, border: 'none',
                    borderRadius: ledgerRadius, padding: 8, cursor: 'pointer',
                }}
            >
                <MenuOpenIcon />
            </button>

            {/* Main content */}
            <main style={{ flex: 1, minWidth: 0, padding: '24px 32px' }}>
                <div style={{ maxWidth: 1280, margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
                        <NotificationsBell />
                    </div>
                    {children}
                </div>
            </main>

            <GodModeIndicator />

            <style>{`
                @media (max-width: 900px) {
                    .tenant-sidebar-desktop { display: none !important; }
                    .tenant-sidebar-mobile { display: block !important; }
                    .tenant-mobile-toggle { display: flex !important; }
                    .tenant-collapse-toggle { display: none !important; }
                    main { padding: 16px !important; }
                }
            `}</style>
        </div>
    );
});

export default TenantLayout;
