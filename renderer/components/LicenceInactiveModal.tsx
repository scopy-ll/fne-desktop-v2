import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Typography,
  Alert,
  Box,
  CircularProgress
} from '@mui/material'
import { Key as KeyIcon, CheckCircle as CheckCircleIcon } from '@mui/icons-material'
import { useAuth } from './AuthContext'
import { activateLicence } from '../lib/api'

export default function LicenceInactiveModal() {
  const { user, isConfigComplete, refreshUser } = useAuth()
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  
  // Location state
  const [coords, setCoords] = useState<{lat: string, lng: string}>({ lat: '', lng: '' })
  const [locLoading, setLocLoading] = useState(false)
  const [locSource, setLocSource] = useState<'gps' | 'ip' | 'manual' | null>(null)

  // Helper to get location (moved outside handleSubmit)
  const fetchLocation = async () => {
    setLocLoading(true)
    try {
      // Strategy 1: Browser Geolocation
      if (navigator.geolocation) {
        const browserLoc = await new Promise<{latitude: number, longitude: number} | undefined>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
              (err) => {
                console.warn('Browser geolocation failed:', err)
                resolve(undefined)
              },
              { timeout: 10000, enableHighAccuracy: false, maximumAge: Infinity }
            )
        })
        if (browserLoc) {
          setCoords({ lat: String(browserLoc.latitude), lng: String(browserLoc.longitude) })
          setLocSource('gps')
          setLocLoading(false)
          return
        }
      }

      // Strategy 2: IP-based Fallback
      console.log('Attempting IP geolocation fallback...')
      const res = await fetch('https://ipapi.co/json/')
      if (res.ok) {
        const data = await res.json()
        if (data.latitude && data.longitude) {
          setCoords({ lat: String(data.latitude), lng: String(data.longitude) })
          setLocSource('ip')
          setLocLoading(false)
          return
        }
      }
    } catch (err) {
      console.warn('Location fetch failed:', err)
    }
    setLocLoading(false)
  }

  useEffect(() => {
    // Show modal if licence is inactive (regardless of config status)
    // But only if we have a user (logged in)
    const isLicenceActive = user?.customer?.is_licence_activated ?? false
    if (user && !isLicenceActive) {
      setOpen(true)
      // Fetch location when modal opens only if user is principal
      if (user.tag === 'principal') {
        fetchLocation()
      }
    } else {
      setOpen(false)
    }
  }, [user])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!key.trim()) return

    setLoading(true)
    setError(null)

    try {
      const location = (coords.lat && coords.lng) ? {
        latitude: parseFloat(coords.lat),
        longitude: parseFloat(coords.lng)
      } : undefined

      await activateLicence(key, location)
      setSuccess(true)
      await refreshUser()
      // Modal will close automatically via useEffect when user updates
    } catch (err: any) {
      setError(err.message || "Erreur lors de l'activation")
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <Dialog 
      open={open} 
      maxWidth="sm" 
      fullWidth
      disableEscapeKeyDown
      PaperProps={{
        sx: {
          borderRadius: 2,
          boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
        },
      }}
    >
      <DialogTitle 
        sx={{ 
          borderBottom: success ? '1px solid #dcfce7' : '1px solid #e0f2fe', 
          bgcolor: success ? '#f0fdf4' : '#f0f9ff', 
          py: 2 
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {success ? (
            <CheckCircleIcon sx={{ color: '#16a34a', fontSize: 24 }} />
          ) : (
            <KeyIcon sx={{ color: '#0369a1', fontSize: 24 }} />
          )}
          <Typography variant="h6" sx={{ fontWeight: 600, color: success ? '#15803d' : '#0369a1' }}>
            {success ? 'Licence activée' : 'Activation de licence'}
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent sx={{ mt: 2, px: 4, pb: 4 }}>
        {!success && (
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Veuillez entrer votre clé de licence pour activer l'application.
          </Typography>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 3, borderRadius: 1.5 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {success ? (
          <Box sx={{ py: 2, textAlign: 'center' }}>
            <Typography variant="body1" sx={{ color: '#15803d', fontWeight: 500, mb: 1 }}>
              Félicitations ! Votre licence a été activée avec succès.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              L'application est maintenant prête à être utilisée.
            </Typography>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Clé de licence"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              disabled={loading}
              autoFocus
              sx={{ 
                mb: 3,
                '& .MuiOutlinedInput-root': {
                  borderRadius: 1.5,
                }
              }}
            />
            <Button
              fullWidth
              type="submit"
              variant="contained"
              disabled={loading || !key.trim()}
              size="large"
              sx={{ 
                bgcolor: '#3b82f6', 
                color: 'white',
                fontWeight: 600,
                borderRadius: 1.5,
                textTransform: 'none',
                py: 1.5,
                '&:hover': { bgcolor: '#2563eb' },
                boxShadow: 'none',
                '&.Mui-disabled': {
                  bgcolor: '#f1f5f9',
                  color: '#94a3b8'
                }
              }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : 'Activer la licence'}
            </Button>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  )
}
