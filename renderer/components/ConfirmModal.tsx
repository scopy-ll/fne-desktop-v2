import React from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  Box,
  CircularProgress,
  Alert,
  Typography,
} from '@mui/material'
import {
  Info as InfoIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
} from '@mui/icons-material'

type ConfirmModalProps = {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  severity?: 'info' | 'warning' | 'error'
  loading?: boolean
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}

export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  severity = 'warning',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const getIcon = () => {
    switch (severity) {
      case 'info':
        return <InfoIcon color="info" />
      case 'warning':
        return <WarningIcon color="warning" />
      case 'error':
        return <ErrorIcon color="error" />
      default:
        return <WarningIcon color="warning" />
    }
  }

  const getStyles = () => {
    switch (severity) {
      case 'error':
        return {
          borderBottom: '1px solid #fee2e2',
          bgcolor: '#fef2f2',
          iconColor: '#ef4444',
          titleColor: '#b91c1c',
          btnBg: '#ef4444',
          btnHover: '#dc2626'
        }
      case 'warning':
        return {
          borderBottom: '1px solid #ffedd5',
          bgcolor: '#fff7ed',
          iconColor: '#d97706',
          titleColor: '#9a3412',
          btnBg: '#3b82f6', // Keep blue for confirm even if warning, or use orange? Let's use blue for consistency of action
          btnHover: '#2563eb'
        }
      case 'info':
      default:
        return {
          borderBottom: '1px solid #e0f2fe',
          bgcolor: '#f0f9ff',
          iconColor: '#0369a1',
          titleColor: '#0369a1',
          btnBg: '#3b82f6',
          btnHover: '#2563eb'
        }
    }
  }

  const styles = getStyles()

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
        },
      }}
    >
      <DialogTitle sx={{ borderBottom: styles.borderBottom, bgcolor: styles.bgcolor, py: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {React.cloneElement(getIcon() as React.ReactElement, { sx: { color: styles.iconColor, fontSize: 24 } })}
          <Typography variant="h6" sx={{ fontWeight: 600, color: styles.titleColor }}>
            {title}
          </Typography>
        </Box>
      </DialogTitle>
      <DialogContent sx={{ mt: 2 }}>
        <DialogContentText sx={{ color: '#4b5563', lineHeight: 1.6 }}>
          {message}
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
        <Button 
          onClick={onCancel} 
          disabled={loading} 
          sx={{ 
            textTransform: 'none', 
            fontWeight: 500, 
            color: '#666666',
            px: 3,
            '&:hover': { bgcolor: '#f5f5f5' }
          }}
        >
          {cancelLabel}
        </Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          disabled={loading}
          sx={{ 
            textTransform: 'none', 
            fontWeight: 600, 
            px: 3,
            borderRadius: 1.5,
            bgcolor: styles.btnBg,
            '&:hover': { bgcolor: styles.btnHover },
            boxShadow: 'none'
          }}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
