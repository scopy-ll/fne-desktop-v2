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
  IconButton,
  Card,
  CardContent,
  Avatar,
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
  Business as BusinessIcon,
  Phone as PhoneIcon,
  WhatsApp as WhatsAppIcon,
  Close as CloseIcon,
  Email as EmailIcon,
  Logout as LogoutIcon,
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
  const [supportAnchor, setSupportAnchor] = useState<null | HTMLElement>(null)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [isResetting, setIsResetting] = useState(false)

  const navItems: NavItem[] = [
    { label: 'Factures', icon: DescriptionIcon, href: '/' },
    ...(user?.tag === 'principal'
      ? [{ label: 'Postes de travail', icon: PeopleIcon, href: '/users' }]
      : []),
    ...(user?.tag === 'principal'
      ? [{ label: 'Licence', icon: WorkspacePremiumIcon, href: '/licence' }]
      : []),
    { label: 'Configurations', icon: SettingsIcon, href: '/config' },
  ]

  const displayName = user ? `${user.lastname} ${user.firstname}` : 'Utilisateur'

  const handleLogoutClick = () => {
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

  const handleSupportOpen = (e: React.MouseEvent<HTMLElement>) => setSupportAnchor(e.currentTarget)
  const handleSupportClose = () => setSupportAnchor(null)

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
      <Box sx={{ flex: 1, overflow: 'auto', py: 2 }}>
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
                mx: 1.5,
                mb: 0.5,
                px: 2,
                py: 1.25,
                cursor: 'pointer',
                borderRadius: '12px',
                bgcolor: isActive ? 'rgba(37, 99, 235, 0.3)' : 'transparent',
                transition: 'all 0.2s',
                '&:hover': {
                  bgcolor: isActive ? 'rgba(37, 99, 235, 0.4)' : 'rgba(255,255,255,0.05)',
                },
              }}
            >
              <Icon sx={{ 
                fontSize: 20,
                color: isActive ? '#60a5fa' : 'rgba(255,255,255,0.7)' 
              }} />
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

      {/* Footer Section */}
      <Box sx={{ mt: 'auto', display: 'flex', flexDirection: 'column' }}>
        <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />
        
        <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {/* Company Info */}
          {user?.customer && (
            <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 2 }}>
              <Box sx={{ 
                width: 36, 
                height: 36, 
                borderRadius: 0.5, 
                bgcolor: '#f1f5f9', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                overflow: 'hidden',
                border: '1px solid rgba(255,255,255,0.1)'
              }}>
                {user.customer.logo?.url ? (
                  <Box component="img" src={user.customer.logo.url} sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (
                  <BusinessIcon sx={{ fontSize: 20, color: '#64748b' }} />
                )}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, color: 'white', lineHeight: 1.2 }}>
                  {user.customer.company_name}
                </Typography>
                <Typography sx={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.customer.adress}
                </Typography>
              </Box>
            </Box>
          )}

          {/* User Info */}
          <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar 
              sx={{ 
                width: 36, 
                height: 36, 
                bgcolor: 'rgba(255,255,255,0.1)', 
                fontSize: '1rem',
                fontWeight: 600,
                color: 'white'
              }}
            >
              {user?.firstname?.charAt(0) || 'U'}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, color: 'white', lineHeight: 1.2 }}>
                {displayName}
              </Typography>
              <Typography sx={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.username || 'Utilisateur'}
              </Typography>
            </Box>
          </Box>
        </Box>

        <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />

        <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {/* Assistance */}
          <Box
            onClick={handleSupportOpen}
            sx={{
              px: 2,
              py: 1.25,
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              cursor: 'pointer',
              borderRadius: '12px',
              '&:hover': {
                bgcolor: 'rgba(255,255,255,0.06)',
              },
            }}
          >
            <SupportIcon sx={{ fontSize: 20, color: 'rgba(255,255,255,0.7)' }} />
            <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: 'rgba(255,255,255,0.9)' }}>
              Assistance
            </Typography>
          </Box>

          {/* Logout */}
          <Box
            onClick={handleLogoutClick}
            sx={{
              px: 2,
              py: 1.5,
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              cursor: 'pointer',
              borderRadius: '12px',
              color: '#ef4444',
              '&:hover': {
                bgcolor: 'rgba(239, 68, 68, 0.1)',
              },
            }}
          >
            <LogoutIcon sx={{ fontSize: 20 }} />
            <Typography sx={{ fontSize: '0.875rem', fontWeight: 600 }}>
              Déconnexion
            </Typography>
          </Box>
        </Box>
      </Box>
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

      <Dialog
        open={logoutConfirmOpen}
        onClose={handleLogoutCancel}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle
          sx={{
            borderBottom: '1px solid #fee2e2',
            bgcolor: '#fef2f2',
            py: 2
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <PowerIcon sx={{ color: '#ef4444', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#b91c1c' }}>
              Confirmer la déconnexion
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#64748b', fontSize: '0.875rem' }}>
            Êtes-vous sûr de vouloir vous déconnecter ?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button
            onClick={handleLogoutCancel}
            variant="outlined"
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              borderColor: '#e2e8f0',
              color: '#64748b',
              '&:hover': {
                bgcolor: '#f8fafc',
                borderColor: '#cbd5e1'
              }
            }}
          >
            Annuler
          </Button>
          <Button
            onClick={handleLogoutConfirm}
            variant="contained"
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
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
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle
          sx={{
            borderBottom: '1px solid #ffedd5',
            bgcolor: '#fff7ed',
            py: 2
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <RestartAltIcon sx={{ color: '#d97706', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#9a3412' }}>
              Réinitialiser les données
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#64748b', fontSize: '0.875rem' }}>
            Êtes-vous sûr de vouloir réinitialiser les configurations et les données ?
            <br />
            Cela effacera toutes les configurations, les données locales, et relancera la synchronisation.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button
            onClick={handleResetCancel}
            disabled={isResetting}
            variant="outlined"
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              borderColor: '#e2e8f0',
              color: '#64748b',
              '&:hover': {
                bgcolor: '#f8fafc',
                borderColor: '#cbd5e1'
              }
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
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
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

      {/* Support Menu */}
      <Menu
        anchorEl={supportAnchor}
        open={Boolean(supportAnchor)}
        onClose={handleSupportClose}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        PaperProps={{
          sx: { 
            mt: -0.5, 
            ml: 2.5, 
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 260,
            borderRadius: 1.5,
          },
        }}
      >
        <MenuItem disabled sx={{ py: 1.5, px: 2, opacity: '1 !important' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <SupportIcon sx={{ color: '#1e3a5f', fontSize: 20 }} />
            <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, color: '#1e3a5f' }}>
              Assistance Technique
            </Typography>
          </Box>
        </MenuItem>
        
        <Divider />
        
        {[
          { name: 'Support Ligne 1', contact: '+225 05 66 39 87 81', contactRaw: '+2250566398781', type: 'phone' },
          { name: 'Support Ligne 2', contact: '+225 07 79 32 79 26', contactRaw: '+2250779327926', type: 'phone' },
          { name: 'Email Support', contact: 'contact@-sphereci.com', type: 'email' },
        ].map((item, index) => (
          <MenuItem 
            key={index}
            onClick={() => {
              if (item.type === 'phone') {
                window.location.href = `tel:${item.contactRaw}`
              } else {
                window.location.href = `mailto:${item.contact}?subject=Demande d'assistance - e-FANEL`
              }
              handleSupportClose()
            }}
            sx={{ py: 1.5, px: 2 }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%' }}>
              <Box sx={{ 
                width: 32, 
                height: 32, 
                borderRadius: '50%', 
                bgcolor: '#f1f5f9', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center' 
              }}>
                {item.type === 'phone' ? (
                  <PhoneIcon sx={{ color: '#2563eb', fontSize: 18 }} />
                ) : (
                  <EmailIcon sx={{ color: '#1e3a5f', fontSize: 18 }} />
                )}
              </Box>
              <Box>
                <Typography sx={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e293b' }}>
                  {item.name}
                </Typography>
                <Typography sx={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {item.contact}
                </Typography>
              </Box>
            </Box>
          </MenuItem>
        ))}

        <Divider />
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontSize: '0.65rem', color: '#94a3b8', textAlign: 'center' }}>
            Disponible du Lundi au Vendredi<br />de 08h à 18h
          </Typography>
        </Box>
      </Menu>
    </Box>
  )
}
