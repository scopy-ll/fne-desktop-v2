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
        sx: { borderRadius: 1 }
      }}
    >
      <DialogTitle sx={{ textAlign: 'center', pt: 4 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Box
            sx={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              bgcolor: success ? '#dcfce7' : '#e0e7ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              mb: 2,
            }}
          >
            {success ? (
              <CheckCircleIcon sx={{ fontSize: 32, color: '#16a34a' }} />
            ) : (
              <KeyIcon sx={{ fontSize: 32, color: '#4f46e5' }} />
            )}
          </Box>
          <Typography variant="h5" component="div" fontWeight="bold">
            Activation de licence
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent sx={{ px: 4, pb: 4 }}>
        <Typography variant="body1" align="center" color="text.secondary" sx={{ mb: 3 }}>
          Veuillez entrer votre clé de licence pour activer l'application.
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {success ? (
          <Alert severity="success" sx={{ mb: 2 }}>
            Licence activée avec succès !
          </Alert>
        ) : (
          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Clé de licence"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              disabled={loading}
              sx={{ mb: 3 }}
              autoFocus
            />
            <Button
              fullWidth
              type="submit"
              variant="contained"
              disabled={loading || !key.trim()}
              size="large"
              sx={{ bgcolor: '#4f46e5', '&:hover': { bgcolor: '#4338ca' } }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : 'Activer'}
            </Button>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  )
}
