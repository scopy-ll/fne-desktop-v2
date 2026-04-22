import React, { useState, useEffect, useImperativeHandle, forwardRef } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Box,
  Typography,
  Button,
  IconButton,
  Checkbox,
  Chip,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  IconButton as DialogIconButton,
  CircularProgress,
  Divider,
  FormControl,
  Select,
  MenuItem,
  Menu,
  ListItemIcon,
  ListItemText,
  Drawer,
  Card,
  CardContent,
} from '@mui/material'
import {
  KeyboardArrowLeft as KeyboardArrowLeftIcon,
  KeyboardArrowRight as KeyboardArrowRightIcon,
  CheckCircle as CheckCircleIcon,
  Verified as VerifiedIcon,
  Delete as DeleteIcon,
  Visibility as VisibilityIcon,
  Close as CloseIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  QrCode2 as QrCodeIcon,
  Download as DownloadIcon,
  OpenInNew as OpenInNewIcon,
  Folder as FolderIcon,
} from '@mui/icons-material'
import { InvoiceItem, User } from '../lib/types'
import { useToast } from './ToastContext'
import { useAuth } from './AuthContext'
import { Computer as ComputerIcon } from '@mui/icons-material'

type DocumentTableProps = {
  documents: InvoiceItem[]
  loading?: boolean
  onCertify?: (id: number) => void
  onDelete?: (id: number) => void
  onCertifyMany?: (ids: number[]) => void
  onRefresh?: () => void
  selectedIds?: number[]
  onSelectedIdsChange?: (ids: number[]) => void
}

export type DocumentTableRef = {
  openBulkCertifyConfirm: () => void
}

