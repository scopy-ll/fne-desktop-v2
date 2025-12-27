import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Alert,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Paper
} from '@mui/material'
import {
  Settings as SettingsIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  ArrowForward as ArrowForwardIcon
} from '@mui/icons-material'
import { useAuth } from './AuthContext'

export default function ConfigRequiredModal() {
  const router = useRouter()
  const { config, isConfigComplete, loading: authLoading, connector, user } = useAuth()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    // Only show if:
    // 1. Auth loading is done
    // 2. Config is NOT complete
    // 3. We are NOT already on the config page
    // 4. Licence is Active (or user not logged in) - because if Licence is inactive, LicenceModal takes priority
    const isLicenceActive = user?.customer?.is_licence_activated ?? false
    const shouldShow = !authLoading && !isConfigComplete && (!user || isLicenceActive)

    if (shouldShow) {
      if (router.pathname !== '/config') {
        setOpen(true)
      } else {
        setOpen(false)
      }
    } else {
      setOpen(false)
    }
  }, [authLoading, isConfigComplete, router.pathname, user])

  const handleGoToConfig = () => {
    setOpen(false)
    router.push('/config')
  }

  if (!open) return null

  // Helper to check fields
  const getStatus = (val: any) => !!val && String(val).trim() !== ''

  const getConnectionLabel = (key: string) => {
    const map: Record<string, string> = {
      host: 'Hôte',
      port: 'Port',
      db: 'Base de données',
      user: 'Utilisateur',
      password: 'Mot de passe',
      url: 'URL',
      token: 'Token',
      apiKey: 'Clé API',
    }
    return map[key] || key.charAt(0).toUpperCase() + key.slice(1)
  }

  const getConnectionFields = () => {
    // 1. Use Connector Schema if available
    if (connector) {
      return Object.entries(connector.connectionFields).map(([key, field]) => ({
        label: field.label || getConnectionLabel(key),
        value: config?.connection?.[key],
        required: field.required
      }))
    }

    // 2. Fallback: If no connector schema but connection data exists
    if (config?.connection && Object.keys(config.connection).length > 0) {
      return Object.entries(config.connection).map(([key, value]) => ({
        label: getConnectionLabel(key),
        value: value,
        required: true
      }))
    }
    
    // 3. Fallback for old config structure
    if (config?.host || config?.db) {
       return [
         { label: 'Hôte', value: config.host, required: true },
         { label: 'Port', value: config.port, required: true },
         { label: 'Base de données', value: config.db, required: true },
         { label: 'Utilisateur', value: config.user, required: true },
         { label: 'Mot de passe', value: config.password, required: true },
       ]
    }
  
    // 4. If absolutely nothing
    return [{ label: 'Paramètres de connexion', value: null, required: true }]
  }

  const fields = [
    { label: 'Connecteur ERP', value: config?.connectorId, required: true },
    ...getConnectionFields(),
    { label: 'Clé API (FNE)', value: config?.apiKey, required: true },
    { label: 'Point de Vente', value: config?.pointOfSale, required: true },
    { label: 'Établissement', value: config?.establishment, required: true },
  ]

  const missingCount = fields.filter(f => f.required && !getStatus(f.value)).length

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
              bgcolor: '#fee2e2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              mb: 2,
            }}
          >
            <SettingsIcon sx={{ fontSize: 32, color: '#ef4444' }} />
          </Box>
          <Typography variant="h5" component="div" fontWeight="bold">
            Configuration Requise
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent sx={{ px: 4, pb: 4 }}>
        <Typography variant="body1" align="center" color="text.secondary" paragraph sx={{ mb: 3 }}>
          L'application nécessite une configuration initiale pour fonctionner.
          <br />
          {missingCount > 0 
            ? `${missingCount} paramètre(s) manquant(s).` 
            : 'Veuillez vérifier votre configuration.'}
        </Typography>

        <Box sx={{ mt: 2 }}>
          <List disablePadding>
            {fields.map((field) => {
              const isOk = getStatus(field.value)
              return (
                <ListItem 
                  key={field.label} 
                  sx={{ 
                    py: 1, 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    px: 0
                  }}
                >
                  <Typography variant="body1" fontWeight={500}>
                    {field.label}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {isOk ? (
                      <CheckCircleIcon color="success" />
                    ) : (
                      <CancelIcon color="error" />
                    )}
                  </Box>
                </ListItem>
              )
            })}
          </List>
        </Box>

        <Alert severity="info" sx={{ mt: 3, borderRadius: 1 }}>
          Vous devez compléter la configuration pour accéder à toutes les fonctionnalités.
        </Alert>
      </DialogContent>

      <DialogActions sx={{ px: 4, pb: 4, justifyContent: 'center' }}>
        <Button 
          onClick={handleGoToConfig} 
          variant="contained" 
          size="large"
          fullWidth
          endIcon={<ArrowForwardIcon />}
          sx={{ bgcolor: '#4f46e5', '&:hover': { bgcolor: '#4338ca' } }}
        >
          Aller à la configuration
        </Button>
      </DialogActions>
    </Dialog>
  )
}
