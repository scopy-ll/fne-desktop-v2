import React from 'react'
import { Box, Card, CardHeader, CardContent, Typography, Button } from '@mui/material'
import { Construction as ConstructionIcon } from '@mui/icons-material'
import Router from 'next/router'
import { getToken } from '../lib/api'

export default function LicencePage() {
  React.useEffect(() => {
    const token = getToken()
    if (!token) {
      Router.push('/login')
    }
  }, [])

  return (
    <Box>
      <Card elevation={0} sx={{ border: 'none', borderRadius: 0, mb: 3, bgcolor: '#f3f6f9' }}>
        <CardHeader
          title={
            <Typography variant="h4" sx={{ fontWeight: 700, color: '#333333', fontSize: { xs: '1.25rem', sm: '1.75rem' },
          
            }}>
              Licence
            </Typography>
          }
          subheader={
            <Typography variant="body1" sx={{ color: '#666666', fontSize: { xs: '0.75rem', sm: '0.875rem' }, mt: 1 }}>
              Gestion de la licence de l’application
            </Typography>
          }
          sx={{ bgcolor: '#f3f6f9', py: 2.5, px: 0 }}
        />
      </Card>

      {/* <Card elevation={0} sx={{ borderRadius: 0.5 }}> */}
        <CardContent sx={{ minHeight: 360, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
            <ConstructionIcon sx={{ fontSize: 56, color: '#9ca3af' }} />
            <Typography sx={{ fontWeight: 600, color: '#4b5563' }}>
              En construction
            </Typography>
          </Box>
        </CardContent>
      {/* </Card> */}
    </Box>
  )
}
