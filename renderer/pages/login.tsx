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
} from '@mui/material'
import {
  Person as PersonIcon,
  Lock as LockIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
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
        <title>Connexion - FNE CONNECT</title>
      </Head>
      {/* Left Section - Blue Gradient Background */}
      <Box
        sx={{
          width: { xs: 0, md: '50%' },
          display: { xs: 'none', md: 'flex' },
          position: 'relative',
          background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 50%, #1e3a5f 100%)',
          overflow: 'hidden',
        }}
      >
        {/* Decorative Circles */}
        <Box
          sx={{
            position: 'absolute',
            top: -100,
            left: -100,
            width: 400,
            height: 400,
            borderRadius: '50%',
            bgcolor: 'rgba(255, 255, 255, 0.1)',
            animation: 'floatBubble1 20s ease-in-out infinite',
            willChange: 'transform',
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: 300,
            height: 300,
            borderRadius: '50%',
            bgcolor: 'rgba(255, 255, 255, 0.15)',
            transform: 'translate(-50%, -50%)',
            animation: 'floatBubble2 25s ease-in-out infinite',
            willChange: 'transform',
            '&::before': {
              content: '""',
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '60%',
              height: '60%',
              borderRadius: '50%',
              bgcolor: 'rgba(255, 255, 255, 0.2)',
            },
            '&::after': {
              content: '""',
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '30%',
              height: '30%',
              borderRadius: '50%',
              bgcolor: 'rgba(255, 255, 255, 0.25)',
            },
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            bottom: -50,
            right: -50,
            width: 250,
            height: 250,
            borderRadius: '50%',
            bgcolor: 'rgba(255, 255, 255, 0.1)',
            animation: 'floatBubble3 18s ease-in-out infinite',
            willChange: 'transform',
          }}
        />
      </Box>

      {/* Right Section - Login Form */}
      <Box
        sx={{
          width: { xs: '100%', md: '50%' },
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: '#f8f9fa',
          px: { xs: 3, sm: 6, md: 8 },
          py: 4,
          position: 'relative',
        }}
      >
        {/* Logo */}
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            mb: 3,
            gap: 1.5,
          }}
        >
          <Box
            sx={{
              width: 56,
              height: 56,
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
              component="img"
              src="/images/logo.png"
              alt="FNE CONNECT Logo"
              sx={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                p: 1,
              }}
            />
          </Box>
          <Typography
            sx={{
              color: '#1e3a5f',
              fontSize: '1.25rem',
              fontWeight: 700,
              letterSpacing: '0.02em',
            }}
          >
           FNE CONNECT
          </Typography>
        </Box>

        {/* Title */}
        <Typography
          variant="h4"
          sx={{
            fontWeight: 700,
            color: '#1e3a5f',
            mb: 1,
            fontSize: { xs: '1.5rem', sm: '1.75rem' },
            textAlign: 'center',
          }}
        >
          Connectez-vous à votre espace
        </Typography>

        {/* Subtitle */}
        <Typography
          variant="body2"
          sx={{
            color: '#666666',
            mb: 4,
            fontSize: { xs: '0.875rem', sm: '1rem' },
            textAlign: 'center',
          }}
        >
          Bienvenue ! Saisissez vos identifiants pour continuer.
        </Typography>

        {/* Error Alert */}
        {error && (
          <Alert
            severity="error"
            onClose={() => setError(null)}
            sx={{
              width: '100%',
              maxWidth: 400,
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
            width: '100%',
            maxWidth: 400,
            display: 'flex',
            flexDirection: 'column',
            gap: 2.5,
          }}
        >
          {/* Username Field */}
          <Box>
            <Typography
              sx={{
                fontSize: '0.875rem',
                fontWeight: 500,
                color: '#1e3a5f',
                mb: 1,
              }}
            >
              Nom d'utilisateur
            </Typography>
            <TextField
              fullWidth
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="username"
              required
              disabled={loading}
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: 1,
                  bgcolor: '#fffef0',
                  '& fieldset': {
                    borderColor: '#1e3a5f',
                    borderWidth: 1.5,
                  },
                  '&:hover fieldset': {
                    borderColor: '#3b82f6',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: '#1e3a5f',
                  },
                },
                '& .MuiInputBase-input': {
                  py: 1.5,
                },
              }}
            />
          </Box>

          {/* Password Field */}
          <Box>
            <Typography
              sx={{
                fontSize: '0.875rem',
                fontWeight: 500,
                color: '#1e3a5f',
                mb: 1,
              }}
            >
              Mot de Passe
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
                      sx={{
                        color: '#666666',
                        '&:hover': {
                          bgcolor: 'transparent',
                        },
                      }}
                    >
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: 1,
                  bgcolor: '#ffffff',
                  '& fieldset': {
                    borderColor: '#1e3a5f',
                    borderWidth: 1.5,
                  },
                  '&:hover fieldset': {
                    borderColor: '#3b82f6',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: '#1e3a5f',
                  },
                },
                '& .MuiInputBase-input': {
                  py: 1.5,
                },
              }}
            />
          </Box>

          {/* Submit Button */}
          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={loading || !username || !password}
            sx={{
              textTransform: 'none',
              borderRadius: 1,
              py: 1.5,
              mt: 1,
              bgcolor: '#1e3a5f',
              color: 'white',
              fontSize: '1rem',
              fontWeight: 600,
              '&:hover': {
                bgcolor: '#2563eb',
              },
              '&:disabled': {
                bgcolor: '#e5e7eb',
                color: '#9ca3af',
              },
            }}
            startIcon={loading ? <CircularProgress size={20} color="inherit" /> : null}
          >
            {loading ? 'Connexion...' : 'Se connecter'}
          </Button>
        </Box>

        {/* Copyright */}
        <Typography
          sx={{
            position: 'absolute',
            bottom: 24,
            right: { xs: 24, sm: 32, md: 48 },
            fontSize: '0.75rem',
            color: '#9ca3af',
          }}
        >
          Copyright © e-SPHERE
        </Typography>
      </Box>
    </Box>
  )
}
