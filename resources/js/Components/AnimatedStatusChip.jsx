import { useState } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import MuiTooltip from '@mui/material/Tooltip';

const statusLabelMotion = {
    '@keyframes statusLabelIn': {
        from: { opacity: 0.45, transform: 'translateY(2px)' },
        to: { opacity: 1, transform: 'translateY(0)' },
    },
    '@keyframes statusLabelFade': {
        from: { opacity: 0.45 },
        to: { opacity: 1 },
    },
    animation: 'statusLabelIn 160ms cubic-bezier(0.23, 1, 0.32, 1) both',
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'statusLabelFade 140ms linear both',
    },
};

const statusChipBaseSx = {
    justifyContent: 'center',
    minWidth: 84,
    transition: 'background-color 180ms ease-out, color 180ms ease-out',
};

export default function AnimatedStatusChip({ value, sx, tooltip, ...props }) {
    const [previousValue, setPreviousValue] = useState(value);
    const [animate, setAnimate] = useState(false);

    if (value !== previousValue) {
        setPreviousValue(value);
        setAnimate(true);
    }

    return (
        <MuiTooltip
            title={tooltip || undefined}
            disableHoverListener={!tooltip}
            disableFocusListener={!tooltip}
            disableTouchListener={!tooltip}
        >
            <Chip
                size="small"
                label={(
                    <Box
                        component="span"
                        key={String(value)}
                        sx={{
                            display: 'inline-block',
                            ...(animate ? statusLabelMotion : null),
                        }}
                    >
                        {value}
                    </Box>
                )}
                sx={{ ...statusChipBaseSx, ...sx }}
                {...props}
            />
        </MuiTooltip>
    );
}
