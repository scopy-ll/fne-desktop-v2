import React from 'react'
import { Box, Typography } from '@mui/material'

interface PageHeaderProps {
  title: string
  subtitle?: string
}

export default function PageHeader({ title, subtitle }: PageHeaderProps) {
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography
        variant="h4"
        sx={{ 
          fontWeight: 700, 
          color: '#1a1a1a', 
          fontSize: { xs: '1.25rem', sm: '1.5rem' },
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }}
      >
        {title}
      </Typography>
      {subtitle && (
        <Typography
          variant="body2"
          sx={{ 
            color: '#64748b', 
            mt: 0.5,
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}
        >
          {subtitle}
        </Typography>
      )}
    </Box>
  )
}