const formatDate = (dateString?: string) => {
  if (!dateString) return '-'
  const date = new Date(dateString)
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const DocumentTable = forwardRef<DocumentTableRef, DocumentTableProps>(({
  documents,
  loading,
  onCertify,
  onDelete,
  onCertifyMany,
  onRefresh,
  selectedIds: externalSelectedIds,
  onSelectedIdsChange,
}, ref) => {
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(15)
  const [internalSelectedIds, setInternalSelectedIds] = useState<number[]>([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedDoc, setSelectedDoc] = useState<InvoiceItem | null>(null)
  const [viewUrl, setViewUrl] = useState<string>('')
  const [previewModalOpen, setPreviewModalOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean
    docId: number | null
    bulkIds?: number[]
    action: 'certify' | 'delete' | 'bulk_certify' | null
  }>({ open: false, docId: null, bulkIds: undefined, action: null })
  const [actionLoading, setActionLoading] = useState(false)
  const showToast = useToast()
  const { user } = useAuth()

  const calculateTotal = (doc: any) => {
    let totalHT = 0
    if (!doc) return 0
    
    if (doc.items && Array.isArray(doc.items)) {
      doc.items.forEach((item: any) => {
        const qty = item.quantity || 0
        const amount = item.amount || 0
        const lineAmount = qty * amount
        totalHT += lineAmount
      })
    }
    
    return totalHT
  }

  const frLabel = (v: any) => {
    const s = String(v || '').toLowerCase()
    if (s === 'sale') return 'Vente'
    if (s === 'purchase') return 'Avoir'
    if (s === 'cash' || s === 'espece') return 'Espèces'
    if (s === 'bank_transfer' || s === 'transfer' || s === 'virement') return 'Virement'
    if (s === 'card' || s === 'credit_card' || s === 'carte') return 'Carte bancaire'
    if (s === 'cheque' || s === 'check') return 'Chèque'
    if (s === 'mobile_money' || s === 'mobilemoney') return 'Mobile money'
    if (s === 'term' || s === 'on_term' || s === 'a_terme') return 'A terme'
    if (s === 'traite') return 'Traite'
    return String(v || '').toUpperCase()
  }
  const typeColors = (v: any) => {
    const s = String(v || '').toLowerCase()
    if (s === 'sale') return { bg: '#f1f5f9', fg: '#1e293b', border: '#cbd5e1' }
    if (s === 'purchase') return { bg: '#eef2ff', fg: '#4f46e5', border: '#a5b4fc' }
    return { bg: '#f1f5f9', fg: '#1e293b', border: '#cbd5e1' }
  }

  // Use external selectedIds if provided, otherwise use internal state
  const selectedIds = externalSelectedIds !== undefined ? externalSelectedIds : internalSelectedIds

  const setSelectedIds = (value: number[] | ((prev: number[]) => number[])) => {
    if (onSelectedIdsChange) {
      if (typeof value === 'function') {
        onSelectedIdsChange(value(selectedIds))
      } else {
        onSelectedIdsChange(value)
      }
    } else {
      if (typeof value === 'function') {
        setInternalSelectedIds(value)
      } else {
        setInternalSelectedIds(value)
      }
    }
  }

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage)
  }

  const handleRowsPerPageChange = (value: number) => {
    const next = Math.max(1, Number(value) || 15)
    setRowsPerPage(next)
    setPage(0)
  }

  const handleFirstPage = () => {
    setPage(0)
  }

  const handleLastPage = () => {
    setPage(Math.ceil(documents.length / rowsPerPage) - 1)
  }

  const paginatedDocuments = documents.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
  const totalPages = Math.ceil(documents.length / rowsPerPage)

  const toggleSelect = (id: number, checked: boolean) => {
    setSelectedIds((prev) => {
      if (checked) return prev.includes(id) ? prev : [...prev, id]
      return prev.filter((x) => x !== id)
    })
  }

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(paginatedDocuments.map((doc: any) => doc.id))
    } else {
      setSelectedIds([])
    }
  }

  const allSelected = paginatedDocuments.length > 0 && paginatedDocuments.every((doc: any) => selectedIds.includes(doc.id))
  const someSelected = paginatedDocuments.some((doc: any) => selectedIds.includes(doc.id)) && !allSelected

  const eligibleIdsOnPage = paginatedDocuments.filter((f: any) => f.certifiedState !== 'certified').map((f: any) => f.id)
  const allEligibleSelected = eligibleIdsOnPage.length > 0 && eligibleIdsOnPage.every((id) => selectedIds.includes(id))
  const someEligibleSelected = eligibleIdsOnPage.some((id) => selectedIds.includes(id)) && !allEligibleSelected

  const handleOpenConfirm = (docId: number | null, action: 'certify' | 'delete' | 'bulk_certify', bulkIds?: number[]) => {
    if (action === 'certify' && docId) {
      const doc = documents.find((d) => d.id === docId)
      if (doc) {
        setSelectedDoc(doc)
        setDrawerOpen(true)
        return
      }
    }
    setConfirmModal({ open: true, docId, bulkIds, action })
  }

  const handleOpenBulkCertifyConfirm = () => {
    const bulkIds = selectedIds.filter((id) => {
      const doc: any = documents.find((d: any) => d.id === id)
      return doc && doc.certifiedState !== 'certified'
    })
    setConfirmModal({ open: true, docId: null, bulkIds, action: 'bulk_certify' })
  }

  const handleCloseConfirm = () => {
    setConfirmModal((prev) => ({ ...prev, open: false }))
  }

  const handlePlaceSticker = async (doc: any) => {
    try {
      const url = doc?.token
      if (!url) {
        showToast('URL de certification introuvable pour cette facture', 'error')
        return
      }
      const pick = await (window as any).ipc.invoke('select-pdf-file')
      if (!pick || !pick.ok || !pick.filePath) {
        if (pick?.message) showToast(pick.message, 'warning')
        return
      }
      const cfg = await (window as any).ipc.invoke('get-config')
      const stickerParams = cfg?.stickerConfig || { x: undefined, y: undefined, scale: 1 }
      const res = await (window as any).ipc.invoke('stamp-pdf-with-qr', {
        inputPath: pick.filePath,
        url,
        x: stickerParams.x,
        y: stickerParams.y,
        scale: stickerParams.scale
      })
      if (res && res.ok && res.outputPath) {
        showToast('Sticker apposé avec succès', 'success')
        try {
          const exists = await (window as any).ipc.invoke('file-exists', res.outputPath)
          if (exists) {
            const data = await (window as any).ipc.invoke('read-file-as-data-url', res.outputPath)
            if (data && data.ok && data.url) {
              setViewUrl(data.url)
              setDrawerOpen(true)
              return
            }
          }
        } catch {}
      } else {
        showToast(res?.error || 'Échec de l\'apposition du sticker', 'error')
      }
    } catch (e: any) {
      showToast(e?.message || 'Erreur lors de l\'apposition du sticker', 'error')
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmModal.action) return

    const requiresId = confirmModal.action === 'certify' || confirmModal.action === 'delete'
    if (requiresId && !confirmModal.docId) return

    setActionLoading(true)
    try {
      if (confirmModal.action === 'certify') {
        await onCertify?.(confirmModal.docId as number)
      } else if (confirmModal.action === 'delete') {
        await onDelete?.(confirmModal.docId as number)
      } else if (confirmModal.action === 'bulk_certify') {
        const ids = confirmModal.bulkIds || selectedIds
        if (ids && ids.length && onCertifyMany) {
          await onCertifyMany(ids)
          // Clear selection after bulk operation
          setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)))
        }
      }
      handleCloseConfirm()
    } catch (e) {
      console.error(e)
    }
    setActionLoading(false)
  }

  const getConfirmContent = () => {
    if (confirmModal.action === 'delete') {
      const doc: any = documents.find((d: any) => d.id === confirmModal.docId)
      return (
        <DialogContentText>
          Êtes-vous sûr de vouloir supprimer la facture {doc?.reference || confirmModal.docId} ?
        </DialogContentText>
      )
    } else if (confirmModal.action === 'bulk_certify') {
      const count = confirmModal.bulkIds?.length || 0
      return (
        <DialogContentText>
          Êtes-vous sûr de vouloir certifier {count} facture(s) ?
        </DialogContentText>
      )
    }
    return null
  }

  const eligibleSelectedCount = selectedIds.filter((id) => {
    const doc: any = documents.find((d: any) => d.id === id)
    return doc && doc.certifiedState !== 'certified'
  }).length

  const handleViewInvoice = (doc: any) => {
    const sanitize = (s: string) => {
      const r = String(s || '').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').replace(/\s+/g, ' ').trim()
      return r.length > 120 ? r.slice(0, 120) : r
    }
    if (doc) {
      const d = new Date()
      const yyyy = d.getFullYear()
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      const dateStr = `${yyyy}-${mm}-${dd}`
      const refPart = sanitize(doc.reference || 'facture')
      const base = `${refPart}_${dateStr}`
      const name = base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`
      try { (window as any).ipc.send('set-download-context', { filename: name, subdir: undefined, docId: doc.id }) } catch {}
    }
    const tryOpenLocal = async () => {
      const p = doc?.filePath
      if (p) {
        try {
          const exists = await (window as any).ipc.invoke('file-exists', p)
          if (exists) {
            const res = await (window as any).ipc.invoke('read-file-as-data-url', p)
            if (res && res.ok && res.url) {
              handleOpenPreview(res.url)
            }
            return
          }
        } catch {}
      }
      if (doc?.token) {
        handleOpenPreview(doc.token)
      }
    }
    tryOpenLocal()
  }

  useEffect(() => {
    const off = (window as any).ipc.on('download-saved', (payload: any) => {
      try {
        if (payload && payload.ok && payload.path) {
          showToast(`PDF enregistré dans ${payload.path}`, 'success')
          if (onRefresh) onRefresh()
        } else {
          showToast('Téléchargement interrompu', 'warning')
        }
      } catch {}
      setDrawerOpen(false)
      setViewUrl('')
    })
    return () => {
      try { off && off() } catch {}
    }
  }, [])

  const handleCloseDrawer = () => {
    setDrawerOpen(false)
    setViewUrl('')
    setSelectedDoc(null)
  }

  const handleOpenPreview = (url: string) => {
    setPreviewUrl(url)
    setPreviewModalOpen(true)
  }

  const handleClosePreview = () => {
    setPreviewModalOpen(false)
    setPreviewUrl('')
  }

  const handleOpenCertificationLink = () => {
    const doc: any = selectedDoc
    if (!doc || !doc.token) return
    
    // Set download context even for the certification link
    // so if the user downloads from the portal, we know which document it is
    const sanitize = (s: string) => {
      const r = String(s || '').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').replace(/\s+/g, ' ').trim()
      return r.length > 120 ? r.slice(0, 120) : r
    }
    
    const d = new Date()
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const name = `${sanitize(doc.reference || 'facture')}_${dateStr}.pdf`
    
    try { 
      (window as any).ipc.send('set-download-context', { 
        filename: name, 
        subdir: undefined, 
        docId: doc.id 
      }) 
    } catch (e) {
      console.error('Failed to set download context', e)
    }
    
    handleOpenPreview(doc.token)
  }

  const handleDrawerCertify = async () => {
    if (!selectedDoc) return
    setActionLoading(true)
    try {
      await onCertify?.(selectedDoc.id)
      handleCloseDrawer()
    } catch (e) {
      console.error(e)
    }
    setActionLoading(false)
  }

  const handleShowDetails = (doc: any) => {
    setSelectedDoc(doc)
    setDrawerOpen(true)
  }

  // Expose method to parent via ref
  useImperativeHandle(ref, () => ({
    openBulkCertifyConfirm: handleOpenBulkCertifyConfirm,
  }))

  return (
    <Box>
      <TableContainer
        sx={{
          bgcolor: '#ffffff',
          borderRadius: 1,
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          overflowX: 'auto',
          '&::-webkit-scrollbar': {
            height: 8,
          },
          '&::-webkit-scrollbar-track': {
            background: '#f1f1f1',
          },
          '&::-webkit-scrollbar-thumb': {
            background: '#888',
            borderRadius: 4,
            '&:hover': {
              background: '#555',
            },
          },
        }}
      >
        <Table>
          <TableHead>
            <TableRow sx={{ bgcolor: '#f8f9fa' }}>
              <TableCell sx={{ width: 48, py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                <Checkbox
                  color="primary"
                  indeterminate={someEligibleSelected}
                  checked={allEligibleSelected}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedIds((prev) => {
                        const union = new Set([...prev, ...eligibleIdsOnPage])
                        return Array.from(union)
                      })
                    } else {
                      setSelectedIds((prev) => prev.filter((id) => !eligibleIdsOnPage.includes(id)))
                    }
                  }}
                  size="small"
                />
              </TableCell>
              <TableCell align="left" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Reference
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Client
              </TableCell>
              <TableCell
                align="center"
                sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}
              >
                Type
              </TableCell>
              <TableCell
                align="center"
                sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}
              >
                Facturation
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Montant
              </TableCell>
              {/* <TableCell sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Date de transfert
              </TableCell> */}
              <TableCell
                align="center"
                sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}
              >
                Statut
              </TableCell>
              <TableCell
                align="center"
                sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}
              >
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} sx={{ textAlign: 'center', py: 8 }}>
                  <Typography variant="body2" sx={{ color: '#666666' }}>
                    Chargement...
                  </Typography>
                </TableCell>
              </TableRow>
            ) : paginatedDocuments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} sx={{ textAlign: 'center', py: 8 }}>
                  <Typography variant="body2" sx={{ color: '#666666' }}>
                    Aucun document trouvé
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              paginatedDocuments.map((doc: any) => {
                const isSelected = selectedIds.includes(doc.id)
                return (
                  <TableRow
                    key={doc.id}
                    sx={{
                      bgcolor: isSelected ? '#e3f2fd' : 'inherit',
                      '&:hover': {
                        bgcolor: isSelected ? '#bbdefb' : '#f8f9fa',
                      },
                      '& td': {
                        borderBottom: '1px solid #e5e7eb',
                        py: 1.5,
                      },
                    }}
                  >
                    <TableCell>
                      <Checkbox
                        color="primary"
                        disabled={doc.certifiedState === 'certified'}
                        checked={isSelected}
                        onChange={(e) => toggleSelect(doc.id, e.target.checked)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="left">
                      <Typography variant="body2" sx={{ fontWeight: 500, color: '#333333', fontSize: '0.875rem' }}>
                        {doc.reference || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Typography variant="body2" sx={{ fontWeight: 500, color: '#333333', fontSize: '0.875rem' }}>
                        {doc.clientCompanyName || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        label={frLabel(doc.invoiceType || '-')}
                        size="small"
                        sx={{
                          border: `1px solid ${typeColors(doc.invoiceType).border}`,
                          bgcolor: typeColors(doc.invoiceType).bg,
                          color: typeColors(doc.invoiceType).fg,
                          borderRadius: "10px",
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          height: 24,
                        }}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        label={(doc.template || '-').toUpperCase()}
                        size="small"
                        sx={{
                          border: '1px solid #93c5fd',
                          bgcolor: '#dbeafe',
                          borderRadius: "10px",
                          fontSize: '0.75rem',
                          color: '#1e40af',
                          fontWeight: 600,
                          height: 24,
                        }}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem' }}>
                        {new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(calculateTotal(doc) * 1.18)}
                      </Typography>
                    </TableCell>
                    {/* <TableCell>
                      <Typography variant="body2" sx={{ color: '#666666', fontSize: '0.875rem' }}>
                        {formatDate(doc.transfer_date)}
                      </Typography>
                    </TableCell> */}
                    <TableCell align="center">
                      {doc.certifiedState === 'certified' ? (
                        <Chip
                          label="Certifiée"
                          size="small"
                          sx={{
                            border: '1px solid #6ee7b7',
                            borderRadius: "10px",
                            bgcolor: '#d1fae5',
                            fontSize: '0.75rem',
                            color: '#065f46',
                            fontWeight: 600,
                            height: 24,                           
                          }}
                        />
                      ) : (
                        <Chip
                          label="Non certifiée"
                          size="small"
                          sx={{
                            border: '1px solid #fca5a5',
                            borderRadius: "10px",
                            bgcolor: '#fee2e2',
                            fontSize: '0.75rem',
                            color: '#991b1b',
                            fontWeight: 600,
                            height: 24,
                          }}
                        />
                      )}
                    </TableCell>
                    <TableCell align="center">
                      <Button
                        size="small"
                        onClick={() => handleShowDetails(doc)}
                        variant="contained"
                        startIcon={doc.certifiedState === 'certified' ? <VisibilityIcon sx={{ fontSize: '14px !important' }} /> : <VerifiedIcon sx={{ fontSize: '14px !important' }} />}
                        sx={{
                          textTransform: 'none',
                          fontSize: '0.7rem',
                          bgcolor: doc.certifiedState === 'certified' ? '#f8fafc' : '#3b82f6',
                          color: doc.certifiedState === 'certified' ? '#475569' : '#ffffff',
                          fontWeight: 700,
                          borderRadius: 1,
                          px: 1.5,
                          py: 0.5,
                          minWidth: '90px',
                          border: doc.certifiedState === 'certified' ? '1px solid #e2e8f0' : 'none',
                          boxShadow: 'none',
                          '&:hover': {
                            bgcolor: doc.certifiedState === 'certified' ? '#f1f5f9' : '#2563eb',
                            boxShadow: doc.certifiedState === 'certified' ? 'none' : '0 2px 4px rgba(59, 130, 246, 0.3)',
                          },
                        }}
                      >
                        {doc.certifiedState === 'certified' ? 'Voir' : 'Certifier'}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination */}
      {documents.length > 0 && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', sm: 'center' },
            gap: { xs: 2, sm: 0 },
            mt: 2,
            px: { xs: 1, sm: 2 },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: '#666666', fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
              Affichage {page * rowsPerPage + 1}-{Math.min((page + 1) * rowsPerPage, documents.length)} sur{' '}
              {documents.length}
            </Typography>
            <FormControl
              size="small"
              sx={{
                minWidth: 120,
                '& .MuiOutlinedInput-notchedOutline': { borderColor: '#e5e7eb' },
              }}
            >
              <Select
                value={rowsPerPage}
                onChange={(e) => handleRowsPerPageChange(Number(e.target.value))}
                sx={{
                  fontSize: { xs: '0.7rem', sm: '0.75rem' },
                  color: '#333333',
                  bgcolor: 'white',
                }}
              >
                {[10, 15, 25, 50, 100].map((n) => (
                  <MenuItem key={n} value={n} sx={{ fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
                    {n} / page
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1 }, flexWrap: 'wrap' }}>
            <Button
              onClick={handleFirstPage}
              disabled={page === 0}
              sx={{
                textTransform: 'none',
                color: '#333333',
                fontSize: { xs: '0.7rem', sm: '0.75rem' },
                minWidth: 'auto',
                px: { xs: 1, sm: 1.5 },
                display: { xs: 'none', sm: 'inline-flex' },
                '&:disabled': {
                  color: '#999999',
                },
              }}
            >
              Première
            </Button>
            <IconButton
              onClick={() => handleChangePage(null, page - 1)}
              disabled={page === 0}
              sx={{
                color: '#333333',
                '&:disabled': {
                  color: '#999999',
                },
              }}
              size="small"
            >
              <KeyboardArrowLeftIcon />
            </IconButton>
            {/* <Typography sx={{ color: '#666666', fontSize: { xs: '0.7rem', sm: '0.75rem' }, px: { xs: 0.5, sm: 1 }, display: { xs: 'none', sm: 'block' } }}>
              &lt; Précédent
            </Typography> */}
            {Array.from({ length: Math.min(8, totalPages) }, (_, i) => {
              const pageNum = i + 1
              const isActive = page === i
              return (
                <Button
                  key={pageNum}
                  onClick={() => handleChangePage(null, i)}
                  sx={{
                    minWidth: { xs: 28, sm: 32 },
                    height: { xs: 28, sm: 32 },
                    px: { xs: 0.5, sm: 1 },
                    bgcolor: isActive ? '#3b82f6' : 'transparent',
                    color: isActive ? 'white' : '#333333',
                    fontSize: { xs: '0.7rem', sm: '0.75rem' },
                    fontWeight: isActive ? 600 : 400,
                    '&:hover': {
                      bgcolor: isActive ? '#2563eb' : 'rgba(0,0,0,0.05)',
                    },
                  }}
                >
                  {pageNum}
                </Button>
              )
            })}
            {totalPages > 8 && (
              <>
                <Typography sx={{ color: '#666666', fontSize: { xs: '0.7rem', sm: '0.75rem' }, px: { xs: 0.5, sm: 1 }, display: { xs: 'none', sm: 'block' } }}>
                  ...
                </Typography>
                <Button
                  onClick={() => handleChangePage(null, totalPages - 1)}
                  sx={{
                    minWidth: { xs: 28, sm: 32 },
                    height: { xs: 28, sm: 32 },
                    px: { xs: 0.5, sm: 1 },
                    color: '#333333',
                    fontSize: { xs: '0.7rem', sm: '0.75rem' },
                    display: { xs: 'none', sm: 'inline-flex' },
                    '&:hover': {
                      bgcolor: 'rgba(0,0,0,0.05)',
                    },
                  }}
                >
                  {totalPages}
                </Button>
              </>
            )}
            {/* <Typography sx={{ color: '#666666', fontSize: { xs: '0.7rem', sm: '0.75rem' }, px: { xs: 0.5, sm: 1 }, display: { xs: 'none', sm: 'block' } }}>
              Suivant &gt;
            </Typography> */}
            <IconButton
              onClick={() => handleChangePage(null, page + 1)}
              disabled={page >= totalPages - 1}
              sx={{
                color: '#333333',
                '&:disabled': {
                  color: '#999999',
                },
              }}
              size="small"
            >
              <KeyboardArrowRightIcon />
            </IconButton>
            <Button
              onClick={handleLastPage}
              disabled={page >= totalPages - 1}
              sx={{
                textTransform: 'none',
                color: '#333333',
                fontSize: { xs: '0.7rem', sm: '0.75rem' },
                minWidth: 'auto',
                px: { xs: 1, sm: 1.5 },
                display: { xs: 'none', sm: 'inline-flex' },
                '&:disabled': {
                  color: '#999999',
                },
              }}
            >
              Dernière
            </Button>
          </Box>
        </Box>
      )}

      {/* Unified Invoice Drawer (View & Certify) */}


      {/* Confirm Modal */}
      <Dialog
        open={confirmModal.open}
        onClose={handleCloseConfirm}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle
          sx={{
            borderBottom: confirmModal.action === 'delete' ? '1px solid #fee2e2' : '1px solid #e0f2fe',
            bgcolor: confirmModal.action === 'delete' ? '#fef2f2' : '#f0f9ff',
            py: 2
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {confirmModal.action === 'delete' ? (
              <ErrorIcon sx={{ color: '#ef4444', fontSize: 24 }} />
            ) : (
              <WarningIcon sx={{ color: '#0369a1', fontSize: 24 }} />
            )}
            <Typography variant="h6" sx={{ fontWeight: 600, color: confirmModal.action === 'delete' ? '#b91c1c' : '#0369a1' }}>
              {confirmModal.action === 'certify'
                ? 'Certifier la facture'
                : confirmModal.action === 'delete'
                  ? 'Supprimer la facture'
                  : 'Certifier la sélection'}
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          {getConfirmContent()}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button
            onClick={handleCloseConfirm}
            disabled={actionLoading}
            variant="outlined"
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              borderColor: '#e2e8f0',
              color: '#64748b',
              '&:hover': {
                bgcolor: '#f8fafc',
                borderColor: '#cbd5e1'
              }
            }}
          >
            Annuler
          </Button>
          <Button
            onClick={handleConfirmAction}
            variant="contained"
            disabled={actionLoading}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              bgcolor: confirmModal.action === 'delete' ? '#ef4444' : '#3b82f6',
              color: 'white',
              '&:hover': {
                bgcolor: confirmModal.action === 'delete' ? '#dc2626' : '#2563eb',
              },
              '&:disabled': {
                bgcolor: '#e5e7eb',
                color: '#9ca3af',
              },
            }}
            startIcon={actionLoading ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {actionLoading
              ? 'En cours...'
              : confirmModal.action === 'certify'
                ? 'Certifier'
                : confirmModal.action === 'delete'
                  ? 'Supprimer'
                  : 'Certifier la sélection'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Unified Invoice Drawer (View & Certify) */}
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={handleCloseDrawer}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: '60%', md: '50%', lg: '40%' },
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #e5e7eb',
            p: 2,
            bgcolor: '#f8fafc',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            {selectedDoc?.certifiedState === 'certified' ? (
              <CheckCircleIcon sx={{ color: '#10b981' }} />
            ) : (
              <VerifiedIcon sx={{ color: '#3b82f6' }} />
            )}
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b', lineHeight: 1.2 }}>
                {selectedDoc?.certifiedState === 'certified' ? 'Facture certifiée' : 'Certification de facture'}
              </Typography>
              <Typography variant="caption" sx={{ color: '#64748b' }}>
                {selectedDoc?.reference || 'Référence inconnue'}
              </Typography>
            </Box>
          </Box>
          <IconButton
            onClick={handleCloseDrawer}
            sx={{
              color: '#64748b',
              '&:hover': {
                bgcolor: '#f1f5f9',
                color: '#1e293b',
              },
            }}
          >
            <CloseIcon />
          </IconButton>
        </Box>

        <Box sx={{ flex: 1, overflow: 'auto', bgcolor: '#f1f5f9', p: 0 }}>
          {/* Common Invoice Details Section (For both states) */}
          <Box sx={{ p: 3, pb: 0 }}>
            <Card sx={{ borderRadius: 0.5, border: '1px solid #e2e8f0', boxShadow: 'none', mb: 3 }}>
              <CardContent sx={{ p: 0 }}>
                <Box sx={{ p: 2, borderBottom: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
                  <Typography variant="caption" color="textSecondary" sx={{ textTransform: 'uppercase', fontWeight: 700 }}>Client</Typography>
                  <Typography variant="h6" sx={{ fontWeight: 700, mt: 0.5 }}>{selectedDoc?.clientCompanyName || '-'}</Typography>
                  {selectedDoc?.clientPhone && (
                    <Typography variant="body2" sx={{ color: '#64748b' }}>Tél: {selectedDoc.clientPhone}</Typography>
                  )}
                </Box>
                
                <Box sx={{ p: 2, display: 'flex', flexWrap: 'wrap', rowGap: 3 }}>
                  <Box sx={{ width: '50%' }}>
                    <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>RÉFÉRENCE</Typography>
                    <Typography variant="body1" fontWeight={600}>{selectedDoc?.reference || '-'}</Typography>
                  </Box>
                  <Box sx={{ width: '50%' }}>
                    <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>TYPE</Typography>
                    <Typography variant="body1" fontWeight={600}>{frLabel(selectedDoc?.invoiceType)}</Typography>
                  </Box>
                  <Box sx={{ width: '50%' }}>
                    <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>MODE DE PAIEMENT</Typography>
                    <Typography variant="body1" fontWeight={600}>{frLabel(selectedDoc?.paymentMethod)}</Typography>
                  </Box>
                  <Box sx={{ width: '50%' }}>
                    <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>TYPE DE FACTURATION</Typography>
                    <Typography variant="body1" fontWeight={600}>{selectedDoc?.template || '-'}</Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>

            <Card sx={{ borderRadius: 0.5, border: '1px solid #e2e8f0', boxShadow: 'none', mb: 3 }}>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="caption" color="textSecondary" sx={{ textTransform: 'uppercase', fontWeight: 700, mb: 2, display: 'block' }}>Récapitulatif financier</Typography>
                
                {(() => {
                  const totalHT = calculateTotal(selectedDoc)
                  const totalTVA = totalHT * 0.18
                  const totalTTC = totalHT + totalTVA
                  const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 })
                  
                  return (
                    <Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                        <Typography variant="body2" color="textSecondary">Montant HT</Typography>
                        <Typography variant="body2" fontWeight={500}>{fmt.format(totalHT)}</Typography>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                        <Typography variant="body2" color="textSecondary">TVA (18%)</Typography>
                        <Typography variant="body2" fontWeight={500}>{fmt.format(totalTVA)}</Typography>
                      </Box>
                      <Divider sx={{ my: 1.5, borderStyle: 'dashed' }} />
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1.5 }}>
                        <Typography variant="body2" color="textSecondary">Mode de paiement</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ color: '#1e293b' }}>
                          {frLabel(selectedDoc?.paymentMethod)}
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <Typography variant="subtitle1" fontWeight={700}>TOTAL TTC</Typography>
                        <Typography variant="h5" fontWeight={800} color="primary">
                          {fmt.format(totalTTC)}
                        </Typography>
                      </Box>
                    </Box>
                  )
                })()}
              </CardContent>
            </Card>
          </Box>

          {selectedDoc?.certifiedState === 'certified' ? (
            /* View Mode Options */
            <Box sx={{ p: 3, pt: 0 }}>
              {/* Certification Post Info */}
              {(selectedDoc as any).post_name && (
                <Box sx={{ mb: 3 }}>
                  <Typography variant="caption" color="textSecondary" sx={{ textTransform: 'uppercase', fontWeight: 700, mb: 1, display: 'block' }}>Poste de certification</Typography>
                  <Card elevation={0} sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 0.5 }}>
                    <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Box sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <ComputerIcon sx={{ color: '#3b82f6', fontSize: 18 }} />
                          </Box>
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                              {(selectedDoc as any).post_name}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              Certification effectuée par ce poste
                            </Typography>
                          </Box>
                        </Box>
                        {user?.id === (selectedDoc as any).post_id && (
                          <Box sx={{ px: 1, py: 0.25, bgcolor: '#dcfce7', borderRadius: 10, border: '1px solid #bbf7d0' }}>
                            <Typography sx={{ fontSize: '0.65rem', fontWeight: 700, color: '#166534' }}>MON POSTE</Typography>
                          </Box>
                        )}
                      </Box>
                    </CardContent>
                  </Card>
                </Box>
              )}

              <Typography variant="caption" color="textSecondary" sx={{ textTransform: 'uppercase', fontWeight: 700, mb: 2, display: 'block' }}>Actions & Fichiers</Typography>
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {/* Download / Open from Token */}
                {(selectedDoc as any)?.token && (
                  <Button
                    fullWidth
                    variant="contained"
                    startIcon={<OpenInNewIcon />}
                    onClick={handleOpenCertificationLink}
                    sx={{ py: 1.5, textTransform: 'none', borderRadius: 0.5, fontWeight: 700, bgcolor: '#3b82f6' }}
                  >
                    Ouvrir le lien de la facture certifiée
                  </Button>
                )}

                {/* Local File Path if exported */}
                {(selectedDoc as any).filePath ? (
                  <Box sx={{ p: 2, bgcolor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                      <FolderIcon sx={{ color: '#64748b', fontSize: 20 }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#1e293b' }}>Fichier téléchargé localement</Typography>
                    </Box>
                    <Typography 
                      variant="caption" 
                      sx={{ 
                        display: 'block', 
                        p: 1, 
                        bgcolor: '#f8fafc', 
                        border: '1px solid #f1f5f9', 
                        borderRadius: 0.25,
                        wordBreak: 'break-all',
                        color: '#64748b',
                        fontFamily: 'monospace',
                        mb: 2
                      }}
                    >
                      {(selectedDoc as any).filePath}
                    </Typography>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<VisibilityIcon />}
                      onClick={() => handleViewInvoice(selectedDoc)}
                      sx={{ textTransform: 'none', borderRadius: 0.5, fontWeight: 600 }}
                    >
                      Afficher
                    </Button>
                  </Box>
                ) : (selectedDoc as any)?.token && (
                  <Box sx={{ p: 2, bgcolor: '#fff7ed', border: '1px solid #ffedd5', borderRadius: 0.5, display: 'flex', gap: 1.5 }}>
                    <WarningIcon sx={{ color: '#f59e0b', fontSize: 20 }} />
                    <Typography variant="caption" sx={{ color: '#9a3412' }}>
                      Cette facture est certifiée en ligne mais n'a pas encore été téléchargée localement.
                    </Typography>
                  </Box>
                )}
              </Box>
            </Box>
          ) : (
            /* Certify Mode Actions */
            <Box sx={{ p: 3, pt: 0 }}>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={handleCloseDrawer}
                  disabled={actionLoading}
                  sx={{ py: 1.5, textTransform: 'none', borderRadius: 0.5, fontWeight: 600, color: '#64748b', borderColor: '#e2e8f0' }}
                >
                  Annuler
                </Button>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={handleDrawerCertify}
                  disabled={actionLoading}
                  startIcon={actionLoading ? <CircularProgress size={20} color="inherit" /> : <VerifiedIcon />}
                  sx={{ py: 1.5, textTransform: 'none', borderRadius: 0.5, fontWeight: 700, bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' } }}
                >
                  {actionLoading ? 'Certification...' : 'Confirmer la certification'}
                </Button>
              </Box>

              <Box sx={{ mt: 3, p: 2, bgcolor: '#eff6ff', borderRadius: 0.5, border: '1px solid #dbeafe', display: 'flex', gap: 1.5 }}>
                <WarningIcon sx={{ color: '#3b82f6', fontSize: 20 }} />
                <Typography variant="caption" sx={{ color: '#1e40af', lineHeight: 1.4 }}>
                  En confirmant la certification, les données de cette facture seront transmises au portail FNE. Cette action est irréversible.
                </Typography>
              </Box>
            </Box>
          )}
        </Box>
      </Drawer>

      {/* Preview Modal for Certification Link */}
      <Dialog
        open={previewModalOpen}
        onClose={handleClosePreview}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            height: '90vh',
            maxHeight: '90vh',
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #e2e8f0',
            bgcolor: '#f8fafc',
            py: 2,
            px: 3
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b' }}>
            Aperçu de la certification
          </Typography>
          <IconButton
            onClick={handleClosePreview}
            size="small"
            sx={{
              color: '#64748b',
              '&:hover': {
                bgcolor: '#f1f5f9',
                color: '#1e293b'
              }
            }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 0, bgcolor: '#f1f5f9', height: '100%', overflow: 'hidden' }}>
          {previewUrl ? (
            <iframe
              src={previewUrl}
              style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
              title="Certification Preview"
            />
          ) : (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
              <CircularProgress />
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
          <Button
            onClick={handleClosePreview}
            variant="contained"
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 4,
              bgcolor: '#3b82f6',
              '&:hover': {
                bgcolor: '#2563eb'
              }
            }}
          >
            Fermer
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
})

DocumentTable.displayName = 'DocumentTable'

export default DocumentTable
