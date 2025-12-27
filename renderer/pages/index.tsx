import React, { useState, useEffect, useRef } from 'react'
import Router from 'next/router'
import Head from 'next/head'
import {
  Box,
  Typography,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Card,
  CardHeader,
  CardContent,
  Divider,
  LinearProgress,
  Skeleton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material'
import {
  Error as ErrorIcon,
} from '@mui/icons-material'
import { InvoiceItem } from '../lib/types'
import { useToast } from '../components/ToastContext'
import { getToken, sendForCertification, getUser } from '../lib/api'
import DocumentTable, { DocumentTableRef } from '../components/DocumentTable'
import { checkERPConfigCompleteness, formatOdooDatetime } from '../lib/utils'
import { fetchInvoices, updateInvoiceRecord, syncInvoices } from '../lib/erpXmlRpc'


export default function Template3Page() {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterInvoiceType, setFilterInvoiceType] = useState('')
  const [filterPeriod, setFilterPeriod] = useState('')
  const [filterPaymentMethod, setFilterPaymentMethod] = useState('')
  const [filterTemplate, setFilterTemplate] = useState('')
  const [documents, setDocuments] = useState<InvoiceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [errorOpen, setErrorOpen] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const documentTableRef = useRef<DocumentTableRef>(null)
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

  useEffect(() => {
    const token = getToken()
    if (!token) {
      Router.push('/login')
      return
    }
    loadDocuments()

    const off = (window as any).ipc.on('download-saved', (payload: any) => {
      try {
        if (payload && payload.ok && payload.id && payload.path) {
          setDocuments((prev) =>
            prev.map((d) => (d.id === payload.id ? { ...d, filePath: payload.path } as any : d))
          )
        }
      } catch { }
    })
    return () => {
      try { off && off() } catch { }
    }
  }, [])

  async function loadDocuments() {
    setLoading(true)
    try {
      const cfg = await (window as any).ipc.invoke('get-config')
      const { complete: isConfigComplete } = await checkERPConfigCompleteness(cfg)

      if (!isConfigComplete) {
        setLoading(false)
        return
      }

      const syncRes = await syncInvoices()
      if (!syncRes.ok) {
        const reason = syncRes.error || 'Impossible de se connecter à l\'ERP ou à la base de données.'
        setErrorMessage(reason)
        setErrorOpen(true)
      }
      const invoices = await fetchInvoices()

      // Synchronisation externe via API retirée

      setDocuments(invoices as any[])
    } catch (e) {
      console.error(e)
      showToast('Erreur lors du chargement des factures', 'error')
    }
    setLoading(false)
  }

  function handleRetry() {
    setErrorOpen(false)
    loadDocuments()
  }

  function handleGoToConfig() {
    setErrorOpen(false)
    Router.push('/config')
  }

  async function handleDelete(id: number) {
    try {
      const res = await (window as any).ipc.invoke('delete-record', id)
      if (!(res && res.ok)) throw new Error('Suppression locale échouée')
      loadDocuments()
      showToast('Facture supprimée', 'success')
    } catch (e) {
      console.error(e)
      showToast('Erreur lors de la suppression', 'error')
    }
  }

  async function handleCertify(id: number) {
    try {
      const doc = documents.find((d: any) => d.id === id)
      if (!doc) {
        showToast('Facture non trouvée', 'error')
        return
      }
      // console.log('----DOC----', doc);

      const res = await sendForCertification(doc)
      if (res.ok) {
        const user = getUser<any>()
        await updateInvoiceRecord(id, {
          etat_certif: true,
          date_certif: formatOdooDatetime(new Date()),
          token: res.data?.token,
          workstation_id: user?.id,
        })
        loadDocuments()
        showToast('Facture certifiée avec succès', 'success')
      } else {
        showToast('La certification a échoué', 'error')
      }
    } catch (e) {
      console.error(e)
      const msg = (e as Error)?.message || 'Erreur lors de la certification'
      showToast(msg, 'error')
    }
  }

  async function handleCertifyMany(ids: number[]) {
    try {
      const toCertify = ids
        .map((id) => documents.find((d: any) => d.id === id))
        .filter((d: any): d is InvoiceItem => !!d && d.certifiedState !== 'certified')

      if (toCertify.length === 0) {
        showToast('Aucune facture éligible sélectionnée', 'warning')
        return
      }

      let success = 0
      let failed = 0

      for (const doc of toCertify as any) {
        try {
          const res = await sendForCertification(doc)
          if (res && res.ok) {
            const user = getUser<any>()
            await updateInvoiceRecord(doc.id, {
              etat_certif: true,
              date_certif: formatOdooDatetime(new Date()),
              workstation_id: user?.id,
            })
            success++
          } else {
            failed++
          }
        } catch (e) {
          console.error(e)
          failed++
        }
      }

      await loadDocuments()

      // Clear selection after bulk operation
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)))

      if (failed === 0) {
        showToast(`Certification terminée: ${success}/${toCertify.length} réussies`, 'success')
      } else {
        showToast(`Certification groupée: ${success} réussies, ${failed} échecs`, 'warning')
      }
    } catch (e) {
      console.error(e)
      const msg = (e as Error)?.message || 'Erreur lors de la certification groupée'
      showToast(msg, 'error')
    }
  }

  // Get unique values for filter options
  const uniqueInvoiceTypes = Array.from(new Set(documents.map((d) => d.invoiceType).filter(Boolean)))
  const uniquePaymentMethods = Array.from(new Set(documents.map((d) => d.paymentMethod).filter(Boolean)))
  const uniqueTemplates = Array.from(new Set(documents.map((d) => d.template).filter(Boolean)))

  // Filter documents based on search and filters
  function parseCertifiedDate(doc: any): Date | null {
    const raw =
      doc.certifiedDate ||
      doc.certified_date ||
      doc.date_certif ||
      doc.certifiedAt ||
      null
    if (!raw) return null
    const d = new Date(raw)
    return isNaN(d.getTime()) ? null : d
  }
  function isWithinPeriod(date: Date, period: string): boolean {
    const now = new Date()
    const start = new Date()
    const end = new Date()
    switch (period) {
      case 'today':
        start.setHours(0, 0, 0, 0)
        end.setHours(23, 59, 59, 999)
        break
      case 'last_7_days':
        end.setHours(23, 59, 59, 999)
        start.setDate(end.getDate() - 6)
        start.setHours(0, 0, 0, 0)
        break
      case 'this_month':
        start.setDate(1)
        start.setHours(0, 0, 0, 0)
        end.setMonth(now.getMonth() + 1, 0)
        end.setHours(23, 59, 59, 999)
        break
      case 'last_month':
        start.setMonth(now.getMonth() - 1, 1)
        start.setHours(0, 0, 0, 0)
        end.setMonth(now.getMonth(), 0)
        end.setHours(23, 59, 59, 999)
        break
      default:
        return true
    }
    return date >= start && date <= end
  }
  const filteredDocuments: InvoiceItem[] = documents.filter((doc) => {
    // Search filter: reference and client
    const matchesSearch =
      !searchQuery ||
      doc.reference.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.clientCompanyName?.toLowerCase().includes(searchQuery.toLowerCase())

    // Status filter
    const matchesStatus =
      !filterStatus ||
      (filterStatus === 'certified' && doc.certifiedState === 'certified') ||
      (filterStatus === 'not_certified' && doc.certifiedState === 'not_certified')

    // Invoice type filter
    const matchesInvoiceType = !filterInvoiceType || String(doc.invoiceType) === filterInvoiceType

    // Payment method filter
    const matchesPaymentMethod = !filterPaymentMethod || doc.paymentMethod === filterPaymentMethod

    // Template filter
    const matchesTemplate = !filterTemplate || doc.template === filterTemplate
    // Period filter: when set, only certified invoices within period are shown
    const cDate = parseCertifiedDate(doc)
    const matchesPeriod =
      !filterPeriod ||
      (doc.certifiedState === 'certified' && !!cDate && isWithinPeriod(cDate, filterPeriod))
    return matchesSearch && matchesStatus && matchesInvoiceType && matchesPaymentMethod && matchesTemplate && matchesPeriod
  }).sort((a, b) => {
    const aCertified = a.certifiedState === 'certified'
    const bCertified = b.certifiedState === 'certified'
    if (aCertified === bCertified) return 0
    return aCertified ? 1 : -1
  })

  // Calculate stats
  const totalTransferees = documents.length
  const certifiees = documents.filter((d: any) => d.certifiedState === 'certified').length
  const nonCertifiees = documents.filter((d: any) => d.certifiedState === 'not_certified').length
  const countVente = documents.filter((d: any) => String(d.invoiceType).toLowerCase() === 'sale').length
  const countAchat = documents.filter((d: any) => String(d.invoiceType).toLowerCase() === 'purchase').length
  // const countB2B = documents.filter((d: any) => String(d.template).toUpperCase() === 'B2B').length
  // const countB2C = documents.filter((d: any) => String(d.template).toUpperCase() === 'B2C').length
  const pct = (n: number) => (totalTransferees > 0 ? Math.round((n / totalTransferees) * 100) : 0)

  return (
    <Box>
      <Head>
        <title>Tableau de bord - FNE CONNECT</title>
      </Head>
      <Card
        elevation={0}
        sx={{
          border: 'none',
          borderRadius: 0,
          mb: 3,
        }}
      >
        <CardHeader
          title={
            <Typography variant="h4" sx={{ fontWeight: 700, color: '#333333', fontSize: { xs: '1.25rem', sm: '1.75rem' } }}>
              Vos factures
            </Typography>
          }
          subheader={
            <Typography variant="body1" sx={{ color: '#666666', fontSize: { xs: '0.75rem', sm: '0.875rem' }, mt: 1 }}>
              Trouvez et gérez vos factures
            </Typography>
          }
          sx={{
            bgcolor: '#f3f6f9',
            py: 2.5,
            px: 0
          }}
        />
      </Card>

      {/* Stats Section */}
      <Box sx={{ mb: 3, display: 'flex', gap: 2 }}>
        <Card sx={{ borderRadius: 0.5, border: 'none', flex: 1 }}>
          <CardHeader
            title={<Typography sx={{ fontWeight: 700, fontSize: '1rem' }}>Statistiques général</Typography>}
            sx={{ pb: 0 }}
          />
          <CardContent sx={{ pt: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'stretch' }}>
              <Box sx={{ flex: 1, px: 2 }}>
                <Typography sx={{ color: '#64748bff', fontSize: '0.875rem', fontWeight: 600 }}>Total</Typography>
                {loading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', height: 32 }}>
                    <CircularProgress size={20} color='info' />
                  </Box>
                ) : (
                  <Typography sx={{ fontSize: { xs: '1.75rem', sm: '2rem' }, fontWeight: 700, color: '#333333' }}>
                    {totalTransferees}
                  </Typography>
                )}
              </Box>
              <Divider orientation="vertical" flexItem />
              <Box sx={{ flex: 1, px: 2 }}>
                <Typography sx={{ color: '#648b67ff', fontSize: '0.875rem', fontWeight: 600 }}>Certifiées</Typography>
                {loading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', height: 32 }}>
                    <CircularProgress size={20} color='info' />
                  </Box>
                ) : (
                  <Typography sx={{ fontSize: { xs: '1.75rem', sm: '2rem' }, fontWeight: 700, color: '#333333' }}>
                    {certifiees}
                  </Typography>
                )}
              </Box>
              <Divider orientation="vertical" flexItem />
              <Box sx={{ flex: 1, px: 2 }}>
                <Typography sx={{ color: '#8b6464ff', fontSize: '0.875rem', fontWeight: 600 }}>Non certifiées</Typography>
                {loading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', height: 32 }}>
                    <CircularProgress size={20} color='info' />
                  </Box>
                ) : (
                  <Typography sx={{ fontSize: { xs: '1.75rem', sm: '2rem' }, fontWeight: 700, color: '#333333' }}>
                    {nonCertifiees}
                  </Typography>
                )}
              </Box>
            </Box>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 0.5, border: 'none', flex: 1 }}>
          <CardHeader
            title={<Typography sx={{ fontWeight: 700, fontSize: '1rem' }}>Statistiques par type</Typography>}
            sx={{ pb: 0 }}
          />
          <CardContent sx={{ pt: 2 }}>
            <Box
              sx={{
                gridTemplateColumns: { xs: '110px 1fr 40px', sm: '140px 1fr 48px' },
                alignItems: 'center',
                display: 'grid',
                columnGap: 2,
                rowGap: 1.5,
              }}
            >
              <Typography sx={{ color: '#64748b', fontSize: '0.875rem' }}>Factures de vente</Typography>
              <LinearProgress
                variant="determinate"
                value={pct(countVente)}
                sx={{
                  height: 8,
                  borderRadius: 999,
                  bgcolor: '#eef2f7',
                  '& .MuiLinearProgress-bar': { bgcolor: '#1d4ed8', borderRadius: 999 },
                }}
              />
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', textAlign: 'right' }}>
                {countVente}
              </Typography>

              <Typography sx={{ color: '#64748b', fontSize: '0.875rem' }}>Factures d'avoir</Typography>
              <LinearProgress
                variant="determinate"
                value={pct(countAchat)}
                sx={{
                  height: 8,
                  borderRadius: 999,
                  bgcolor: '#eef2f7',
                  '& .MuiLinearProgress-bar': { bgcolor: '#1d4ed8', borderRadius: 999 },
                }}
              />
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', textAlign: 'right' }}>
                {countAchat}
              </Typography>

              {/* <Typography sx={{ color: '#64748b', fontSize: '0.875rem' }}>B2B</Typography>
              <LinearProgress
                variant="determinate"
                value={pct(countB2B)}
                sx={{
                  height: 8,
                  borderRadius: 999,
                  bgcolor: '#eef2f7',
                  '& .MuiLinearProgress-bar': { bgcolor: '#1d4ed8', borderRadius: 999 },
                }}
              />
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', textAlign: 'right' }}>
                {countB2B}
              </Typography>

              <Typography sx={{ color: '#64748b', fontSize: '0.875rem' }}>B2C</Typography>
              <LinearProgress
                variant="determinate"
                value={pct(countB2C)}
                sx={{
                  height: 8,
                  borderRadius: 999,
                  bgcolor: '#eef2f7',
                  '& .MuiLinearProgress-bar': { bgcolor: '#1d4ed8', borderRadius: 999 },
                }}
              />
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', textAlign: 'right' }}>
                {countB2C}
              </Typography> */}
            </Box>
          </CardContent>
        </Card>
      </Box>

      {/* Search and Filter Section */}
      <Box sx={{ mb: 3 }}>
        <Box
          sx={{
            display: 'flex',
            gap: 1.5,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <TextField
            placeholder="Rechercher..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            size="small"
            sx={{
              width: 220,
              '& .MuiOutlinedInput-root': {
                borderRadius: 0.5,
                height: 36,
                bgcolor: '#ffffff',
                '& fieldset': { borderColor: '#e5e7eb' },
                '&:hover fieldset': { borderColor: '#d1d5db' },
                '&.Mui-focused fieldset': { borderColor: '#3b82f6' },
                '& input': { py: 0.75 },
              },
            }}
          />

          <FormControl
            size="small"
            sx={{
              width: 170,
              '& .MuiOutlinedInput-root': {
                borderRadius: 0.5,
                height: 36,
                bgcolor: '#ffffff',
                '& fieldset': { borderColor: '#e5e7eb' },
                '&:hover fieldset': { borderColor: '#d1d5db' },
                '&.Mui-focused fieldset': { borderColor: '#3b82f6' },
                '& .MuiSelect-select': { py: 0.75 },
              },
            }}
          >
            <InputLabel>Statut</InputLabel>
            <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} label="Statut">
              <MenuItem value="">Tous</MenuItem>
              <MenuItem value="certified">Certifié</MenuItem>
              <MenuItem value="not_certified">Non certifié</MenuItem>
            </Select>
          </FormControl>

          <FormControl
            size="small"
            sx={{
              width: 190,
              '& .MuiOutlinedInput-root': {
                borderRadius: 0.5,
                height: 36,
                bgcolor: '#ffffff',
                '& fieldset': { borderColor: '#e5e7eb' },
                '&:hover fieldset': { borderColor: '#d1d5db' },
                '&.Mui-focused fieldset': { borderColor: '#3b82f6' },
                '& .MuiSelect-select': { py: 0.75 },
              },
            }}
          >
            <InputLabel>Type de facture</InputLabel>
            <Select
              value={filterInvoiceType}
              onChange={(e) => setFilterInvoiceType(e.target.value)}
              label="Type de facture"
            >
              <MenuItem value="">Tous</MenuItem>
              {uniqueInvoiceTypes.map((type) => (
                <MenuItem key={type} value={type}>
                  {frLabel(type)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl
            size="small"
            sx={{
              width: 190,
              '& .MuiOutlinedInput-root': {
                borderRadius: 0.5,
                height: 36,
                bgcolor: '#ffffff',
                '& fieldset': { borderColor: '#e5e7eb' },
                '&:hover fieldset': { borderColor: '#d1d5db' },
                '&.Mui-focused fieldset': { borderColor: '#3b82f6' },
                '& .MuiSelect-select': { py: 0.75 },
              },
            }}
          >
            <InputLabel>Période</InputLabel>
            <Select
              value={filterPeriod}
              onChange={(e) => setFilterPeriod(e.target.value)}
              label="Période"
            >
              <MenuItem value="">Toutes</MenuItem>
              <MenuItem value="today">Aujourd'hui</MenuItem>
              <MenuItem value="last_7_days">7 derniers jours</MenuItem>
              <MenuItem value="this_month">Ce mois</MenuItem>
              <MenuItem value="last_month">Mois dernier</MenuItem>
            </Select>
          </FormControl>

          {/* <FormControl
            size="small"
            sx={{
              width: { xs: '100%', sm: 190 },
              '& .MuiOutlinedInput-root': {
                borderRadius: 999,
                bgcolor: '#ffffff',
                '& fieldset': { borderColor: '#e5e7eb' },
                '&:hover fieldset': { borderColor: '#d1d5db' },
                '&.Mui-focused fieldset': { borderColor: '#3b82f6' },
              },
            }}
          >
            <InputLabel>Mode de paiement</InputLabel>
            <Select
              value={filterPaymentMethod}
              onChange={(e) => setFilterPaymentMethod(e.target.value)}
              label="Mode de paiement"
            >
              <MenuItem value="">Tous</MenuItem>
              {uniquePaymentMethods.map((method) => (
                <MenuItem key={method} value={method}>
                  {frLabel(method)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl
            size="small"
            sx={{
              width: { xs: '100%', sm: 190 },
              '& .MuiOutlinedInput-root': {
                borderRadius: 999,
                bgcolor: '#ffffff',
                '& fieldset': { borderColor: '#e5e7eb' },
                '&:hover fieldset': { borderColor: '#d1d5db' },
                '&.Mui-focused fieldset': { borderColor: '#3b82f6' },
              },
            }}
          >
            <InputLabel>Type de facturation</InputLabel>
            <Select value={filterTemplate} onChange={(e) => setFilterTemplate(e.target.value)} label="Type de facturation">
              <MenuItem value="">Tous</MenuItem>
              {uniqueTemplates.map((template) => (
                <MenuItem key={template} value={template}>
                  {template.toUpperCase()}
                </MenuItem>
              ))}
            </Select>
          </FormControl> */}

          <Box sx={{ flexGrow: 1 }} />

          <Button
            variant="contained"
            size="small"
            onClick={() => {
              documentTableRef.current?.openBulkCertifyConfirm()
            }}
            disabled={
              selectedIds.filter((id) => {
                const doc = documents.find((d: any) => d.id === id)
                return doc && doc.certifiedState !== 'certified'
              }).length === 0
            }
            sx={{
              textTransform: 'none',
              borderRadius: 0.3,
              px: 2,
              height: 36,
              bgcolor: '#3b82f6',
              color: 'white',
              '&:hover': { bgcolor: '#2563eb' },
              '&:disabled': { bgcolor: '#e5e7eb', color: '#9ca3af' },
            }}
          >
            Certifier la sélection (
            {selectedIds.filter((id) => {
              const doc = documents.find((d: any) => d.id === id)
              return doc && doc.certifiedState !== 'certified'
            }).length}
            )
          </Button>
        </Box>
      </Box>

      {/* Table */}
      {loading ? (
        <Card sx={{ borderRadius: 1, border: 'none' }}>
          <Box sx={{ bgcolor: '#f8f9fa', px: 2, py: 2, display: 'grid', gridTemplateColumns: { xs: '40px 1.5fr 1.2fr 120px 140px 120px 100px 120px', sm: '48px 2fr 1.4fr 140px 160px 140px 120px 140px' }, columnGap: 2, alignItems: 'center' }}>
            <Skeleton variant="circular" width={18} height={18} />
            <Skeleton variant="text" />
            <Skeleton variant="text" />
            <Skeleton variant="text" />
            <Skeleton variant="text" />
            <Skeleton variant="text" />
            <Skeleton variant="text" />
            <Skeleton variant="text" />
          </Box>
          <Divider />
          <Box sx={{ py: 0.5 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Box
                key={i}
                sx={{
                  gridTemplateColumns: '48px 2fr 1.4fr 140px 160px 140px 120px 140px',
                  alignItems: 'center',
                  display: 'grid',
                  columnGap: 2,
                  px: 2,
                  py: 2,
                }}
              >
                <Skeleton variant="circular" width={18} height={18} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
                <Skeleton variant="rounded" height={24} sx={{ borderRadius: '10px' }} />
              </Box>
            ))}
          </Box>
        </Card>
      ) : (
        <DocumentTable
          ref={documentTableRef}
          documents={filteredDocuments}
          loading={loading}
          onCertify={handleCertify}
          onDelete={handleDelete}
          onCertifyMany={handleCertifyMany}
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
        />
      )}

      {/* Error Modal */}
      <Dialog
        open={errorOpen}
        onClose={() => setErrorOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 1,
            boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
          },
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 1,
                bgcolor: '#fee2e2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ErrorIcon sx={{ fontSize: 24, color: '#dc2626' }} />
            </Box>
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333' }}>
              Échec de connexion ERP
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 1, border: '1px solid #e5e7eb' }}>
            <Typography variant="body2" sx={{ color: '#374151' }}>
              {errorMessage}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: '#6b7280' }}>
            Vérifiez vos paramètres de connexion ERP puis réessayez.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="outlined"
            onClick={handleGoToConfig}
            sx={{
              textTransform: 'none',
              borderRadius: 1,
              borderColor: '#3b82f6',
              color: '#3b82f6',
              '&:hover': {
                borderColor: '#2563eb',
                bgcolor: '#eff6ff',
              },
            }}
          >
            Aller à la configuration
          </Button>
          <Button
            variant="contained"
            onClick={handleRetry}
            sx={{
              textTransform: 'none',
              borderRadius: 1,
              bgcolor: '#3b82f6',
              color: '#ffffff',
              '&:hover': {
                bgcolor: '#2563eb',
              },
            }}
          >
            Réessayer
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
