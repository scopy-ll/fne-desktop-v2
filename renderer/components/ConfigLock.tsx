import React, { useState, useRef } from 'react'
import {
  Box,
  Typography,
  Button,
  CircularProgress,
  InputBase,
  Paper
} from '@mui/material'
import {
  LockOutlined as LockIcon,
  ShieldOutlined as ShieldIcon
} from '@mui/icons-material'
import { verifyConfigCode } from '../lib/api'
import { useToast } from './ToastContext'

interface ConfigLockProps {
  onSuccess: () => void
}

export default function ConfigLock({ onSuccess }: ConfigLockProps) {
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const showToast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = async (codeToVerify: string) => {
    if (codeToVerify.length !== 6) return

    setLoading(true)
    setError(false)
    try {
      const isValid = await verifyConfigCode(codeToVerify)
      if (isValid) {
        showToast('Accès autorisé', 'success')
        onSuccess()
      } else {
        setError(true)
        setCode('')
        showToast('Code de configuration incorrect', 'error')
      }
    } catch (error: any) {
      setError(true)
      setCode('')
      showToast(error.message || 'Erreur lors de la vérification', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').substring(0, 6)
    setCode(val)
    if (val.length === 6) {
      handleSubmit(val)
    }
  }

  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Paper
        elevation={0}
        sx={{
          p: 6,
          maxWidth: 400,
          width: '100%',
          textAlign: 'center',
          borderRadius: 1.5,
          border: '1px solid #e2e8f0',
          bgcolor: 'white'
        }}
      >
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: '8px',
            bgcolor: '#eff6ff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mx: 'auto',
            mb: 3
          }}
        >
          <LockIcon sx={{ color: '#3b82f6', fontSize: 28 }} />
        </Box>

        <Typography variant="h5" sx={{ fontWeight: 800, color: '#1e293b', mb: 1 }}>
          Accès sécurisé
        </Typography>
        <Typography variant="body2" sx={{ color: '#64748b', mb: 4, px: 2 }}>
          Veuillez saisir votre code à 6 chiffres pour accéder aux configurations.
        </Typography>

        <Box sx={{ position: 'relative', mb: 4 }} onClick={() => inputRef.current?.focus()}>
          <InputBase
            inputRef={inputRef}
            autoFocus
            value={code}
            onChange={handleInputChange}
            inputProps={{
              maxLength: 6,
              inputMode: 'numeric',
              pattern: '[0-9]*'
            }}
            sx={{
              position: 'absolute',
              opacity: 0,
              width: '100%',
              height: '100%',
              cursor: 'text'
            }}
          />

          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
            {[...Array(6)].map((_, i) => {
              const isFocused = code.length === i
              const hasValue = code.length > i
              return (
                <Box
                  key={i}
                  sx={{
                    width: 44,
                    height: 52,
                    borderRadius: 1,
                    border: '2px solid',
                    borderColor: error ? '#ef4444' : (isFocused ? '#3b82f6' : '#e2e8f0'),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: isFocused ? '#f0f7ff' : '#f8fafc',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {hasValue ? (
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#1e293b' }} />
                  ) : (
                    isFocused && (
                      <Box sx={{ width: 2, height: 20, bgcolor: '#3b82f6', animation: 'blink 1s infinite' }} />
                    )
                  )}
                </Box>
              )
            })}
          </Box>
        </Box>

        <Button
          fullWidth
          variant="contained"
          onClick={() => handleSubmit(code)}
          disabled={loading || code.length !== 6}
          sx={{
            py: 1.5,
            textTransform: 'none',
            borderRadius: 1,
            fontWeight: 700,
            bgcolor: '#1e3a5f',
            '&:hover': { bgcolor: '#2563eb' }
          }}
        >
          {loading ? <CircularProgress size={24} color="inherit" /> : 'Valider le code'}
        </Button>

        <Box sx={{ mt: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, color: '#94a3b8' }}>
          <ShieldIcon sx={{ fontSize: 14 }} />
          <Typography variant="caption" sx={{ fontWeight: 600, letterSpacing: '0.02em' }}>
            PROTECTION e-FANEL
          </Typography>
        </Box>
      </Paper>
    </Box>
  )
}
