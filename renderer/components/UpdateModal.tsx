import React, { useEffect, useState } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  Box,
  CircularProgress,
} from '@mui/material'
import InfoIcon from '@mui/icons-material/Info'

export default function UpdateModal() {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    // Listen for update available event
    const removeListener = (window as any).ipc.on('update-available', () => {
      setOpen(true)
    })

    return () => {
      removeListener()
    }
  }, [])

  const handleUpdate = async () => {
    setLoading(true)
    try {
      await (window as any).ipc.invoke('start-update')
      // The main process will handle the download and restart
      // We keep loading true until the app closes
    } catch (error) {
      console.error('Update failed:', error)
      setLoading(false)
    }
  }

  const handleClose = () => {
    setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 1,
        },
      }}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <InfoIcon color="primary" />
          Mise à jour disponible
        </Box>
      </DialogTitle>
      <DialogContent>
        <DialogContentText>
          Une nouvelle version de l'application est disponible. Voulez-vous la mettre à jour maintenant ?
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={loading} sx={{ textTransform: 'none' }}>
          Plus tard
        </Button>
        <Button
          onClick={handleUpdate}
          variant="contained"
          color="primary"
          disabled={loading}
          sx={{ textTransform: 'none' }}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {loading ? 'En cours...' : 'Mettre à jour'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
