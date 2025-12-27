import React, { useEffect } from 'react'
import {
    Box,
    Typography,
    Divider,
    useTheme,
    useMediaQuery,
    IconButton,
} from '@mui/material'
import {
    Business as BusinessIcon,
    LocationOn as LocationOnIcon,
    CalendarToday as CalendarTodayIcon,
    Menu as MenuIcon,
} from '@mui/icons-material'
import { getUser } from '../lib/api'
import { useRouter } from 'next/router'
import { useAuth } from './AuthContext'
import { User } from '../lib/types'

const headerHeight = 56

type HeaderProps = {
    onMenuClick?: () => void
}

export default function Header({ onMenuClick }: HeaderProps) {
    const router = useRouter()
    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('md'))
    const [mounted, setMounted] = React.useState(false)
    const { user: contextUser } = useAuth()
    
    useEffect(() => {
        setMounted(true)
    }, [])
    
    // Use context user if available, otherwise fallback to localStorage user
    // Only access localStorage after mount to avoid hydration mismatch
    const user = contextUser || (mounted ? getUser<User>() : null)

    // Licence status
    const isLicenceActive = user?.customer?.is_licence_activated ?? false
    const licenceExpiration = user?.customer?.licence_expiration

    const getLicenceDisplayInfo = () => {
        if (!licenceExpiration) {
            return { text: 'Non définie', color: '#666666' }
        }
        try {
            const date = new Date(licenceExpiration)
            if (isNaN(date.getTime())) {
                return { text: 'Date invalide', color: '#666666' }
            }

            const now = new Date()
            date.setHours(0, 0, 0, 0)
            now.setHours(0, 0, 0, 0)
            
            const diffTime = date.getTime() - now.getTime()
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

            let text = date.toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
            })
            let color = '#666666'

            if (diffDays >= 0 && diffDays < 30) {
                text = `dans ${diffDays} jour${diffDays > 1 ? 's' : ''}`
                if (diffDays < 10) {
                    color = '#ef4444'
                }
            }

            return { text, color }
        } catch {
            return { text: 'Date invalide', color: '#666666' }
        }
    }

    const { text: expirationText, color: expirationColor } = getLicenceDisplayInfo()

    return (
        <Box
            sx={{
                width: '100%',
                height: `${headerHeight}px`,
                bgcolor: '#ffffff',
                borderBottom: '1px solid #e5e7eb',
                display: 'flex',
                alignItems: 'stretch',
                position: 'relative',
                zIndex: 1000,
            }}
        >
            {/* Logo Section */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: { xs: 1.5, sm: 3 } }}>
                {isMobile && onMenuClick && (
                    <IconButton
                        onClick={onMenuClick}
                        sx={{
                            color: '#333333',
                            mr: 1,
                        }}
                    >
                        <MenuIcon />
                    </IconButton>
                )}
                <Box
                    sx={{
                        width: { xs: 32, sm: 40 },
                        height: { xs: 32, sm: 40 },
                        borderRadius: 1,
                        bgcolor: '#1e3a5f',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                        overflow: 'hidden',
                    }}
                >
                    <Box
                        sx={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '50%',
                            bgcolor: '#2563eb',
                            borderBottomLeftRadius: '50%',
                            borderBottomRightRadius: '50%',
                        }}
                    />
                    <Box
                        sx={{
                            position: 'absolute',
                            bottom: 4,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: { xs: 12, sm: 16 },
                            height: { xs: 12, sm: 16 },
                            borderRadius: '50%',
                            bgcolor: '#3b82f6',
                            border: '2px solid #ffffff',
                        }}
                    />
                </Box>
                <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333', fontSize: { xs: '0.875rem', sm: '1rem' }, display: { xs: 'none', sm: 'block' } }}>
                   FNE CONNECT
                </Typography>
            </Box>

            {/* Right Section */}
            <Box sx={{ flexGrow: 1 }} />
            {mounted && (
                <Box sx={{ display: 'flex', alignItems: 'stretch', height: '100%', overflow: 'hidden' }}>
                    {/* Company Identity (Logo OR Name) */}
                    {!isMobile && (
                        user?.customer?.logo?.url ? (
                            <>
                                <Box
                                    sx={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 1,
                                        px: { xs: 1, sm: 2 },
                                        height: '100%',
                                        // borderLeft: '1px solid #e5e7eb',
                                    }}
                                >
                                    <Box
                                        component="img"
                                        src={user.customer.logo.url}
                                        alt="Logo"
                                        sx={{
                                            height: 32,
                                            maxWidth: 120,
                                            objectFit: 'contain',
                                        }}
                                    />
                                </Box>
                            </>
                        ) : user?.customer?.company_name ? (
                            <>
                                <Box
                                    sx={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 1,
                                        px: { xs: 1, sm: 2 },
                                        height: '100%',
                                        // borderLeft: '1px solid #e5e7eb',
                                    }}
                                >
                                    <BusinessIcon sx={{ fontSize: { xs: 16, sm: 18 }, color: '#666666' }} />
                                    <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, color: '#666666', fontWeight: 500, display: { xs: 'none', md: 'block' } }}>
                                        {user.customer.company_name}
                                    </Typography>
                                </Box>
                            </>
                        ) : null
                    )}
                    {/* Company Address */}
                    {!isMobile && user?.customer?.adress && (
                        <>
                            <Box
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    px: { xs: 1, sm: 2 },
                                    height: '100%',
                                }}
                            >
                                <LocationOnIcon sx={{ fontSize: { xs: 16, sm: 18 }, color: '#666666' }} />
                                <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, color: '#666666', display: { xs: 'none', lg: 'block' } }}>
                                    {user.customer.adress}
                                </Typography>
                            </Box>
                        </>
                    )}
                    {/* Licence Status */}
                    {!isMobile && (
                        <>
                            <Box
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    px: { xs: 1, sm: 2 },
                                    height: '100%',
                                }}
                            >
                                <Box
                                    sx={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        bgcolor: isLicenceActive ? '#10b981' : '#ef4444',
                                        ...(isLicenceActive && {
                                            animation: 'blink 1s infinite',
                                        }),
                                    }}
                                />
                                <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, color: '#666666', display: { xs: 'none', sm: 'block' } }}>
                                    Licence {isLicenceActive ? 'Active' : 'Inactive'}
                                </Typography>
                            </Box>
                        </>
                    )}
                    {/* Licence Expiration */}
                    {!isMobile && isLicenceActive && (
                        <>
                            <Box
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    px: { xs: 1, sm: 2 },
                                    height: '100%',
                                }}
                            >
                                <CalendarTodayIcon sx={{ fontSize: { xs: 16, sm: 18 }, color: '#666666' }} />
                                <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, color: expirationColor }}>
                                    Expiration: {expirationText}
                                </Typography>
                            </Box>
                            {/* <Divider orientation="vertical" flexItem sx={{ borderColor: '#e5e7eb', display: { xs: 'none', lg: 'block' } }} /> */}
                        </>
                    )}
                    {/* User Menu removed; moved to Sidebar */}
                </Box>
            )}
        </Box>
    )
}
