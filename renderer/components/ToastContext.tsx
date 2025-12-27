import React from 'react'
import { toast } from 'sonner'

type ToastType = 'success' | 'error' | 'info' | 'warning'

export const useToast = () => {
  return (message: string, type: ToastType = 'info', durationMs: number = 4000) => {
    switch (type) {
      case 'success':
        toast.success(message, { duration: durationMs })
        break
      case 'error':
        toast.error(message, { duration: durationMs })
        break
      case 'warning':
        toast.warning(message, { duration: durationMs })
        break
      case 'info':
      default:
        toast.info(message, { duration: durationMs })
        break
    }
  }
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <>
      {children}
      {/* Toaster will be added in the global _app component */}
    </>
  )
}

export default ToastProvider
