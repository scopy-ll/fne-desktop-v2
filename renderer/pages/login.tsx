import React, { useState } from 'react'
import Router from 'next/router'
import Head from 'next/head'
import {
  Box,
  TextField,
  Button,
  Typography,
  Alert,
  CircularProgress,
  InputAdornment,
  IconButton,
  Divider,
} from '@mui/material'
import {
  Person as PersonIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  Phone as PhoneIcon,
  Email as EmailIcon,
  Business as BusinessIcon,
  SupportAgent as SupportIcon,
} from '@mui/icons-material'
import { authLogin, getToken } from '../lib/api'
import { useToast } from '../components/ToastContext'

export default function Login3Page() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const showToast = useToast()

  React.useEffect(() => {
    // Si déjà connecté, rediriger
    const token = getToken()
    if (token) {
      Router.push('/')
    }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const res = await authLogin(username, password)
      if (res && res.token) {
        showToast('Connexion réussie', 'success')
        setTimeout(() => Router.push('/'), 500)
      } else {
        const errorMsg = 'Authentification échouée'
        setError(errorMsg)
        showToast(errorMsg, 'error')
      }
    } catch (e) {
      console.error('Erreur lors de la connexion:', e)
      const errorMsg = (e as Error)?.message || 'Erreur réseau'
      setError(errorMsg)
      showToast(errorMsg, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        overflow: 'hidden',
      }}
    >
      <Head>
        <title>Connexion - e-FANEL</title>
      </Head>
      {/* Left Section - Branding & Info */}
      <Box
        sx={{
          width: { xs: 0, md: '50%' },
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          justifyContent: 'center',
          position: 'relative',
          background: 'linear-gradient(135deg, #1e3a8a 0%, #1e3a5f 100%)',
          color: 'white',
          px: { md: 6, lg: 10 },
          overflow: 'hidden',
        }}
      >
        {/* Background Image Layer with Opacity */}
        <Box 
          sx={{ 
            position: 'absolute', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, 
            backgroundImage: "url('https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&q=80&w=1000')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: 0.3, // Opacité réduite pour la lisibilité
            mixBlendMode: 'overlay',
            pointerEvents: 'none'
          }} 
        />

        {/* Decorative Grid Overlay */}
        <Box 
          sx={{ 
            position: 'absolute', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, 
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.1) 1px, transparent 1px)', 
            backgroundSize: '30px 30px',
            opacity: 0.2,
            pointerEvents: 'none'
          }} 
        />
        
        <Box sx={{ maxWidth: 600, zIndex: 2 }}>
          {/* Branding */}
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
            <Box
              sx={{
                mr: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                width="40"
                height="40"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </Box>
            <Typography variant="h5" fontWeight="bold" sx={{ letterSpacing: 1 }}>
              e-FANEL
            </Typography>
          </Box>

          <Typography
            variant="h3"
            fontWeight="bold"
            sx={{ mb: 2, fontSize: { md: '1.5rem', lg: '2.3rem' }, lineHeight: 1.2 }}
          >
            Facture Normalisée Électronique
          </Typography>

          <Typography sx={{ mb: 6, fontSize: '1.1rem', opacity: 0.9, lineHeight: 1.6 }}>
            Centralisez la certification de vos factures dans une interface
            moderne et intuitive.
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {[
              'Gestion de vos factures à normaliser',
              'Certification individuelle et multiple',
              'Suivi des opéraations des postes',
            ].map((feature, index) => (
              <Box key={index} sx={{ display: 'flex', alignItems: 'center' }}>
                <Box
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    bgcolor: 'rgba(255, 255, 255, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mr: 2,
                  }}
                >
                  <PersonIcon sx={{ fontSize: 16 }} />
                </Box>
                <Typography sx={{ fontWeight: 500, fontSize: '0.95rem' }}>{feature}</Typography>
              </Box>
            ))}
          </Box>

          {/* Support Section at bottom of left panel */}
          <Box sx={{ mt: 8, pt: 4, borderTop: '1px solid rgba(255, 255, 255, 0.2)' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
              <SupportIcon sx={{ fontSize: 20 }} />
              <Typography sx={{ fontWeight: 700, letterSpacing: 0.5, fontSize: '0.9rem', textTransform: 'uppercase' }}>
                Assistance Technique
              </Typography>
            </Box>
            
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minWidth: 200px)', gap: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                <PhoneIcon sx={{ fontSize: 18, mt: 0.3, opacity: 0.9 }} />
                <Box>
                  <Typography sx={{ fontSize: '0.8rem', opacity: 0.85, mb: 0.5 }}>Lignes directes</Typography>
                  <Typography sx={{ fontSize: '0.9rem', fontWeight: 600 }}>+225 05 66 39 87 81</Typography>
                  <Typography sx={{ fontSize: '0.9rem', fontWeight: 600 }}>+225 07 79 32 79 26</Typography>
                </Box>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                <EmailIcon sx={{ fontSize: 18, mt: 0.3, opacity: 0.9 }} />
                <Box>
                  <Typography sx={{ fontSize: '0.8rem', opacity: 0.85, mb: 0.5 }}>Email Support</Typography>
                  <Typography sx={{ fontSize: '0.9rem', fontWeight: 600 }}>contact@-sphereci.com</Typography>
                </Box>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Right Section - Login Form */}
      <Box
        sx={{
          width: { xs: '100%', md: '50%' },
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: '#ffffff',
          px: { xs: 3, sm: 6, md: 8 },
          py: 4,
          position: 'relative',
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 420 }}>
          {/* Title */}
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              color: '#111827',
              mb: 1,
              textAlign: 'center',
            }}
          >
            Connexion
          </Typography>

          {/* Subtitle */}
          <Typography
            variant="body2"
            sx={{
              color: '#6b7280',
              mb: 5,
              textAlign: 'center',
              fontSize: '1rem',
            }}
          >
            Connectez-vous à votre espace de travail
          </Typography>

          {/* Error Alert */}
          {error && (
            <Alert
              severity="error"
              onClose={() => setError(null)}
              sx={{
                mb: 3,
                borderRadius: 1,
              }}
            >
              {error}
            </Alert>
          )}

          {/* Login Form */}
          <Box
            component="form"
            onSubmit={handleSubmit}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}
          >
            {/* Username Field */}
            <Box>
              <Typography
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#374151',
                  mb: 1,
                }}
              >
                Nom d'utilisateur
              </Typography>
              <TextField
                fullWidth
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="votre.username"
                required
                disabled={loading}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 1,
                    bgcolor: '#f9fafb',
                    '& fieldset': {
                      borderColor: '#e5e7eb',
                    },
                    '&:hover fieldset': {
                      borderColor: '#d1d5db',
                    },
                    '&.Mui-focused fieldset': {
                      borderColor: '#3b82f6',
                    },
                  },
                }}
              />
            </Box>

            {/* Password Field */}
            <Box>
              <Typography
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#374151',
                  mb: 1,
                }}
              >
                Mot de passe
              </Typography>
              <TextField
                fullWidth
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                disabled={loading}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label="toggle password visibility"
                        onClick={() => setShowPassword(!showPassword)}
                        edge="end"
                        sx={{ color: '#9ca3af' }}
                      >
                        {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 1,
                    bgcolor: '#f9fafb',
                    '& fieldset': {
                      borderColor: '#e5e7eb',
                    },
                    '&:hover fieldset': {
                      borderColor: '#d1d5db',
                    },
                    '&.Mui-focused fieldset': {
                      borderColor: '#3b82f6',
                    },
                  },
                }}
              />
            </Box>

            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading}
              sx={{
                mt: 1,
                py: 1.5,
                bgcolor: '#2563eb',
                color: '#ffffff',
                fontWeight: 600,
                textTransform: 'none',
                fontSize: '1rem',
                boxShadow: 'none',
                '&:hover': {
                  bgcolor: '#1d4ed8',
                  boxShadow: 'none',
                },
              }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : 'Se connecter'}
            </Button>
          </Box>

          <Typography
            variant="caption"
            sx={{
              display: 'block',
              textAlign: 'center',
              color: '#9ca3af',
              mt: 4,
            }}
          >
            En vous connectant, vous acceptez nos conditions d'utilisation
          </Typography>

          <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, opacity: 0.6 }}>
             <BusinessIcon sx={{ fontSize: 12 }} />
             <Typography sx={{ fontSize: '0.75rem', fontWeight: 500 }}>
               Édité par e-SPHERE - Abidjan, Côte d'Ivoire
             </Typography>
          </Box>

          {/* Logos Section - Footer */}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, mt: 2, opacity: 0.7 }}>
            <Box
              component="img"
              src="/images/logo_esphere.png"
              alt="Logo e-SPHERE"
              sx={{
                height: 30,
                width: 'auto',
                objectFit: 'contain',
              }}
            />
            <Divider orientation="vertical" flexItem sx={{ height: 20, my: 'auto', borderColor: '#e5e7eb' }} />
            <Box
              component="img"
              src="/images/logo.png"
              alt="Logo e-FANEL"
              sx={{
                height: 30,
                width: 'auto',
                objectFit: 'contain',
              }}
            />
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
