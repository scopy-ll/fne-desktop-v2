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
import UpdateIcon from '@mui/icons-material/SystemUpdate'
import RefreshIcon from '@mui/icons-material/Refresh'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorIcon from '@mui/icons-material/Error'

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
          borderRadius: 2,
          boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
        },
      }}
    >
      <DialogTitle 
        sx={{ 
          borderBottom: error ? '1px solid #fee2e2' : isDownloaded ? '1px solid #dcfce7' : '1px solid #e0f2fe', 
          bgcolor: error ? '#fef2f2' : isDownloaded ? '#f0fdf4' : '#f0f9ff', 
          py: 2 
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {error ? (
            <ErrorIcon sx={{ color: '#ef4444', fontSize: 24 }} />
          ) : isDownloaded ? (
            <CheckCircleIcon sx={{ color: '#22c55e', fontSize: 24 }} />
          ) : (
            <UpdateIcon sx={{ color: '#0369a1', fontSize: 24 }} />
          )}
          <Typography variant="h6" sx={{ fontWeight: 600, color: error ? '#b91c1c' : isDownloaded ? '#15803d' : '#0369a1' }}>
            {error ? 'Erreur de mise à jour' : isDownloaded ? 'Mise à jour prête' : 'Mise à jour disponible'}
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent sx={{ mt: 2, pb: 2 }}>
        {error ? (
          <DialogContentText sx={{ color: '#4b5563', fontSize: '1rem', lineHeight: 1.6 }}>
            {error}
          </DialogContentText>
        ) : isDownloaded ? (
          <DialogContentText sx={{ color: '#4b5563', fontSize: '1.05rem', lineHeight: 1.6 }}>
            Le téléchargement est terminé. L'application doit redémarrer pour installer la mise à jour.
          </DialogContentText>
        ) : (
          <Box>
            <DialogContentText sx={{ color: '#4b5563', fontSize: '1rem', lineHeight: 1.6, mb: loading ? 3 : 0 }}>
              {loading 
                ? 'Téléchargement de la nouvelle version en cours...' 
                : 'Une nouvelle version de l\'application est disponible. Voulez-vous la mettre à jour maintenant ?'}
            </DialogContentText>
            {loading && (
              <Box sx={{ width: '100%', mt: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: '#0369a1' }}>
                    Progression
                  </Typography>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: '#0369a1' }}>
                    {downloadProgress}%
                  </Typography>
                </Box>
                <LinearProgress 
                  variant="determinate" 
                  value={downloadProgress} 
                  sx={{ 
                    height: 8, 
                    borderRadius: 4,
                    bgcolor: '#e0f2fe',
                    '& .MuiLinearProgress-bar': {
                      bgcolor: '#3b82f6',
                      borderRadius: 4,
                    }
                  }} 
                />
                {downloadSize.total > 0 && (
                  <Typography variant="caption" sx={{ mt: 1, display: 'block', color: '#64748b', fontWeight: 500 }}>
                    {formatMB(downloadSize.transferred)} Mo sur {formatMB(downloadSize.total)} Mo
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
        {(!loading || error) && !isDownloaded && (
          <Button 
            onClick={handleClose} 
            sx={{ 
              textTransform: 'none', 
              fontWeight: 500, 
              color: '#666666',
              px: 3,
              '&:hover': { bgcolor: '#f5f5f5' }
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
              fontWeight: 600, 
              px: 3,
              borderRadius: 1.5,
              bgcolor: '#3b82f6',
              '&:hover': { bgcolor: '#2563eb' },
              boxShadow: 'none',
            }}
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon />}
          >
            {loading ? 'Téléchargement...' : 'Mettre à jour'}
          </Button>
        )}

        {isDownloaded && !error && (
          <Box sx={{ display: 'flex', gap: 1, width: '100%', justifyContent: 'flex-end' }}>
             <Button 
              onClick={handleClose} 
              sx={{ 
                textTransform: 'none', 
                fontWeight: 500, 
                color: '#666666',
                px: 3,
                '&:hover': { bgcolor: '#f5f5f5' }
              }}
            >
              Plus tard
            </Button>
            <Button
              onClick={handleInstall}
              variant="contained"
              sx={{ 
                textTransform: 'none', 
                fontWeight: 600, 
                px: 3,
                borderRadius: 1.5,
                bgcolor: '#1e293b', // Sombre comme sur l'image pour l'action principale d'update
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
          </Box>
        )}

        {error && (
          <Button
            onClick={handleUpdate}
            variant="contained"
            sx={{ 
              textTransform: 'none', 
              fontWeight: 600,
              px: 3,
              borderRadius: 1.5,
              bgcolor: '#ef4444',
              '&:hover': { bgcolor: '#dc2626' }
            }}
            startIcon={<RefreshIcon />}
          >
            Réessayer
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
