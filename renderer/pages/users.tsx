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
} from '@mui/icons-material'
import { getToken, fetchWorkstations, addWorkstation, updateWorkstation, deleteWorkstation, updateWorkstationPassword } from '../lib/api'
import { fetchInvoices } from '../lib/erpXmlRpc'
import { Workstation } from '../lib/types'
import { useToast } from '../components/ToastContext'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'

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

  async function openActivity(ws: Workstation) {
    setActivityWs(ws)
    setActivityOpen(true)
    setActivityLoading(true)
    try {
      const inv = await fetchInvoices()
      const filtered = inv.filter((d: any) => d.certifiedState === 'certified' && Number(d.workstation_id) === Number(ws.id))

      const { buckets, labels } = generateHourlyActivity(filtered)
      setActivityBuckets(buckets)
      setActivityLabels(labels)

      const list = filtered.map((d: any) => ({
        reference: d.reference,
        token: d.token,
        date: d.certifiedDate || d.certified_date || d.date_certif || d.certifiedAt || new Date().toISOString()
      })).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())

      setActivityList(list)
    } catch (e) {
      console.error(e)
    }
    setActivityLoading(false)
  }

  return (
    <Box>
      <Head>
        <title>Postes de travail - FNE CONNECT</title>
      </Head>
      <Card elevation={0} sx={{ border: 'none', borderRadius: 0, mb: 3, bgcolor: '#f3f6f9' }}>
        <CardHeader
          title={
            <Typography variant="h4" sx={{ fontWeight: 700, color: '#333333', fontSize: { xs: '1.25rem', sm: '1.75rem' } }}>
              Postes de travail
            </Typography>
          }
          subheader={
            <Typography variant="body1" sx={{ color: '#666666', fontSize: { xs: '0.75rem', sm: '0.875rem' }, mt: 1 }}>
              Gérez les postes de travail de l'entreprise
            </Typography>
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
                          {isPrincipal() && (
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
            <Box sx={{ px: 2, py: 2, bgcolor: '#ffffff', borderRadius: 1 }}>
              <Typography sx={{ fontWeight: 600, color: '#333333', mb: 2, fontSize: '0.9rem' }}>
                Activité récente (24h)
              </Typography>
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
                bgcolor: confirmModal.action === 'delete' ? '#fee2e2' : '#eff6ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {confirmModal.action === 'save' ? <SaveIcon sx={{ color: '#3b82f6', fontSize: 24 }} /> :
                confirmModal.action === 'delete' ? <WarningIcon sx={{ color: '#dc2626', fontSize: 24 }} /> :
                  confirmModal.action === 'reset' ? <KeyIcon sx={{ color: '#3b82f6', fontSize: 24 }} /> :
                    <InfoIcon sx={{ color: '#3b82f6', fontSize: 24 }} />}
            </Box>
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#333333' }}>
              {confirmModal.action === 'save' ? 'Enregistrer les paramètres' :
                confirmModal.action === 'delete' ? 'Supprimer le poste' :
                  confirmModal.action === 'reset' ? 'Réinitialiser le mot de passe' : 'Confirmer'}
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 1, border: '1px solid #e5e7eb' }}>
            <Typography variant="body2" sx={{ color: '#374151' }}>
              {confirmModal.action === 'save' ? 'Enregistrer les paramètres du poste ?' :
                confirmModal.action === 'delete' ? 'Cette action est irréversible. Supprimer ce poste de travail ?' :
                  confirmModal.action === 'reset' ? 'Réinitialiser le mot de passe de ce poste ?' : ''}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: '#6b7280' }}>
            Veuillez confirmer pour continuer.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => setConfirmModal({ open: false, action: null })}
            sx={{
              textTransform: 'none',
              color: '#666666',
              '&:hover': { bgcolor: '#f5f5f5' },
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
            sx={{
              textTransform: 'none',
              borderRadius: 1,
              bgcolor: '#3b82f6',
              color: '#ffffff',
              '&:hover': { bgcolor: '#2563eb' },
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
