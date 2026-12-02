import { useEffect, useRef } from 'react';
import Box from '@mui/material/Box';

const valueMotion = {
    '@keyframes metricValueIn': {
        from: { opacity: 0, transform: 'translateY(3px)' },
        to: { opacity: 1, transform: 'translateY(0)' },
    },
    '@keyframes metricValueFade': {
        from: { opacity: 0 },
        to: { opacity: 1 },
    },
    animation: 'metricValueIn 180ms cubic-bezier(0.23, 1, 0.32, 1) both',
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'metricValueFade 140ms linear both',
    },
};

export default function AnimatedValue({ value, sx, ...props }) {
    const mountedRef = useRef(false);

    useEffect(() => {
        mountedRef.current = true;
    }, []);

    return (
        <Box
            key={String(value)}
            component="span"
            sx={{
                display: 'inline-block',
                ...(mountedRef.current ? valueMotion : null),
                ...sx,
            }}
            {...props}
        >
            {value}
        </Box>
    );
}
