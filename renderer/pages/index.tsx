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
  Card,
  CardHeader,
  CardContent,
  Divider,
  Skeleton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Popover,
  IconButton,
  LinearProgress,
  Tooltip,
} from '@mui/material'
import {
  Error as ErrorIcon,
  CalendarMonth as CalendarIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  Refresh as RefreshIcon,
  ReceiptLong as ReceiptIcon,
  Business as BusinessIcon,
  Inventory as InventoryIcon,
  Verified as VerifiedIcon,
  ErrorOutline as ErrorCircleIcon,
  Close as CloseIcon,
} from '@mui/icons-material'
import { InvoiceItem, User } from '../lib/types'
import { useToast } from '../components/ToastContext'
import { getToken, sendForCertification, getUser } from '../lib/api'
import { useAuth } from '../components/AuthContext'
import DocumentTable, { DocumentTableRef } from '../components/DocumentTable'
import { checkERPConfigCompleteness, formatOdooDatetime } from '../lib/utils'
import { fetchInvoices, updateInvoiceRecord, syncInvoices } from '../lib/erpXmlRpc'
import CompanyIdentity from '../components/CompanyIdentity'
import PageHeader from '../components/PageHeader'


export default function Template3Page() {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterInvoiceType, setFilterInvoiceType] = useState('')
  // const [filterPeriod, setFilterPeriod] = useState('') // Replaced by custom date filter
  const [dateAnchorEl, setDateAnchorEl] = useState<HTMLButtonElement | null>(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [calYear, setCalYear] = useState<number>(new Date().getFullYear())
  const [calMonth, setCalMonth] = useState<number>(new Date().getMonth())
  const [tempStart, setTempStart] = useState<Date | null>(null)
  const [tempEnd, setTempEnd] = useState<Date | null>(null)

  const [filterPaymentMethod, setFilterPaymentMethod] = useState('')
  const [filterTemplate, setFilterTemplate] = useState('')
  const [documents, setDocuments] = useState<InvoiceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [errorOpen, setErrorOpen] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const documentTableRef = useRef<DocumentTableRef>(null)
  const showToast = useToast()
  const { user: contextUser } = useAuth()
  const [mounted, setMounted] = useState(false)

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

  useEffect(() => {
    setMounted(true)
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

      // Check if already certified in DB (concurrency check)
      const statusRes = await (window as any).ipc.invoke('get-record-status', id)
      if (statusRes && statusRes.ok && statusRes.etat_certif) {
        showToast('Cette facture a déjà été certifiée par un autre poste.', 'warning')
        loadDocuments()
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
      let alreadyCertifiedCount = 0

      for (const doc of toCertify as any) {
        try {
          // Double check status before certification
          const statusRes = await (window as any).ipc.invoke('get-record-status', doc.id)
          if (statusRes && statusRes.ok && statusRes.etat_certif) {
            alreadyCertifiedCount++
            continue
          }

          const res = await sendForCertification(doc)
          if (res && res.ok) {
            const user = getUser<any>()
            await updateInvoiceRecord(doc.id, {
              etat_certif: true,
              date_certif: formatOdooDatetime(new Date()),
              token: res.data?.token,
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

      if (alreadyCertifiedCount > 0) {
        showToast(`${alreadyCertifiedCount} factures ont été ignorées car déjà certifiées par un autre poste.`, 'warning')
      }

      if (failed === 0) {
        showToast(`Certification terminée: ${success}/${toCertify.length - alreadyCertifiedCount} réussies`, 'success')
      } else {
        showToast(`Certification groupée: ${success} réussies, ${failed} échecs`, 'warning')
      }
    } catch (e) {
      console.error(e)
      const msg = (e as Error)?.message || 'Erreur lors de la certification groupée'
      showToast(msg, 'error')
    }
  }

  // Date filter handlers
  const handleDateClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setDateAnchorEl(event.currentTarget)
    const base = startDate ? new Date(startDate) : new Date()
    setCalYear(base.getFullYear())
    setCalMonth(base.getMonth())
    setTempStart(startDate ? new Date(startDate) : null)
    setTempEnd(endDate ? new Date(endDate) : null)
  }

  const handleDateClose = () => {
    setDateAnchorEl(null)
  }

  const resetToAll = () => {
    setStartDate('')
    setEndDate('')
  }

  function getMonthMatrix(year: number, month: number): Array<Date | null> {
    const first = new Date(year, month, 1)
    const firstWeekday = (first.getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: Array<Date | null> = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
    while (cells.length % 7 !== 0) cells.push(null)
    while (cells.length < 42) cells.push(null)
    return cells
  }

  function withinRange(d: Date, s: Date | null, e: Date | null) {
    if (!s || !e) return false
    const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const ss = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime()
    const ee = new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime()
    return dd >= ss && dd <= ee
  }

  function isSameDay(a: Date | null, b: Date | null) {
    if (!a || !b) return false
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  }

  const handlePrevMonth = () => {
    const m = calMonth - 1
    if (m < 0) {
      setCalMonth(11)
      setCalYear(calYear - 1)
    } else {
      setCalMonth(m)
    }
  }
  const handleNextMonth = () => {
    const m = calMonth + 1
    if (m > 11) {
      setCalMonth(0)
      setCalYear(calYear + 1)
    } else {
      setCalMonth(m)
    }
  }
  const handleDayClick = (d: Date) => {
    if (!tempStart || (tempStart && tempEnd)) {
      setTempStart(d)
      setTempEnd(null)
    } else {
      const s = new Date(tempStart.getFullYear(), tempStart.getMonth(), tempStart.getDate())
      const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate())
      if (dd.getTime() < s.getTime()) {
        setTempStart(d)
      } else {
        setTempEnd(d)
      }
    }
  }
  const applyRange = () => {
    if (!tempStart || !tempEnd) return
    const toYMD = (dt: Date) => {
      const y = dt.getFullYear()
      const m = String(dt.getMonth() + 1).padStart(2, '0')
      const d = String(dt.getDate()).padStart(2, '0')
      return `${y}-${m}-${d}`
    }
    setStartDate(toYMD(tempStart))
    setEndDate(toYMD(tempEnd))
    handleDateClose()
  }

  // Get unique values for filter options
  const uniqueInvoiceTypes = Array.from(new Set(documents.map((d) => d.invoiceType).filter(Boolean)))
  const uniquePaymentMethods = Array.from(new Set(documents.map((d) => d.paymentMethod).filter(Boolean)))
  const uniqueTemplates = Array.from(new Set(documents.map((d) => d.template).filter(Boolean)))

  // Filter documents based on search and filters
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

    // Date filter (replaces period filter)
    const getDocDate = (d: any) => {
      // Prioritize date added to local DB (e-fanel BD) as requested
      const raw = d.addedToDbDate || d.date || d.invoice_date || d.date_invoice || d.create_date || d.created_at || d.transfer_date
      if (!raw) return null
      const date = new Date(raw)
      return isNaN(date.getTime()) ? null : date
    }

    const docDate = getDocDate(doc)
    const matchesDate = (() => {
      if (!startDate && !endDate) return true
      if (!docDate) return false

      const start = startDate ? new Date(startDate) : null
      const end = endDate ? new Date(endDate) : null

      if (start) start.setHours(0, 0, 0, 0)
      if (end) end.setHours(23, 59, 59, 999)

      if (start && docDate < start) return false
      if (end && docDate > end) return false

      return true
    })()

    return matchesSearch && matchesStatus && matchesInvoiceType && matchesPaymentMethod && matchesTemplate && matchesDate
  }).sort((a, b) => {
    const aCertified = a.certifiedState === 'certified'
    const bCertified = b.certifiedState === 'certified'
    if (aCertified === bCertified) return 0
    return aCertified ? 1 : -1
  })

  // Calculate stats
  const totalTransferees = documents.length
  const certifiees = documents.filter((d: any) => d.certifiedState === 'certified').length
  const nonCertifiees = totalTransferees - certifiees

  const calculateTotal = (doc: any) => {
    let totalHT = 0
    if (!doc) return 0
    if (doc.items && Array.isArray(doc.items)) {
      doc.items.forEach((item: any) => {
        const qty = item.quantity || 0
        const amount = item.amount || 0
        totalHT += qty * amount
      })
    }
    return totalHT
  }

  const certDocs = documents.filter((d: any) => d.certifiedState === 'certified')
  const amountVente = certDocs.filter((d: any) => String(d.invoiceType).toLowerCase() === 'sale').reduce((sum, d) => sum + (calculateTotal(d) * 1.18), 0)
  const amountAchat = certDocs.filter((d: any) => String(d.invoiceType).toLowerCase() === 'purchase').reduce((sum, d) => sum + (calculateTotal(d) * 1.18), 0)
  const amountTotal = amountVente + amountAchat

  const countVente = documents.filter((d: any) => String(d.invoiceType).toLowerCase() === 'sale').length
  const countAchat = documents.filter((d: any) => String(d.invoiceType).toLowerCase() === 'purchase').length
  const countB2B = documents.filter((d: any) => String(d.template).toUpperCase() === 'B2B').length
  const countB2C = documents.filter((d: any) => String(d.template).toUpperCase() === 'B2C').length

  const user = contextUser || (mounted ? getUser<User>() : null)

  return (
    <Box sx={{ p: 0 }}>
      <Head>
        <title>Tableau de bord - e-FANEL</title>
      </Head>

      {/* Header Section: Title | Bar | Company */}
      <Card
        elevation={0}
        sx={{
          border: 'none',
          borderRadius: 0,
          mb: 3,
          bgcolor: '#f3f6f9',
          px: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, py: 2.5, px: 0 }}>
          {/* Title & Subtitle - Left */}
          <PageHeader title="Vos factures" subtitle="Trouvez et gérez vos factures" />

          {/* Single Progress Bar - Center */}
          <Box sx={{ flex: '0 0 auto', minWidth: 400 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5, alignItems: 'center' }}>
              <Typography sx={{ color: '#1e293b', fontSize: '0.75rem', fontWeight: 700 }}>
                Ventes ({countVente})
              </Typography>
              <Typography sx={{ color: '#1e293b', fontSize: '0.75rem', fontWeight: 700 }}>
                Avoirs ({countAchat})
              </Typography>
            </Box>
            <Box 
              sx={{ 
                height: 10, 
                width: '100%', 
                bgcolor: '#f1f5f9',
                borderRadius: 5, 
                overflow: 'hidden', 
                display: 'flex', 
                alignItems: 'stretch',
                border: '1px solid #e2e8f0',
              }}
            >
              <Tooltip title={`Ventes: ${countVente} factures`} arrow>
                <Box 
                  sx={{ 
                    width: `${totalTransferees > 0 ? (countVente / totalTransferees) * 100 : 0}%`, 
                    bgcolor: '#cbd5e1', // Gris clair pour les ventes
                    height: '100%',
                    backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 2px, rgba(255,255,255,0.3) 2px, rgba(255,255,255,0.3) 4px)',
                  }}
                />
              </Tooltip>
              <Tooltip title={`Avoirs: ${countAchat} factures`} arrow>
                <Box 
                  sx={{ 
                    width: `${totalTransferees > 0 ? (countAchat / totalTransferees) * 100 : 0}%`, 
                    bgcolor: '#1e293b', // Gris foncé pour les avoirs
                    height: '100%',
                    backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 2px, rgba(255,255,255,0.3) 2px, rgba(255,255,255,0.3) 4px)',
                  }}
                />
              </Tooltip>
            </Box>
          </Box>

          {/* Company Identity - Right */}
          <Box sx={{ flex: 1, display: 'flex', justifyContent: 'flex-end' }}>
            <CompanyIdentity />
          </Box>
        </Box>
      </Card>

      {/* Stats Cards Section */}
      <Box sx={{ mb: 4, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 2 }}>
        {/* Card Total */}
        <Card sx={{ borderRadius: 0.5, border: 'none', p: 2, bgcolor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Typography sx={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 700, mb: 1, textTransform: 'uppercase' }}>Total Factures</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e293b' }}>
              {loading ? <Skeleton width={40} /> : totalTransferees}
            </Typography>
            <InventoryIcon sx={{ color: '#94a3b8', fontSize: '1.5rem', opacity: 0.5 }} />
          </Box>
        </Card>

        {/* Card Certifiées */}
        <Card sx={{ borderRadius: 0.5, border: 'none', p: 2, bgcolor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Typography sx={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 700, mb: 1, textTransform: 'uppercase' }}>Certifiées</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e293b' }}>
              {loading ? <Skeleton width={40} /> : certifiees}
            </Typography>
            <VerifiedIcon sx={{ color: '#10b981', fontSize: '1.5rem', opacity: 0.6 }} />
          </Box>
        </Card>

        {/* Card Non Certifiées */}
        <Card sx={{ borderRadius: 0.5, border: 'none', p: 2, bgcolor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Typography sx={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 700, mb: 1, textTransform: 'uppercase' }}>Non Certifiées</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e293b' }}>
              {loading ? <Skeleton width={40} /> : nonCertifiees}
            </Typography>
            <ErrorCircleIcon sx={{ color: '#ef4444', fontSize: '1.5rem', opacity: 0.6 }} />
          </Box>
        </Card>

        {/* Card Cumul Ventes Certifiées */}
        <Card sx={{ borderRadius: 0.5, border: 'none', p: 2, bgcolor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Typography sx={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 700, mb: 1, textTransform: 'uppercase' }}>Cumul Ventes Certifiées</Typography>
          <Typography sx={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e293b' }}>
            {loading ? <Skeleton width={100} /> : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amountVente)} F CFA`}
          </Typography>
        </Card>

        {/* Card Cumul Avoirs Certifiés */}
        <Card sx={{ borderRadius: 0.5, border: 'none', p: 2, bgcolor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Typography sx={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 700, mb: 1, textTransform: 'uppercase' }}>Cumul Avoirs Certifiés</Typography>
          <Typography sx={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e293b' }}>
            {loading ? <Skeleton width={100} /> : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amountAchat)} F CFA`}
          </Typography>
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

          <Button
            variant="outlined"
            onClick={handleDateClick}
            startIcon={<CalendarIcon />}
            sx={{
              height: 36,
              textTransform: 'none',
              borderColor: '#e5e7eb',
              color: '#333',
              bgcolor: '#fff',
              '&:hover': {
                bgcolor: '#f9fafb',
                borderColor: '#d1d5db',
              },
            }}
          >
            {startDate || endDate ? (
              startDate === endDate ? startDate : `${startDate} - ${endDate}`
            ) : 'Période'}
          </Button>
          {(startDate || endDate) ? (
            <IconButton
              onClick={resetToAll}
              size="small"
              sx={{ color: '#ef4444' }}
              aria-label="Réinitialiser"
            >
              <CloseIcon />
            </IconButton>
          ) : null}

          <IconButton
            onClick={loadDocuments}
            disabled={loading}
            size="small"
            sx={{ 
              color: '#3b82f6',
              ml: 1,
              '&:hover': { bgcolor: 'rgba(59, 130, 246, 0.08)' }
            }}
            aria-label="Rafraîchir"
          >
            <RefreshIcon sx={{ 
              animation: loading ? 'spin 2s linear infinite' : 'none',
              '@keyframes spin': {
                '0%': { transform: 'rotate(0deg)' },
                '100%': { transform: 'rotate(360deg)' },
              }
            }} />
          </IconButton>

          <Popover
            open={Boolean(dateAnchorEl)}
            anchorEl={dateAnchorEl}
            onClose={handleDateClose}
            anchorOrigin={{
              vertical: 'bottom',
              horizontal: 'left',
            }}
            transformOrigin={{
              vertical: 'top',
              horizontal: 'left',
            }}
            PaperProps={{
              sx: { 
                width: 460, 
                p: 0, 
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
                mt: 1
              }
            }}
          >
            <Box sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <IconButton size="small" onClick={handlePrevMonth} sx={{ color: '#666' }}>
                  <ChevronLeftIcon />
                </IconButton>
                <Typography sx={{ fontWeight: 600, color: '#333', fontSize: '0.9rem' }}>
                  {new Date(calYear, calMonth, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
                </Typography>
                <IconButton size="small" onClick={handleNextMonth} sx={{ color: '#666' }}>
                  <ChevronRightIcon />
                </IconButton>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5, mb: 1 }}>
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((w, i) => (
                  <Box key={i} sx={{ textAlign: 'center', fontSize: '0.75rem', color: '#6b7280' }}>{w}</Box>
                ))}
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5 }}>
                {getMonthMatrix(calYear, calMonth).map((cell, idx) => {
                  if (!cell) return <Box key={idx} sx={{ height: 32 }} />
                  const selectedStart = isSameDay(cell, tempStart)
                  const selectedEnd = isSameDay(cell, tempEnd)
                  const inRange = withinRange(cell, tempStart, tempEnd)
                  return (
                    <Button
                      key={idx}
                      onClick={() => handleDayClick(cell)}
                      sx={{
                        minWidth: 0,
                        height: 32,
                        borderRadius: selectedStart || selectedEnd ? 1 : 0.5,
                        bgcolor: selectedStart || selectedEnd ? '#3b82f6' : inRange ? '#dbeafe' : '#fff',
                        color: selectedStart || selectedEnd ? '#fff' : '#374151',
                        border: '1px solid',
                        borderColor: selectedStart || selectedEnd ? '#3b82f6' : '#e5e7eb',
                        '&:hover': {
                          bgcolor: selectedStart || selectedEnd ? '#2563eb' : '#f3f4f6',
                          borderColor: '#d1d5db',
                        },
                      }}
                    >
                      {cell.getDate()}
                    </Button>
                  )
                })}
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                <Button
                  onClick={applyRange}
                  variant="contained"
                  disabled={!tempStart || !tempEnd}
                  sx={{ textTransform: 'none', borderRadius: 0.5 }}
                >
                  Appliquer
                </Button>
              </Box>
            </Box>
          </Popover>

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
      ) : filteredDocuments.length === 0 ? (
        <Card sx={{ borderRadius: 1, border: 'none' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', py: 8, gap: 2 }}>
            <Box
              sx={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                bgcolor: '#eff6ff',
                color: '#3b82f6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 6px -1px rgba(0,0,0,0.08)',
              }}
            >
              <ReceiptIcon sx={{ fontSize: 36 }} />
            </Box>
            <Typography sx={{ fontWeight: 700, color: '#111827', fontSize: '1rem' }}>
              Aucune facture trouvée
            </Typography>
            <Typography sx={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 420 }}>
              Ajustez la période ou les filtres pour afficher les factures correspondantes.
            </Typography>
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
          onRefresh={loadDocuments}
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
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle
          sx={{
            borderBottom: '1px solid #fee2e2',
            bgcolor: '#fef2f2',
            py: 2
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <ErrorIcon sx={{ color: '#ef4444', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#b91c1c' }}>
              Échec de connexion ERP
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <Box sx={{ mb: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 1.5, border: '1px solid #e2e8f0' }}>
            <Typography variant="body2" sx={{ color: '#374151' }}>
              {errorMessage}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: '#64748b' }}>
            Vérifiez vos paramètres de connexion ERP puis réessayez.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button
            variant="outlined"
            onClick={handleGoToConfig}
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
            Aller à la configuration
          </Button>
          <Button
            variant="contained"
            onClick={handleRetry}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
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
