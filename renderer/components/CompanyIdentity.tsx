import React, { useState, useEffect } from 'react'
import { Box, Typography, Skeleton } from '@mui/material'
import { User } from '../lib/types'
import { getUser } from '../lib/api'
import { useAuth } from './AuthContext'

export default function CompanyIdentity() {
    const [mounted, setMounted] = useState(false)

    useEffect(() => {
        setMounted(true)
    }, [])

    if (!mounted) {
        return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: '0 0 auto' }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <Skeleton variant="text" width={80} height={20} />
                    <Skeleton variant="text" width={120} height={15} />
                </Box>
                <Skeleton variant="rectangular" width={100} height={50} sx={{ borderRadius: 0.5 }} />
            </Box>
        )
    }

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: '0 0 auto' }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <Typography sx={{ fontSize: '0.9rem', color: '#1a1a1a', fontWeight: 700, lineHeight: 1.2 }}>
                    e-SPHERE
                </Typography>
                <Typography sx={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 500, mt: 0.25 }}>
                    Abidjan Côte d'Ivoire
                </Typography>
            </Box>
            
            <Box sx={{ position: 'relative', height: 50, width: 100, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <Box
                    component="img"
                    src="/images/logo_esphere.png"
                    alt="Logo e-SPHERE"
                    sx={{
                        height: 50,
                        maxWidth: 100,
                        objectFit: 'contain',
                        border: '1px solid #e2e8f0',
                        borderRadius: 0.5,
                        p: 0.5,
                        bgcolor: '#ffffff',
                    }}
                />
            </Box>
        </Box>
    )
}
