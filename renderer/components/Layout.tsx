import React, { useState } from 'react'
import { Box } from '@mui/material'
import Sidebar from './Sidebar'
import Header from './Header'
import MainContent from './MainContent'
import { AuthProvider } from './AuthContext'
import ConfigRequiredModal from './ConfigRequiredModal'
import LicenceInactiveModal from './LicenceInactiveModal'
import UpdateModal from './UpdateModal'

type LayoutProps = {
  children: React.ReactNode
}

export default function Layout({ children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen)
  }

  return (
    <AuthProvider>
      <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', bgcolor: '#f5f7fa' }}>
        {/* Header en haut */}
        <Header onMenuClick={handleDrawerToggle} />
        {/* Sidebar et Main Content en dessous */}
        <Box sx={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          <Sidebar mobileOpen={mobileOpen} onDrawerToggle={handleDrawerToggle} />
          <MainContent>{children}</MainContent>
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
