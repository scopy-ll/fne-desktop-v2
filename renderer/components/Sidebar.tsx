import React, { useState } from 'react'

import {
  DialogContentText,
  DialogContent,
  DialogActions,
  useMediaQuery,
  DialogTitle,
  Typography,
  useTheme,
  MenuItem,
  Divider,
  Drawer,
  Dialog,
  Button,
  Menu,
  Box,
} from '@mui/material'

import {
  Description as DescriptionIcon,
  PowerSettingsNew as PowerIcon,
  HeadsetMic as SupportIcon,
  Settings as SettingsIcon,
  People as PeopleIcon,
  Person as PersonIcon,
  WorkspacePremium as WorkspacePremiumIcon,
  RestartAlt as RestartAltIcon,
} from '@mui/icons-material'

import { logout as apiLogout } from '../lib/api'
import { useRouter } from 'next/router'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

type NavItem = {
  label: string
  icon: React.ElementType
  href?: string
}

const sidebarWidth = 280

type SidebarProps = {
  mobileOpen: boolean
  onDrawerToggle: () => void
}

export default function Sidebar({ mobileOpen, onDrawerToggle }: SidebarProps) {
  const router = useRouter()
  const theme = useTheme()
  const { user } = useAuth()
  const showToast = useToast()
  const [profileAnchor, setProfileAnchor] = useState<null | HTMLElement>(null)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [isResetting, setIsResetting] = useState(false)

  const navItems: NavItem[] = [
    { label: 'Factures', icon: DescriptionIcon, href: '/' },
    { label: 'Postes de travail', icon: PeopleIcon, href: '/users' },
    { label: 'Licence', icon: WorkspacePremiumIcon, href: '/licence' },
    { label: 'Configurations', icon: SettingsIcon, href: '/config' },
  ]

  const displayName = user ? `${user.lastname} ${user.firstname}` : 'Utilisateur'

  const openProfileMenu = (e: React.MouseEvent<HTMLElement>) => {
    setProfileAnchor(e.currentTarget)
  }
  const closeProfileMenu = () => setProfileAnchor(null)

  const handleLogoutClick = () => {
    closeProfileMenu()
    setLogoutConfirmOpen(true)
  }
  const handleLogoutConfirm = () => {
    setLogoutConfirmOpen(false)
    apiLogout()
    router.push('/login')
  }
  const handleLogoutCancel = () => {
    setLogoutConfirmOpen(false)
  }

  const handleResetClick = () => {
    closeProfileMenu()
    setResetConfirmOpen(true)
  }

  const handleResetConfirm = async () => {
    setIsResetting(true)
    try {
      // Reset config store (all configs from config page)
      const resetStoreRes = await (window as any).ipc.invoke('reset-store')
      if (resetStoreRes.ok) {
        showToast('Configurations réinitialisées', 'success')
      } else {
        showToast(`Échec de réinitialisation des configurations: ${resetStoreRes.message || 'inconnue'}`, 'error')
      }

      const res = await (window as any).ipc.invoke('clear-sqlite-db')
      if (res && res.ok) {
        showToast('Base locale réinitialisée', 'success')
        try {
          const r2 = await (window as any).ipc.invoke('clear-external-db')
          if (r2 && r2.ok) {
            showToast('Base externe vidée', 'success')
            try {
              const syncRes = await (window as any).ipc.invoke('sync-invoices')
              if (syncRes && syncRes.ok) {
                showToast('Synchronisation des factures terminée', 'success')
              } else {
                showToast(`Échec de synchronisation: ${syncRes?.error || 'inconnue'}`, 'error')
              }
            } catch (e: any) {
              showToast(`Échec de synchronisation: ${e?.message || 'inconnue'}`, 'error')
            }
          } else {
            showToast(`Erreur: ${r2?.error || 'Vidage de la base externe échoué'}`, 'error')
          }
        } catch (e: any) {
          showToast(`Erreur: ${e?.message || 'Vidage de la base externe échoué'}`, 'error')
        }
      } else {
        showToast(`Erreur: ${res?.message || 'Réinitialisation échouée'}`, 'error')
      }
    } catch (e) {
      showToast('Erreur lors de la réinitialisation', 'error')
    }
    setIsResetting(false)
    setResetConfirmOpen(false)
  }

  const handleResetCancel = () => {
    if (!isResetting) {
      setResetConfirmOpen(false)
    }
  }

  const sidebar = (
    <Box
      sx={{
        color: 'white',
        display: 'flex',
        overflow: 'auto',
        width: sidebarWidth,
        bgcolor: '#1e3a5f',
        flexDirection: 'column',
        height: `calc(100vh - ${56}px)`,
        borderRight: '1px solid #e5e7eb',
      }}
    >
      {/* Navigation */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        {navItems.map((item, index) => {
          const Icon = item.icon
          const isActive = router.pathname === item.href
          return (
            <Box
              key={index}
              onClick={() => item.href && router.push(item.href)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                px: 3,
                py: 1.5,
                cursor: 'pointer',
                bgcolor: isActive ? 'rgba(37, 99, 235, 0.3)' : 'transparent',
                '&:hover': {
                  bgcolor: 'rgba(255,255,255,0.05)',
                },
              }}
            >
              <Icon sx={{ fontSize: 20 }} />
              <Typography
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? '#60a5fa' : 'rgba(255,255,255,0.9)',
                }}
              >
                {item.label}
              </Typography>
            </Box>
          )
        })}
      </Box>

      {/* Assistance */}
      <Box
        // onClick={openProfileMenu}
        sx={{
          borderTop: '1px solid rgba(255,255,255,0.1)',
          px: 3,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          cursor: 'pointer',
          '&:hover': {
            bgcolor: 'rgba(255,255,255,0.06)',
          },
        }}
      >
        <SupportIcon sx={{ fontSize: 20 }} />
        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: 'rgba(255,255,255,0.9)' }}>
          Assistance
        </Typography>
      </Box>

      {/* Profile */}
      <Box
        onClick={openProfileMenu}
        sx={{
          // borderTop: '1px solid rgba(255,255,255,0.1)',
          px: 3,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          cursor: 'pointer',
          '&:hover': {
            bgcolor: 'rgba(255,255,255,0.06)',
          },
        }}
      >
        <PersonIcon sx={{ fontSize: 20 }} />
        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: 'rgba(255,255,255,0.9)' }}>
          {displayName}
        </Typography>
      </Box>

      <Menu
        anchorEl={profileAnchor}
        open={Boolean(profileAnchor)}
        onClose={closeProfileMenu}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        PaperProps={{
          sx: { mt: -0.5, ml: 2.5, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' },
        }}
      >
        <MenuItem disabled sx={{ py: 1, px: 2 }}>
          <PersonIcon sx={{ fontSize: 18, color: '#1e3a5f', mr: 1.5 }} />
          <Typography sx={{ fontSize: '0.875rem', color: '#1e3a5f' }}>{displayName}</Typography>
        </MenuItem>
        <Divider />
        <MenuItem onClick={handleResetClick} sx={{ py: 1, px: 2 }}>
          <RestartAltIcon sx={{ fontSize: 18, color: '#f59e0b', mr: 1.5 }} />
          <Typography sx={{ fontSize: '0.875rem', color: '#f59e0b' }}>Réinitialiser</Typography>
        </MenuItem>
        <MenuItem onClick={handleLogoutClick} sx={{ py: 1, px: 2 }}>
          <PowerIcon sx={{ fontSize: 18, color: '#ef4444', mr: 1.5 }} />
          <Typography sx={{ fontSize: '0.875rem', color: '#ef4444' }}>Déconnexion</Typography>
        </MenuItem>
      </Menu>

      <Dialog
        open={logoutConfirmOpen}
        onClose={handleLogoutCancel}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 1,
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          },
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <PowerIcon sx={{ color: '#ef4444', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333' }}>
              Confirmer la déconnexion
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem' }}>
            Êtes-vous sûr de vouloir vous déconnecter ?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleLogoutCancel}
            sx={{
              textTransform: 'none',
              color: '#666666',
              '&:hover': {
                bgcolor: '#f5f5f5',
              },
            }}
          >
            Annuler
          </Button>
          <Button
            onClick={handleLogoutConfirm}
            variant="contained"
            sx={{
              textTransform: 'none',
              bgcolor: '#ef4444',
              color: 'white',
              '&:hover': {
                bgcolor: '#dc2626',
              },
            }}
          >
            Déconnexion
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={resetConfirmOpen}
        onClose={handleResetCancel}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 1,
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          },
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <RestartAltIcon sx={{ color: '#f59e0b', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333' }}>
              Réinitialiser les données
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem' }}>
            Êtes-vous sûr de vouloir réinitialiser les configurations et les données ?
            <br />
            Cela effacera toutes les configurations, les données locales, et relancera la synchronisation.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleResetCancel}
            disabled={isResetting}
            sx={{
              textTransform: 'none',
              color: '#666666',
              '&:hover': {
                bgcolor: '#f5f5f5',
              },
            }}
          >
            Annuler
          </Button>
          <Button
            onClick={handleResetConfirm}
            disabled={isResetting}
            variant="contained"
            sx={{
              textTransform: 'none',
              bgcolor: '#f59e0b',
              color: 'white',
              '&:hover': {
                bgcolor: '#d97706',
              },
            }}
          >
            {isResetting ? 'Réinitialisation...' : 'Réinitialiser'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )

  return (
    <Box
      component="nav"
      sx={{
        width: { md: sidebarWidth },
        flexShrink: { md: 0 },
      }}
    >
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onDrawerToggle}
        ModalProps={{
          keepMounted: true,
        }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: sidebarWidth,
            bgcolor: '#1e3a5f',
            height: `calc(100vh - ${56}px)`,
            top: `${56}px`,
            borderRight: '1px solid #e5e7eb',
          },
        }}
      >
        {sidebar}
      </Drawer>
      <Box
        sx={{
          display: { xs: 'none', md: 'block' },
          width: sidebarWidth,
          flexShrink: 0,
        }}
      >
        {sidebar}
      </Box>
    </Box>
  )
}
