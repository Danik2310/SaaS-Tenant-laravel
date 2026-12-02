import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import SyncIcon from '@mui/icons-material/Sync';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';

const statusMotion = {
    '@keyframes refreshStatusIn': {
        from: { opacity: 0, transform: 'translateY(-2px)' },
        to: { opacity: 1, transform: 'translateY(0)' },
    },
    '@keyframes refreshStatusFade': {
        from: { opacity: 0 },
        to: { opacity: 1 },
    },
    animation: 'refreshStatusIn 150ms cubic-bezier(0.23, 1, 0.32, 1) both',
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'refreshStatusFade 140ms linear both',
    },
};

const spinSx = {
    '@keyframes refreshSpin': {
        to: { transform: 'rotate(360deg)' },
    },
    animation: 'refreshSpin 900ms linear infinite',
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'none',
    },
};

export default function RefreshStatus({
    refreshing,
    label = 'Updating…',
    updatedLabel = 'Updated',
    minVisibleMs = 320,
    updatedMs = 1800,
}) {
    const prefersReducedMotion = usePrefersReducedMotion();
    const [phase, setPhase] = useState('idle');
    const startedAtRef = useRef(0);
    const wasRefreshingRef = useRef(false);
    const minTimerRef = useRef(null);
    const updatedTimerRef = useRef(null);

    useEffect(() => {
        if (refreshing) {
            wasRefreshingRef.current = true;
            startedAtRef.current = Date.now();
            window.clearTimeout(minTimerRef.current);
            window.clearTimeout(updatedTimerRef.current);
            setPhase('updating');
            return undefined;
        }

        if (!wasRefreshingRef.current) return undefined;
        wasRefreshingRef.current = false;

        const elapsed = Date.now() - startedAtRef.current;
        const delay = Math.max(0, minVisibleMs - elapsed);

        minTimerRef.current = window.setTimeout(() => {
            setPhase('updated');
            updatedTimerRef.current = window.setTimeout(() => setPhase('idle'), updatedMs);
        }, delay);

        return () => window.clearTimeout(minTimerRef.current);
    }, [refreshing, minVisibleMs, updatedMs]);

    useEffect(() => () => {
        window.clearTimeout(minTimerRef.current);
        window.clearTimeout(updatedTimerRef.current);
    }, []);

    return (
        <Box
            data-testid="refresh-status"
            data-state={phase}
            sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 20 }}
        >
            {phase !== 'idle' && (
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, ...statusMotion }}>
                    {phase === 'updating' ? (
                        <SyncIcon
                            sx={{
                                fontSize: 13,
                                color: 'text.secondary',
                                ...(prefersReducedMotion ? {} : spinSx),
                            }}
                        />
                    ) : (
                        <CheckCircleIcon sx={{ fontSize: 14, color: 'success.main' }} />
                    )}
                    <Typography
                        variant="caption"
                        sx={{
                            color: phase === 'updating' ? 'text.secondary' : 'success.main',
                            fontWeight: 600,
                            lineHeight: 1.2,
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {phase === 'updating' ? label : updatedLabel}
                    </Typography>
                </Box>
            )}
        </Box>
    );
}
