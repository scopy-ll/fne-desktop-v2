import React, { useEffect, useState } from 'react'
import Router from 'next/router'
import Head from 'next/head'
import {
  Box,
  Typography,
  Card,
  CardHeader,
  CardContent,
  Drawer,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Popover,
} from '@mui/material'
import {
  Security as SecurityIcon,
  Add as AddIcon,
  Close as CloseIcon,
  Settings as SettingsIcon,
  BarChart as BarChartIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Key as KeyIcon,
  Info as InfoIcon,
  Warning as WarningIcon,
  Construction as ConstructionIcon,
} from '@mui/icons-material'
import {
  ContentCopy as ContentCopyIcon,
  Refresh as RefreshIcon,
  CalendarMonth as CalendarIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
} from '@mui/icons-material'
import { getToken, fetchWorkstations, addWorkstation, updateWorkstation, deleteWorkstation, updateWorkstationPassword } from '../lib/api'
import { fetchInvoices } from '../lib/erpXmlRpc'
import { Workstation } from '../lib/types'
import { useToast } from '../components/ToastContext'
import CompanyIdentity from '../components/CompanyIdentity'
import PageHeader from '../components/PageHeader'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { Tooltip as MuiTooltip } from '@mui/material'

export default function WorkstationsPage() {
  const [mainWorkstation, setMainWorkstation] = useState<Workstation | null>(null)
  const [workstations, setWorkstations] = useState<Workstation[]>([])
  const [currentUid, setCurrentUid] = useState<string | null>(null)
  const [remaining, setRemaining] = useState<number>(1)
  const [addOpen, setAddOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [selectedWs, setSelectedWs] = useState<Workstation | null>(null)
  const [activityOpen, setActivityOpen] = useState(false)
  const [activityWs, setActivityWs] = useState<Workstation | null>(null)
  const [activityLoading, setActivityLoading] = useState(false)
  const [activityBuckets, setActivityBuckets] = useState<number[]>([])
  const [activityLabels, setActivityLabels] = useState<string[]>([])
  const [activityList, setActivityList] = useState<Array<{ reference: string; token: string; date: string }>>([])
  const [activityInvoices, setActivityInvoices] = useState<any[]>([])
  const [activityStartDate, setActivityStartDate] = useState<string>('')
  const [activityEndDate, setActivityEndDate] = useState<string>('')
  const [activityDateAnchorEl, setActivityDateAnchorEl] = useState<HTMLElement | null>(null)
  const [calYear, setCalYear] = useState<number>(new Date().getFullYear())
  const [calMonth, setCalMonth] = useState<number>(new Date().getMonth())
  const [tempStart, setTempStart] = useState<Date | null>(null)
  const [tempEnd, setTempEnd] = useState<Date | null>(null)
  function getDefaultTwoMonthsRange() {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const toYMD = (d: Date) => {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${dd}`
    }
    return { startStr: toYMD(start), endStr: toYMD(end), start, end }
  }
  function isDefaultSelected() {
    const { startStr, endStr } = getDefaultTwoMonthsRange()
    return activityStartDate === startStr && activityEndDate === endStr
  }
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{ firstname: string; lastname: string; username: string; password: string; confirm: string }>({
    firstname: '',
    lastname: '',
    username: '',
    password: '',
    confirm: '',
  })
  const [settingsForm, setSettingsForm] = useState<{ firstname: string; lastname: string; username: string }>({
    firstname: '',
    lastname: '',
    username: '',
  })
  const [pwdForm, setPwdForm] = useState<{ newPassword: string; confirmNew: string }>({
    newPassword: '',
    confirmNew: '',
  })
  const [confirmModal, setConfirmModal] = useState<{ open: boolean; action: 'save' | 'delete' | 'reset' | null }>({
    open: false,
    action: null,
  })
  const showToast = useToast()

  function generatePassword(len = 12) {
    const lower = 'abcdefghijklmnopqrstuvwxyz'
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const digits = '0123456789'
    const specials = '!@#$%^&*()-_=+[]{}'
    const all = lower + upper + digits + specials
    let out = ''
    out += lower[Math.floor(Math.random() * lower.length)]
    out += upper[Math.floor(Math.random() * upper.length)]
    out += digits[Math.floor(Math.random() * digits.length)]
    out += specials[Math.floor(Math.random() * specials.length)]
    for (let i = out.length; i < len; i++) {
      out += all[Math.floor(Math.random() * all.length)]
    }
    return out.split('').sort(() => Math.random() - 0.5).join('')
  }

  useEffect(() => {
    const token = getToken()
    if (!token) {
      Router.push('/login')
      return
    }
    init()
  }, [])

  async function init() {
    setLoading(true)
    try {
      const uidRes = await (window as any).ipc.invoke('get-device-uid')
      const uid = uidRes?.ok ? (uidRes.uid || null) : null
      setCurrentUid(uid)
      await loadWorkstations()
    } catch (e) {
      console.error(e)
    }
    setLoading(false)
  }

  function formatFullDateFr(input?: string) {
    try {
      if (!input) return '-'
      const d = new Date(input)
      const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      return s.split(' ').map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ')
    } catch {
      return '-'
    }
  }

  async function loadWorkstations() {
    try {
      const data = await fetchWorkstations()
      // console.log('data', data);

      setWorkstations(Array.isArray(data?.list) ? data.list : [])
      setMainWorkstation(data?.mainWorkstation || null)
      setRemaining(Number(data?.remaining ?? 1))
    } catch (e) {
      console.error(e)
    }
  }

  async function handleAddWorkstation() {
    if (!form.firstname.trim() || !form.lastname.trim() || !form.username.trim() || !form.password) return
    if (form.password !== form.confirm) return
    setBusy(true)
    try {
      await addWorkstation({
        firstname: form.firstname.trim(),
        lastname: form.lastname.trim(),
        username: form.username.trim(),
        password: form.password,
      })
      await loadWorkstations()
      setAddOpen(false)
      showToast('Poste ajouté avec succès', 'success')
    } catch (e) {
      console.error(e)
      const msg = (e as any)?.message || 'Échec lors de l’ajout du poste'
      showToast(msg, 'error')
    }
    setBusy(false)
  }

  const isPrincipal = () => {
    const checkCurrent = isCurrent(mainWorkstation)
    return checkCurrent && mainWorkstation?.tag == 'principal'
    // return false
  }

  const isCurrent = (ws: Workstation) => {
    // console.log('currentUid', currentUid);
    // console.log('ws.mac_address', ws.mac_address);

    return currentUid == ws?.mac_address
  }

  function generateHourlyActivity(invoices: any[]) {
    const now = new Date()
    const buckets: number[] = new Array(24).fill(0)
    const labels: string[] = []

    // Generate labels and initialize buckets structure
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 60 * 60 * 1000)
      const label = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      labels.push(label)
    }

    // Populate buckets
    invoices.forEach((inv) => {
      const dateStr = inv.certifiedDate || inv.certified_date || inv.date_certif || inv.certifiedAt
      if (!dateStr) return

      const d = new Date(dateStr)
      const diffMs = now.getTime() - d.getTime()
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60))

      if (diffHours >= 0 && diffHours < 24) {
        // i goes from 23 down to 0. 
        // Index in array corresponds to (23 - i).
        // If diffHours is i, then index is 23 - i.
        // But wait, the loop above pushes labels for i=23 first (index 0).
        // So index 0 is for 23 hours ago.
        // Index 23 is for 0 hours ago.
        // So index = 23 - diffHours.
        const index = 23 - diffHours
        if (index >= 0 && index < 24) {
          buckets[index]++
        }
      }
    })

    return { buckets, labels }
  }

  function getCertDate(d: any): Date | null {
    const raw = d.certifiedDate || d.certified_date || d.date_certif || d.certifiedAt
    if (!raw) return null
    const dt = new Date(raw)
    return isNaN(dt.getTime()) ? null : dt
  }

  function ymdToDate(s: string, endOfDay = false): Date | null {
    if (!s) return null
    const [y, m, d] = s.split('-').map((x) => Number(x))
    if (!y || !m || !d) return null
    const dt = new Date(y, m - 1, d, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0)
    return isNaN(dt.getTime()) ? null : dt
  }

  function generateDailyActivity(invoices: any[], start: Date, end: Date) {
    const days: string[] = []
    const buckets: number[] = []
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    const last = new Date(end.getFullYear(), end.getMonth(), end.getDate())
    while (cur.getTime() <= last.getTime()) {
      days.push(cur.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }))
      buckets.push(0)
      cur.setDate(cur.getDate() + 1)
    }
    invoices.forEach((inv) => {
      const d = getCertDate(inv)
      if (!d) return
      const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate())
      if (dd.getTime() < new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) return
      if (dd.getTime() > new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()) return
      const idx = Math.round((dd.getTime() - new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) / (1000 * 60 * 60 * 24))
      if (idx >= 0 && idx < buckets.length) buckets[idx]++
    })
    return { buckets, labels: days }
  }

  function recomputeActivityData() {
    const start = ymdToDate(activityStartDate || '')
    const end = ymdToDate(activityEndDate || '', true)
    if (start && end && start.getTime() <= end.getTime()) {
      const filtered = activityInvoices.filter((d) => {
        const dt = getCertDate(d)
        return dt && dt.getTime() >= start.getTime() && dt.getTime() <= end.getTime()
      })
      const { buckets, labels } = generateDailyActivity(activityInvoices, start, end)
      setActivityBuckets(buckets)
      setActivityLabels(labels)
      const list = filtered
        .map((d: any) => ({
          reference: d.reference,
          token: d.token,
          date: d.certifiedDate || d.certified_date || d.date_certif || d.certifiedAt || new Date().toISOString(),
        }))
        .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())
      setActivityList(list)
    } else {
      const { buckets, labels } = generateHourlyActivity(activityInvoices)
      setActivityBuckets(buckets)
      setActivityLabels(labels)
      const list = activityInvoices
        .map((d: any) => ({
          reference: d.reference,
          token: d.token,
          date: d.certifiedDate || d.certified_date || d.date_certif || d.certifiedAt || new Date().toISOString(),
        }))
        .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())
      setActivityList(list)
    }
  }

  useEffect(() => {
    recomputeActivityData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityStartDate, activityEndDate, activityInvoices])

  const handleActivityDateClick = (event: React.MouseEvent<HTMLElement>) => {
    setActivityDateAnchorEl(event.currentTarget)
    const base = activityStartDate ? ymdToDate(activityStartDate) || new Date() : new Date()
    setCalYear(base.getFullYear())
    setCalMonth(base.getMonth())
    setTempStart(ymdToDate(activityStartDate || '') || null)
    setTempEnd(ymdToDate(activityEndDate || '') || null)
  }
  const handleActivityDateClose = () => setActivityDateAnchorEl(null)
  const resetToDefaultYear = () => {
    const { startStr, endStr } = getDefaultTwoMonthsRange()
    setActivityStartDate(startStr)
    setActivityEndDate(endStr)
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
    setActivityStartDate(toYMD(tempStart))
    setActivityEndDate(toYMD(tempEnd))
    handleActivityDateClose()
  }

  async function openActivity(ws: Workstation) {
    setActivityWs(ws)
    setActivityOpen(true)
    setActivityLoading(true)
    try {
      const inv = await fetchInvoices()
      const filtered = inv.filter((d: any) => d.certifiedState === 'certified' && Number(d.workstation_id) === Number(ws.id))

      setActivityInvoices(filtered)
      const { startStr, endStr, start } = getDefaultTwoMonthsRange()
      setActivityStartDate(startStr)
      setActivityEndDate(endStr)
      setCalYear(start.getFullYear())
      setCalMonth(start.getMonth())
    } catch (e) {
      console.error(e)
    }
    setActivityLoading(false)
  }

  return (
    <Box>
      <Head>
        <title>Postes de travail - e-FANEL</title>
      </Head>
      <Card elevation={0} sx={{ border: 'none', borderRadius: 0, mb: 3, bgcolor: '#f3f6f9' }}>
        <CardHeader
          title={
            <PageHeader title="Postes de travail" />
          }
          action={
            <Box sx={{ mt: 1, mr: 2 }}>
              <CompanyIdentity />
            </Box>
          }
          subheader={
            <PageHeader title="" subtitle="Gérez les postes de travail de l'entreprise" />
          }
          sx={{ bgcolor: '#f3f6f9', py: 2.5, px: 0 }}
        />
      </Card>

      <CardContent>
        {loading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
            {workstations.map((ws) => {
              return (
                <Card
                  key={ws.id}
                  elevation={0}
                  sx={{
                    border: '1px solid #e5e7eb',
                    borderRadius: '10px',
                    bgcolor: '#ffffff',
                  }}
                >
                  <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                      <Box>
                        <Typography sx={{ fontWeight: 700, color: '#111827', fontSize: '1rem' }}>
                          {ws.firstname || '-'} {ws.lastname || '-'}
                        </Typography>
                        <Typography sx={{ color: '#666666', fontSize: '0.875rem', mt: 0.5 }}>
                          {ws.created_at ? `Crée le ${formatFullDateFr(ws.created_at)}` : 'Crée le -'}
                        </Typography>
                      </Box>
                      {
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                          {isPrincipal() && (
                            <Button
                              onClick={() => {
                                setSelectedWs(ws)
                                setSettingsForm({
                                  firstname: ws.firstname || '',
                                  lastname: ws.lastname || '',
                                  username: (ws as any)?.username || '',
                                })
                                setPwdForm({ newPassword: '', confirmNew: '' })
                                setSettingsOpen(true)
                              }}
                              size="small"
                              sx={{ minWidth: 0, p: 0.5 }}
                            >
                              <SettingsIcon sx={{ color: '#9ca3af' }} />
                            </Button>
                          )}
                          {(isCurrent(ws) || isPrincipal()) && (
                            <Button
                              onClick={() => openActivity(ws)}
                              size="small"
                              sx={{ minWidth: 0, p: 0.5 }}
                            >
                              <BarChartIcon sx={{ color: '#9ca3af' }} />
                            </Button>
                          )}
                        </Box>
                      }
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                        {ws.tag === 'principal' ? (
                          <Chip sx={{ borderRadius: 0.3 }} icon={<SecurityIcon />} label="Principal" color="primary" size="small" />
                        ) : <Chip sx={{ borderRadius: 0.3 }} label="Secondaire" color="warning" size="small" />}
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                        {isCurrent(ws) ? (
                          <Chip sx={{ borderRadius: 0.3 }} label="Mon poste" size="small" />
                        ) : null}
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              )
            })}
            {remaining > 0 && isPrincipal() ? (
              <Card
                key="create-card"
                elevation={0}
                sx={{
                  border: '1px solid #e5e7eb',
                  borderRadius: '10px',
                  bgcolor: '#f9fafb',
                  '&:hover': {
                    borderColor: '#3b82f6',
                    cursor: 'pointer',
                    bgcolor: '#ffffff',
                  },
                  '&:hover .create-icon': {
                    bgcolor: '#3b82f6',
                    color: '#ffffff',
                  },
                  '&:hover .create-text': {
                    color: '#1e3a5f',
                  },
                }}
                onClick={() => {
                  setForm({ firstname: '', lastname: '', username: '', password: '', confirm: '' })
                  setAddOpen(true)
                }}
              >
                <CardContent sx={{ minHeight: 140, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 1 }}>
                    <Box
                      className="create-icon"
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        bgcolor: '#9ca3af',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AddIcon />
                    </Box>
                    <Typography className="create-text" sx={{ fontWeight: 600, color: '#666666', fontSize: '0.95rem' }}>
                      Ajouter un poste de travail
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            ) : null}
          </Box>
        )}
      </CardContent>

      <Drawer
        anchor="right"
        open={addOpen}
        onClose={() => setAddOpen(false)}
        slotProps={{ paper: { sx: { width: { xs: '100%', sm: 420 }, borderRadius: 0 } } }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, borderBottom: '1px solid #e5e7eb', bgcolor: '#f8f9fa' }}>
            <Typography sx={{ fontWeight: 700, color: '#333333' }}>Nouveau poste de travail</Typography>
            <Button onClick={() => setAddOpen(false)} size="small" sx={{ minWidth: 0, p: 0.75 }}>
              <CloseIcon sx={{ color: '#666666' }} />
            </Button>
          </Box>
          <Box sx={{ px: 2, py: 2, display: 'flex', flexDirection: 'column', gap: 2, flex: 1, overflow: 'auto' }}>
            <Typography sx={{ fontWeight: 600, color: '#333333', fontSize: '0.9rem' }}>Utilisateur du poste</Typography>
            <TextField
              label="Nom"
              size="small"
              value={form.lastname}
              onChange={(e) => setForm({ ...form, lastname: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <TextField
              label="Prénoms"
              size="small"
              value={form.firstname}
              onChange={(e) => setForm({ ...form, firstname: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <Typography sx={{ fontWeight: 600, color: '#333333', fontSize: '0.9rem', mt: 1 }}>Paramètres de connexion</Typography>
            <TextField
              label="Nom d’utilisateur"
              size="small"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <TextField
              label="Mot de passe"
              type="password"
              size="small"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <TextField
              label="Confirmation du mot de passe"
              type="password"
              size="small"
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              error={form.confirm.length > 0 && form.confirm !== form.password}
              helperText={form.confirm.length > 0 && form.confirm !== form.password ? 'Les mots de passe ne correspondent pas' : ''}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
          </Box>
          <Box sx={{ px: 2, py: 2, borderTop: '1px solid #e5e7eb' }}>
            <Button
              onClick={handleAddWorkstation}
              disabled={busy || !form.firstname.trim() || !form.lastname.trim() || !form.username.trim() || !form.password || form.password !== form.confirm}
              variant="contained"
              fullWidth
              sx={{ textTransform: 'none', borderRadius: 0.2, bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' } }}
            >
              Ajouter le poste
            </Button>
          </Box>
        </Box>
      </Drawer>

      <Drawer
        anchor="right"
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        slotProps={{ paper: { sx: { width: { xs: '100%', sm: 480 }, borderRadius: 0 } } }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, borderBottom: '1px solid #e5e7eb', bgcolor: '#f8f9fa' }}>
            <Typography sx={{ fontWeight: 700, color: '#333333' }}>Activités sur le poste</Typography>
            <Button onClick={() => setActivityOpen(false)} size="small" sx={{ minWidth: 0, p: 0.75 }}>
              <CloseIcon sx={{ color: '#666666' }} />
            </Button>
          </Box>
          <Box sx={{ py: 2, display: 'flex', flexDirection: 'column', gap: 2, flex: 1, overflow: 'auto' }}>
            <Box sx={{ px: 2, py: 2, bgcolor: '#ffffff' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography sx={{ fontWeight: 600, color: '#333333', fontSize: '0.9rem' }}>
                  Activité sur la période
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Button
                    variant="outlined"
                    onClick={handleActivityDateClick}
                    startIcon={<CalendarIcon />}
                    sx={{
                      height: 28,
                      textTransform: 'none',
                      borderColor: '#e5e7eb',
                      color: '#333',
                      bgcolor: '#fff',
                      fontSize: '0.75rem',
                      '&:hover': { bgcolor: '#f9fafb', borderColor: '#d1d5db' },
                    }}
                  >
                    {activityStartDate || activityEndDate
                      ? activityStartDate === activityEndDate
                        ? activityStartDate
                        : `${activityStartDate} - ${activityEndDate}`
                      : 'Période'}
                  </Button>
                {!isDefaultSelected() && activityStartDate && activityEndDate ? (
                  <MuiTooltip title="Réinitialiser à 2 derniers mois">
                    <IconButton
                      onClick={resetToDefaultYear}
                      size="small"
                      sx={{ color: '#3b82f6' }}
                      aria-label="Réinitialiser"
                    >
                      <RefreshIcon />
                    </IconButton>
                  </MuiTooltip>
                ) : null}
                </Box>

                <Popover
                  open={Boolean(activityDateAnchorEl)}
                  anchorEl={activityDateAnchorEl}
                  onClose={handleActivityDateClose}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                  PaperProps={{ sx: { width: 460, p: 0, border: '0.5px solid #e5e7eb' } }}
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
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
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
              </Box>
              <Box sx={{ width: '100%', height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityLabels.map((l, i) => ({ label: l, count: activityBuckets[i] }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="label" hide />
                    <YAxis hide />
                    <Tooltip
                      contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                      labelStyle={{ color: '#6b7280', fontSize: 12 }}
                    />
                    <Bar dataKey="count" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography sx={{ px: 2, fontWeight: 600, color: '#333333', fontSize: '0.9rem' }}>
                Historique des certifications ({activityList.length})
              </Typography>
              {activityLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                  <CircularProgress size={24} />
                </Box>
              ) : activityList.length === 0 ? (
                <Box sx={{ px: 2, py: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                  <Typography sx={{ color: '#9ca3af', fontSize: '0.875rem' }}>Aucune certification trouvée</Typography>
                </Box>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                  {activityList.map((item, i) => (
                    <Box
                      key={i}
                      sx={{
                        px: 2,
                        py: 1.5,
                        borderBottom: '1px solid #f3f4f6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        '&:hover': { bgcolor: '#f9fafb' }
                      }}
                    >
                      <Box>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
                          {item.reference}
                        </Typography>
                        <Typography sx={{ fontSize: '0.75rem', color: '#6b7280' }}>
                          {new Date(item.date).toLocaleString('fr-FR')}
                        </Typography>
                      </Box>
                      <Chip
                        label="Certifié"
                        size="small"
                        sx={{ height: 20, fontSize: '0.7rem', bgcolor: '#dcfce7', color: '#166534' }}
                      />
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      </Drawer>

      <Drawer
        anchor="right"
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        slotProps={{ paper: { sx: { width: { xs: '100%', sm: 420 }, borderRadius: 0 } } }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, borderBottom: '1px solid #e5e7eb', bgcolor: '#f8f9fa' }}>
            <Typography sx={{ fontWeight: 700, color: '#333333' }}>Paramètres du poste</Typography>
            <Button onClick={() => setSettingsOpen(false)} size="small" sx={{ minWidth: 0, p: 0.75 }}>
              <CloseIcon sx={{ color: '#666666' }} />
            </Button>
          </Box>
          <Box sx={{ px: 2, py: 2, display: 'flex', flexDirection: 'column', gap: 2, flex: 1, overflow: 'auto' }}>
            <Typography sx={{ fontWeight: 600, color: '#333333', fontSize: '0.9rem' }}>Utilisateur du poste</Typography>
            <TextField
              label="Nom"
              size="small"
              value={settingsForm.lastname}
              onChange={(e) => setSettingsForm({ ...settingsForm, lastname: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <TextField
              label="Prénoms"
              size="small"
              value={settingsForm.firstname}
              onChange={(e) => setSettingsForm({ ...settingsForm, firstname: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <Typography sx={{ fontWeight: 600, color: '#333333', fontSize: '0.9rem', mt: 1 }}>Paramètres de connexion</Typography>
            <TextField
              label="Nom d'utilisateur"
              size="small"
              value={settingsForm.username}
              onChange={(e) => setSettingsForm({ ...settingsForm, username: e.target.value })}
              slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
            />
            <Typography sx={{ fontWeight: 600, color: '#333333', fontSize: '0.9rem', mt: 1 }}>Paramètres du mot de passe</Typography>
            {pwdForm.newPassword ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid #e7ebe5ff', borderRadius: 1, px: 1.5, py: 1, bgcolor: '#f9fbf9ff' }}>
                <Typography sx={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace', color: '#1f3722ff', fontSize: '0.85rem' }}>
                  {pwdForm.newPassword}
                </Typography>
                <IconButton
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(pwdForm.newPassword || '')
                      showToast('Mot de passe copié', 'success')
                    } catch {
                      showToast('Copie échouée', 'error')
                    }
                  }}
                  size="small"
                >
                  <ContentCopyIcon />
                </IconButton>
              </Box>
            ) : null}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="Nouveau mot de passe"
                type="password"
                size="small"
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
              />
              <TextField
                label="Confirmation nouveau mot de passe"
                type="password"
                size="small"
                value={pwdForm.confirmNew}
                onChange={(e) => setPwdForm({ ...pwdForm, confirmNew: e.target.value })}
                error={pwdForm.confirmNew.length > 0 && pwdForm.confirmNew !== pwdForm.newPassword}
                helperText={pwdForm.confirmNew.length > 0 && pwdForm.confirmNew !== pwdForm.newPassword ? 'Les mots de passe ne correspondent pas' : ''}
                slotProps={{ input: { sx: { '&::placeholder': { fontSize: '0.75rem' } } } }}
              />
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  onClick={() => {
                    const gen = generatePassword(12)
                    setPwdForm({ newPassword: gen, confirmNew: gen })
                  }}
                  variant="outlined"
                  size="small"
                  sx={{ borderRadius: 0.2, flex: 1 }}
                  startIcon={<RefreshIcon />}
                >
                  Générer
                </Button>
                <Button
                  onClick={() => setConfirmModal({ open: true, action: 'reset' })}
                  disabled={busy || !pwdForm.newPassword || pwdForm.confirmNew !== pwdForm.newPassword}
                  variant="contained"
                  size="small"
                  sx={{ flex: 3, textTransform: 'none', borderRadius: 0.2, bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' } }}
                >
                  Modifier le mot de passe
                </Button>
              </Box>
            </Box>
          </Box>
          <Box sx={{ px: 2, py: 2, borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {!isCurrent(selectedWs) && (
              <IconButton
                onClick={() => setConfirmModal({ open: true, action: 'delete' })}
                sx={{ color: '#dc2626' }}
              >
                <DeleteIcon />
              </IconButton>
            )}
            <Button
              onClick={() => setConfirmModal({ open: true, action: 'save' })}
              disabled={busy || !settingsForm.firstname.trim() || !settingsForm.lastname.trim() || !settingsForm.username.trim()}
              variant="contained"
              sx={{ textTransform: 'none', borderRadius: 0.2, bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' } }}
            >
              Enregistrer
            </Button>
          </Box>
        </Box>
      </Drawer>

      <Dialog
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, action: null })}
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
            {confirmModal.action === 'save' ? <SaveIcon sx={{ color: '#0369a1', fontSize: 24 }} /> :
              confirmModal.action === 'delete' ? <WarningIcon sx={{ color: '#ef4444', fontSize: 24 }} /> :
                confirmModal.action === 'reset' ? <KeyIcon sx={{ color: '#0369a1', fontSize: 24 }} /> :
                  <InfoIcon sx={{ color: '#0369a1', fontSize: 24 }} />}
            <Typography variant="h6" sx={{ fontWeight: 600, color: confirmModal.action === 'delete' ? '#b91c1c' : '#0369a1' }}>
              {confirmModal.action === 'save' ? 'Enregistrer les paramètres' :
                confirmModal.action === 'delete' ? 'Supprimer le poste' :
                  confirmModal.action === 'reset' ? 'Réinitialiser le mot de passe' : 'Confirmer'}
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <Box sx={{ mb: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 1.5, border: '1px solid #e2e8f0' }}>
            <Typography variant="body2" sx={{ color: '#334155', fontWeight: 500 }}>
              {confirmModal.action === 'save' ? 'Enregistrer les paramètres du poste ?' :
                confirmModal.action === 'delete' ? 'Cette action est irréversible. Supprimer ce poste de travail ?' :
                  confirmModal.action === 'reset' ? 'Réinitialiser le mot de passe de ce poste ?' : ''}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: '#64748b' }}>
            Veuillez confirmer pour continuer.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button
            onClick={() => setConfirmModal({ open: false, action: null })}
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
            onClick={async () => {
              if (!selectedWs) { setConfirmModal({ open: false, action: null }); return }
              try {
                setBusy(true)
                if (confirmModal.action === 'save') {
                  const fn = settingsForm.firstname.trim()
                  const ln = settingsForm.lastname.trim()
                  const un = settingsForm.username.trim()
                  if (!fn || !ln || !un) { setBusy(false); setConfirmModal({ open: false, action: null }); return }
                  await updateWorkstation({
                    workstation_id: selectedWs.id,
                    firstname: fn,
                    lastname: ln,
                    username: un,
                  })
                  await loadWorkstations()
                  setSettingsOpen(false)
                  setSelectedWs(null)
                  showToast('Paramètres enregistrés', 'success')
                } else if (confirmModal.action === 'delete') {
                  await deleteWorkstation({ workstation_id: selectedWs.id })
                  await loadWorkstations()
                  setSettingsOpen(false)
                  setSelectedWs(null)
                  showToast('Poste supprimé', 'success')
                } else if (confirmModal.action === 'reset') {
                  if (!pwdForm.newPassword || pwdForm.confirmNew !== pwdForm.newPassword) { setBusy(false); setConfirmModal({ open: false, action: null }); return }
                  await updateWorkstationPassword({
                    workstation_id: selectedWs.id,
                    mot_de_passe: pwdForm.newPassword,
                  })
                  await loadWorkstations()
                  setSettingsOpen(false)
                  setSelectedWs(null)
                  showToast('Mot de passe réinitialisé', 'success')
                }
              } catch (e) {
                const msg = (e as any)?.message || 'Action échouée'
                showToast(msg, 'error')
              }
              setBusy(false)
              setConfirmModal({ open: false, action: null })
            }}
            variant="contained"
            disabled={busy}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              bgcolor: confirmModal.action === 'delete' ? '#ef4444' : '#3b82f6',
              '&:hover': {
                bgcolor: confirmModal.action === 'delete' ? '#dc2626' : '#2563eb'
              }
            }}
          >
            Confirmer
          </Button>
        </DialogActions>
      </Dialog>

    </Box>
  )
}

// #f3f6f9
