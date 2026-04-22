import React, { useState } from 'react'
import { Box, Typography, Button } from '@mui/material'
import { Warning as WarningIcon } from '@mui/icons-material'
import Sidebar from './Sidebar'
import Header from './Header'
import MainContent from './MainContent'
import { AuthProvider } from './AuthContext'
import ConfigRequiredModal from './ConfigRequiredModal'
import LicenceInactiveModal from './LicenceInactiveModal'
import UpdateModal from './UpdateModal'
import { useNetwork } from '../hooks/useNetwork'

type LayoutProps = {
  children: React.ReactNode
}

export default function Layout({ children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { netQuality, isRetrying, retryConnection } = useNetwork()

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen)
  }

  return (
    <AuthProvider>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', bgcolor: '#f5f7fa' }}>
        {/* Header en haut */}
        <Header onMenuClick={handleDrawerToggle} />
        {/* Sidebar et Main Content en dessous */}
        <Box sx={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <Sidebar mobileOpen={mobileOpen} onDrawerToggle={handleDrawerToggle} />
          <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative' }}>
            {netQuality === 'none' && (
                <Box
                    sx={{
                        width: '100%',
                        bgcolor: '#fff7ed',
                        borderBottom: '1px solid #fdba74',
                        color: '#9a3412',
                        px: 2,
                        py: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 1,
                        zIndex: 10,
                    }}
                >
                    <WarningIcon sx={{ fontSize: 20, color: '#ea580c' }} />
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        Il semble que nous ayons perdu accès au réseau. Vérifiez votre connexion internet et réessayer.
                    </Typography>
                    <Button
                        variant="text"
                        size="small"
                        onClick={retryConnection}
                        disabled={isRetrying}
                        sx={{ 
                            minWidth: 'auto', 
                            p: 0.5, 
                            ml: 1, 
                            color: '#9a3412', 
                            textTransform: 'none',
                            textDecoration: 'underline',
                            '&:hover': { bgcolor: 'transparent', textDecoration: 'none' }
                        }}
                    >
                        {isRetrying ? 'Test...' : 'Réessayer'}
                    </Button>
                </Box>
            )}
            <MainContent>{children}</MainContent>
          </Box>
        </Box>
        {/* Configuration Required Modal */}
        <ConfigRequiredModal />
        {/* Licence Inactive Modal */}
        <LicenceInactiveModal />
        {/* Update Modal */}
        <UpdateModal />
      </Box>
    </AuthProvider>
  )
}
