import React, { useEffect, useState } from 'react'
import {
  Box,
  Card,
  CardHeader,
  CardContent,
  Typography,
  Button,
  Chip,
  Paper,
  Stack,
  Divider,
  CircularProgress,
} from '@mui/material'
import {
  CheckCircle as CheckCircleIcon,
  WorkspacePremium as PremiumIcon,
  Star as StarIcon,
  Verified as VerifiedIcon,
  AccessTime as AccessTimeIcon,
  DesktopWindows as DesktopIcon,
  CalendarMonth as CalendarIcon,
  Check as CheckIcon,
} from '@mui/icons-material'
import Router from 'next/router'
import { getToken, fetchLicenceOffers } from '../lib/api'
import { useAuth } from '../components/AuthContext'
import CompanyIdentity from '../components/CompanyIdentity'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/ToastContext'

export default function LicencePage() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [offers, setOffers] = useState<any[]>([])
  const showToast = useToast()
  
  const currentLicenceId = user?.customer?.licence_id

  useEffect(() => {
    const token = getToken()
    if (!token) {
      Router.push('/login')
      return
    }
    
    loadOffers()
  }, [])

  const loadOffers = async () => {
    setLoading(true)
    try {
      const data = await fetchLicenceOffers()
      setOffers(data || [])
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la récupération des offres', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Format date d'expiration
  const formatDate = (timestamp: number) => {
    if (!timestamp) return 'Non définie'
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }

  // Calcul jours restants
  const getDaysRemaining = (timestamp: number) => {
    if (!timestamp) return 0
    const now = new Date().getTime()
    const exp = timestamp
    const diff = exp - now
    return Math.ceil(diff / (1000 * 60 * 60 * 24))
  }

  // Formatage de la durée restante
  const formatRemainingDuration = (days: number) => {
    if (days <= 0) return 'Expirée'
    if (days < 30) return `${days} jours`
    
    const months = Math.floor(days / 30)
    const remainingDays = days % 30
    
    if (remainingDays === 0) return `${months} mois`
    return `${months} mois et ${remainingDays} ${remainingDays > 1 ? 'jours' : 'jour'}`
  }

  const daysRemaining = user?.customer?.licence_expiration
    ? getDaysRemaining(user.customer.licence_expiration)
    : 0

  return (
    <Box sx={{ pb: 4 }}>
      <Card elevation={0} sx={{ border: 'none', borderRadius: 0, mb: 3, bgcolor: '#f5f7fa' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: '#f5f7fa', py: 2.5, px: 0 }}>
          <PageHeader title="Licence" subtitle="Gérez votre abonnement et découvrez nos offres" />
          <Box sx={{ mt: 1, mr: 2 }}>
            <CompanyIdentity />
          </Box>
        </Box>
      </Card>

      <Box 
        sx={{ 
          display: loading ? 'flex' : 'grid', 
          justifyContent: loading ? 'center' : 'initial',
          alignItems: loading ? 'center' : 'initial',
          minHeight: loading ? 300 : 'auto',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, 1fr)',
            md: 'repeat(3, 1fr)'
          },
          gap: 3 
        }}
      >
        {loading ? (
          <CircularProgress color="primary" />
        ) : (
          offers.map((offer) => {
            const isCurrent = offer.id === currentLicenceId
            
            return (
              <Card 
                key={offer.id}
                elevation={0}
                sx={{ 
                  borderRadius: 0.5, 
                  border: isCurrent ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  position: 'relative',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                  },
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                {isCurrent && (
                  <Box 
                    sx={{ 
                      position: 'absolute', 
                      top: 12, 
                      right: 12, 
                      bgcolor: '#2563eb', 
                      color: 'white',
                      px: 1.5,
                      py: 0.5,
                      borderRadius: 0.5,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.5,
                      zIndex: 1
                    }}
                  >
                    <CheckIcon sx={{ fontSize: 14, fontWeight: 800 }} />
                    <Typography sx={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase' }}>Active</Typography>
                  </Box>
                )}
                
                <CardContent sx={{ p: 3, flexGrow: 1 }}>
                  <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e293b', mb: 2 }}>
                    {offer.label}
                  </Typography>
                  
                  <Stack spacing={2}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <DesktopIcon sx={{ color: isCurrent ? '#2563eb' : '#64748b', fontSize: 20 }} />
                      <Typography variant="body2" sx={{ color: '#334155', fontWeight: 500 }}>
                        {offer.max_workstation} {offer.max_workstation > 1 ? 'Postes de travail' : 'Poste de travail'}
                      </Typography>
                    </Box>
                    
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <CalendarIcon sx={{ color: isCurrent ? '#2563eb' : '#64748b', fontSize: 20 }} />
                      <Typography variant="body2" sx={{ color: '#334155', fontWeight: 500 }}>
                        Durée: {offer.number_of_month} mois
                      </Typography>
                    </Box>
                  </Stack>
                  
                  {/* <Divider sx={{ my: 3 }} /> */}
                  
                  {/* <Box sx={{ mb: 2 }}>
                    <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 1, fontWeight: 600 }}>INCLUS DANS L'OFFRE</Typography>
                    <Stack spacing={1}>
                      {['Mises à jour gratuites', 'Support prioritaire', 'Certifications illimitées'].map((feature, idx) => (
                        <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <CheckCircleIcon sx={{ color: '#10b981', fontSize: 16 }} />
                          <Typography variant="body2" sx={{ color: '#475569' }}>{feature}</Typography>
                        </Box>
                      ))}
                    </Stack>
                  </Box> */}
                </CardContent>
                
                <Box sx={{ p: 2, pt: 0 }}>
                  {isCurrent ? (
                    <Box sx={{ 
                      p: 1.5, 
                      bgcolor: '#eff6ff', 
                      borderRadius: 0.5, 
                      border: '1px solid #dbeafe',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 0.5
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <AccessTimeIcon sx={{ color: '#2563eb', fontSize: 16 }} />
                          <Typography sx={{ fontWeight: 700, color: '#1e3a8a', fontSize: '0.75rem' }}>
                            Expire le {formatDate(user?.customer?.licence_expiration || 0)}
                          </Typography>
                        </Box>
                        <Typography sx={{ fontSize: '0.65rem', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase' }}>Actuelle</Typography>
                      </Box>
                      <Typography variant="caption" sx={{ color: '#1e40af', pl: 3 }}>
                        (soit dans {formatRemainingDuration(daysRemaining)})
                      </Typography>
                    </Box>
                  ) : (
                    <Button 
                      fullWidth 
                      variant="contained"
                      disabled
                      disableElevation
                      sx={{ 
                        borderRadius: 0.5,
                        textTransform: 'none',
                        fontWeight: 700,
                        py: 1,
                        bgcolor: '#1e293b',
                        '&:hover': { bgcolor: '#0f172a' }
                      }}
                    >
                      Choisir cette offre
                    </Button>
                  )}
                </Box>
              </Card>
            )
          })
        )}
      </Box>
    </Box>
  )
}
