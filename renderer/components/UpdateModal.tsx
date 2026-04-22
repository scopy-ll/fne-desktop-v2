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
  LinearProgress,
  Typography,
} from '@mui/material'
import InfoIcon from '@mui/icons-material/Info'

export default function UpdateModal() {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [downloadSize, setDownloadSize] = useState({ transferred: 0, total: 0 })
  const [isDownloaded, setIsDownloaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Listen for update available event
    const removeAvailableListener = (window as any).ipc.on('update-available', () => {
      setOpen(true)
      setError(null)
    })

    // Listen for manual open request from Header
    const handleManualOpen = () => {
      setOpen(true)
    }
    window.addEventListener('open-update-modal', handleManualOpen)

    const removeProgressListener = (window as any).ipc.on('update-download-progress', (progress: any) => {
      setDownloadProgress(Math.round(progress.percent))
      setDownloadSize({
        transferred: progress.transferred,
        total: progress.total
      })
      setError(null)
    })

    const removeDownloadedListener = (window as any).ipc.on('update-downloaded', () => {
      setIsDownloaded(true)
      setLoading(false)
      setError(null)
    })

    const removeErrorListener = (window as any).ipc.on('update-error', (message: string) => {
      console.error('Update error:', message)
      setError(message)
      setLoading(false)
    })

    return () => {
      removeAvailableListener()
      window.removeEventListener('open-update-modal', handleManualOpen)
      removeProgressListener()
      removeDownloadedListener()
      removeErrorListener()
    }
  }, [])

  const handleUpdate = async () => {
    setLoading(true)
    setError(null)
    try {
      await (window as any).ipc.invoke('start-update')
    } catch (error) {
      console.error('Update failed:', error)
      setError('Impossible de démarrer la mise à jour.')
      setLoading(false)
    }
  }

  const handleInstall = async () => {
    try {
      await (window as any).ipc.invoke('install-update')
    } catch (error) {
      console.error('Install failed:', error)
      setError('Échec de l\'installation.')
    }
  }

  const handleClose = () => {
    if (!loading || error || isDownloaded) {
      setOpen(false)
    }
  }

  const formatMB = (bytes: number) => {
    return (bytes / (1024 * 1024)).toFixed(1)
  }

  return (
    <Dialog
      open={open}
      maxWidth="sm"
      fullWidth
      disableEscapeKeyDown={true}
      onClose={(event, reason) => {
        if (reason !== 'backdropClick' && reason !== 'escapeKeyDown') {
          handleClose();
        }
      }}
      PaperProps={{
        sx: {
          borderRadius: 0.2,
          p: 1.5,
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
        },
      }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box 
            sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              width: 32,
              height: 32,
              borderRadius: '50%',
              bgcolor: error ? '#fee2e2' : '#eff6ff',
            }}
          >
            <InfoIcon 
              sx={{ 
                fontSize: 20, 
                color: error ? '#ef4444' : '#2563eb' 
              }} 
            />
          </Box>
          <Typography variant="h6" sx={{ fontWeight: 600, color: '#374151' }}>
            {error ? 'Erreur de mise à jour' : isDownloaded ? 'Mise à jour prête' : 'Mise à jour disponible'}
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent sx={{ pb: 2 }}>
        {error ? (
          <DialogContentText sx={{ color: '#ef4444', fontSize: '1rem', lineHeight: 1.6 }}>
            {error}
          </DialogContentText>
        ) : isDownloaded ? (
          <DialogContentText sx={{ color: '#6b7280', fontSize: '1.05rem', lineHeight: 1.6, mt: 1 }}>
            Le téléchargement est terminé. L'application doit redémarrer pour installer la mise à jour.
          </DialogContentText>
        ) : (
          <Box>
            <DialogContentText sx={{ color: '#6b7280', fontSize: '1rem', lineHeight: 1.6, mb: loading ? 3 : 0 }}>
              {loading 
                ? 'Téléchargement de la nouvelle version en cours...' 
                : 'Une nouvelle version de l\'application est disponible. Voulez-vous la mettre à jour maintenant ?'}
            </DialogContentText>
            {loading && (
              <Box sx={{ width: '100%', mt: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: '#2563eb' }}>
                    Progression
                  </Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: '#2563eb' }}>
                    {downloadProgress}%
                  </Typography>
                </Box>
                <LinearProgress 
                  variant="determinate" 
                  value={downloadProgress} 
                  sx={{ 
                    height: 6, 
                    borderRadius: 0,
                    bgcolor: '#eff6ff',
                    '& .MuiLinearProgress-bar': {
                      bgcolor: '#2563eb',
                    }
                  }} 
                />
                {downloadSize.total > 0 && (
                  <Typography variant="caption" sx={{ mt: 0.5, display: 'block', color: '#64748b', fontWeight: 500 }}>
                    {formatMB(downloadSize.transferred)} Mo sur {formatMB(downloadSize.total)} Mo
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, gap: 2 }}>
        {(!loading || error) && !isDownloaded && (
          <Button 
            onClick={handleClose} 
            sx={{ 
              textTransform: 'none', 
              fontWeight: 600, 
              color: '#2563eb',
              '&:hover': { bgcolor: 'transparent', textDecoration: 'underline' }
            }}
          >
            {error ? 'Fermer' : 'Pas maintenant'}
          </Button>
        )}
        
        {!isDownloaded && !error && (
          <Button
            onClick={handleUpdate}
            variant="contained"
            disabled={loading}
            sx={{ 
              textTransform: 'none', 
              fontWeight: 700, 
              px: 4,
              py: 1,
              borderRadius: 0.5,
              bgcolor: '#1e293b',
              '&:hover': { bgcolor: '#0f172a' },
              boxShadow: 'none',
            }}
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {loading ? 'Téléchargement...' : 'Mettre à jour'}
          </Button>
        )}

        {isDownloaded && !error && (
          <Button
            onClick={handleInstall}
            variant="contained"
            sx={{ 
              textTransform: 'none', 
              fontWeight: 700, 
              px: 3,
              py: 1.5,
              borderRadius: 0.5,
              bgcolor: '#1e293b',
              color: '#ffffff',
              boxShadow: 'none',
              '&:hover': { 
                backgroundColor: '#0f172a',
                boxShadow: 'none',
              },
            }}
          >
            Installer et redémarrer
          </Button>
        )}

        {error && (
          <Button
            onClick={handleUpdate}
            variant="contained"
            sx={{ 
              textTransform: 'none', 
              fontWeight: 700,
              borderRadius: 0.5,
              bgcolor: '#ef4444',
              '&:hover': { bgcolor: '#dc2626' }
            }}
          >
            Réessayer
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
