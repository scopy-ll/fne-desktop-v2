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
} from '@mui/icons-material'
import { InvoiceItem } from '../lib/types'
import { useToast } from './ToastContext'

type DocumentTableProps = {
  documents: InvoiceItem[]
  loading?: boolean
  onCertify?: (id: number) => void
  onDelete?: (id: number) => void
  onCertifyMany?: (ids: number[]) => void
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
  selectedIds: externalSelectedIds,
  onSelectedIdsChange,
}, ref) => {
  const [page, setPage] = useState(0)
  const [rowsPerPage] = useState(15)
  const [internalSelectedIds, setInternalSelectedIds] = useState<number[]>([])
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [viewUrl, setViewUrl] = useState<string>('')
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean
    docId: number | null
    bulkIds?: number[]
    action: 'certify' | 'delete' | 'bulk_certify' | null
  }>({ open: false, docId: null, bulkIds: undefined, action: null })
  const [actionLoading, setActionLoading] = useState(false)
  const showToast = useToast()

  const frLabel = (v: any) => {
    const s = String(v || '').toLowerCase()
    if (s === 'sale') return 'Vente'
    if (s === 'purchase') return 'Achat'
    if (s === 'cash') return 'Espèces'
    if (s === 'bank_transfer' || s === 'transfer') return 'Virement'
    if (s === 'card' || s === 'credit_card') return 'Carte bancaire'
    if (s === 'cheque' || s === 'check') return 'Chèque'
    if (s === 'mobile_money' || s === 'mobilemoney') return 'Mobile money'
    if (s === 'term' || s === 'on_term' || s === 'a_terme') return 'A terme'
    return String(v || '').toUpperCase()
  }
  const typeColors = (v: any) => {
    const s = String(v || '').toLowerCase()
    if (s === 'sale') return { bg: '#e0e7ff', fg: '#3730a3', border: '#a5b4fc' }
    if (s === 'purchase') return { bg: '#fef3c7', fg: '#92400e', border: '#fcd34d' }
    return { bg: '#e0e7ff', fg: '#3730a3', border: '#a5b4fc' }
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

  const handleOpenConfirm = (docId: number, action: 'certify' | 'delete') => {
    setConfirmModal({ open: true, docId, action })
  }

  const handleOpenBulkCertifyConfirm = () => {
    const bulkIds = selectedIds.filter((id) => {
      const doc: any = documents.find((d: any) => d.id === id)
      return doc && doc.certifiedState !== 'certified'
    })
    setConfirmModal({ open: true, docId: null, bulkIds, action: 'bulk_certify' })
  }

  const handleCloseConfirm = () => {
    setConfirmModal({ open: false, docId: null, action: null })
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

  const getConfirmMessage = () => {
    if (confirmModal.action === 'certify') {
      const doc: any = documents.find((d: any) => d.id === confirmModal.docId)
      return `Êtes-vous sûr de vouloir certifier la facture ${doc?.reference || confirmModal.docId} ?`
    } else if (confirmModal.action === 'delete') {
      const doc: any = documents.find((d: any) => d.id === confirmModal.docId)
      return `Êtes-vous sûr de vouloir supprimer la facture ${doc?.reference || confirmModal.docId} ?`
    } else if (confirmModal.action === 'bulk_certify') {
      const count = confirmModal.bulkIds?.length || 0
      return `Êtes-vous sûr de vouloir certifier ${count} facture(s) ?`
    }
    return ''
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
              setViewUrl(res.url)
            } else {
              setViewUrl('')
            }
            setViewModalOpen(true)
            return
          }
        } catch {}
      }
      if (doc?.token) {
        setViewUrl(doc.token)
        setViewModalOpen(true)
      }
    }
    tryOpenLocal()
  }

  useEffect(() => {
    const off = (window as any).ipc.on('download-saved', (payload: any) => {
      try {
        if (payload && payload.ok && payload.path) {
          showToast(`PDF enregistré dans ${payload.path}`, 'success')
        } else {
          showToast('Téléchargement interrompu', 'warning')
        }
      } catch {}
      setViewModalOpen(false)
      setViewUrl('')
    })
    return () => {
      try { off && off() } catch {}
    }
  }, [])

  const handleCloseModal = () => {
    setViewModalOpen(false)
    setViewUrl('')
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
              <TableCell sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Reference
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Client
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Type de facture
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}>
                Mode de paiement
              </TableCell>
              <TableCell
                align="center"
                sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem', py: 1.5, borderBottom: '1px solid #e5e7eb' }}
              >
                Type de facturation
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
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 500, color: '#333333', fontSize: '0.875rem' }}>
                        {doc.reference || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell>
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
                        label={frLabel(doc.paymentMethod || '-')}
                        size="small"
                        sx={{
                          border: '1px solid #fcd34d',
                          borderRadius: "10px",
                          bgcolor: '#fef3c7',
                          fontSize: '0.75rem',
                          color: '#92400e',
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
                    {/* <TableCell>
                      <Typography variant="body2" sx={{ color: '#666666', fontSize: '0.875rem' }}>
                        {formatDate(doc.transfer_date)}
                      </Typography>
                    </TableCell> */}
                    <TableCell align="center">
                      {doc.certifiedState === 'certified' ? (
                        <Chip
                          icon={<CheckCircleIcon sx={{ fontSize: 16 }} />}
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
                      <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
                        {doc.certifiedState === 'not_certified' ? (
                          <>
                            <Tooltip title="Certifier">
                              <span>
                                <IconButton
                                  size="small"
                                  onClick={() => handleOpenConfirm(doc.id, 'certify')}
                                  sx={{
                                    color: '#3b82f6',
                                    '&:hover': {
                                      bgcolor: '#3b82f6',
                                      color: 'white',
                                    },
                                  }}
                                >
                                  <VerifiedIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            {/* <Tooltip title="Supprimer">
                              <IconButton
                                size="small"
                                onClick={() => handleOpenConfirm(doc.id, 'delete')}
                                sx={{
                                  bgcolor: '#fee2e2',
                                  color: '#991b1b',
                                  '&:hover': {
                                    bgcolor: '#fecaca',
                                  },
                                }}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip> */}
                          </>
                        ) : (
                          <Tooltip title="Voir la facture">
                            <IconButton
                              size="small"
                              onClick={() => handleViewInvoice(doc)}
                              sx={{
                                color: '#3b82f6',
                                '&:hover': {
                                  bgcolor: '#3b82f6',
                                  color: 'white',
                                },
                              }}
                            >
                              <VisibilityIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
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
          <Typography variant="body2" sx={{ color: '#666666', fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
            Affichage {page * rowsPerPage + 1}-{Math.min((page + 1) * rowsPerPage, documents.length)} sur{' '}
            {documents.length}
          </Typography>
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

      {/* Confirm Modal */}
      <Dialog
        open={confirmModal.open}
        onClose={handleCloseConfirm}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 1,
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          },
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {confirmModal.action === 'delete' ? (
              <ErrorIcon sx={{ color: '#ef4444', fontSize: 24 }} />
            ) : (
              <WarningIcon sx={{ color: '#f59e0b', fontSize: 24 }} />
            )}
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333' }}>
              {confirmModal.action === 'certify'
                ? 'Certifier la facture'
                : confirmModal.action === 'delete'
                  ? 'Supprimer la facture'
                  : 'Certifier la sélection'}
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem' }}>
            {getConfirmMessage()}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseConfirm}
            disabled={actionLoading}
            sx={{
              textTransform: 'none',
              color: '#666666',
              '&:hover': {
                bgcolor: '#f5f5f5',
              },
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

      {/* View Invoice Modal */}
      <Dialog
        open={viewModalOpen}
        onClose={handleCloseModal}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            height: '90vh',
            maxHeight: '90vh',
          },
        }}
      >
        <DialogTitle
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #e5e7eb',
            pb: 1.5,
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333' }}>
            Facture certifiée
          </Typography>
          <DialogIconButton
            onClick={handleCloseModal}
            sx={{
              color: '#666666',
              '&:hover': {
                bgcolor: '#f5f5f5',
              },
            }}
          >
            <CloseIcon />
          </DialogIconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 0, height: '100%', overflow: 'hidden' }}>
          {viewUrl ? (
            <Box
              component="iframe"
              src={viewUrl}
              sx={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
              }}
            />
          ) : (
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100%',
                p: 3,
              }}
            >
              <Typography variant="body2" sx={{ color: '#666666' }}>
                URL non disponible
              </Typography>
            </Box>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  )
})

DocumentTable.displayName = 'DocumentTable'

export default DocumentTable
