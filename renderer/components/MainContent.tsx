import React from 'react'
import { Box } from '@mui/material'

const headerHeight = 56

type MainContentProps = {
  children: React.ReactNode
}

export default function MainContent({ children }: MainContentProps) {
  return (
    <Box
      component="main"
      sx={{
        flexGrow: 1,
        height: `calc(100vh - ${headerHeight}px)`,
        bgcolor: '#f5f7fa',
        overflow: 'auto',
        p: { xs: 1.5, sm: 2, md: 3 },
      }}
    >
      {children}
    </Box>
  )
}

