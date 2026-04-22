import React, { useEffect, useState } from 'react'
import Router, { useRouter } from 'next/router'
import Head from 'next/head'
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  TextField,
  Button,
  Typography,
  Alert,
  CircularProgress,
  Divider,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  IconButton,
  Switch,
  FormControlLabel,
  Tabs,
  Tab,
  Chip,
} from '@mui/material'
import {
  Save as SaveIcon,
  Lock as LockIcon,
  Download as DownloadIcon,
  Settings as SettingsIcon,
  Storage as StorageIcon,
  Dns as DnsIcon,
  Person as PersonIcon,
  VpnKey as VpnKeyIcon,
  Warning as WarningIcon,
  Info as InfoIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  Cloud as CloudIcon,
  StorageOutlined as DatabaseIcon,
  Key as KeyIcon,
  Upload as UploadIcon,
  Download as DownloadConfigIcon,
  ContentCopy as ContentCopyIcon,
  Security as SecurityIcon,
  Edit as EditIcon,
  Save as SaveKeyIcon,
  Refresh as RefreshIcon,
  Business as BusinessIcon,
  QrCode as QrCodeIcon,
} from '@mui/icons-material'
import { getToken, logout } from '../lib/api'
import { useAuth } from '../components/AuthContext'
import { useToast } from '../components/ToastContext'
import { ERPConfig, Connector, ERPType } from '../lib/erp-types'
import CompanyIdentity from '../components/CompanyIdentity'
import PageHeader from '../components/PageHeader'
import ConfigLock from '../components/ConfigLock'
import {
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material'

export default function Template3ConfigPage() {
  const router = useRouter()
  const { refreshConfig } = useAuth()
  const [cfg, setCfg] = useState<any>({ host: '', port: 8069, db: '', user: '', password: '', apiKey: '', pointOfSale: 'Caisse 1', establishment: 'FNE', commercialMessage: '', footer: '' })
  const [erpConfig, setErpConfig] = useState<ERPConfig | null>(null)
  const [availableConnectors, setAvailableConnectors] = useState<Connector[]>([])
  const [currentConnector, setCurrentConnector] = useState<Connector | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [showHost, setShowHost] = useState(false)
  const [showPort, setShowPort] = useState(false)
  const [showDatabase, setShowDatabase] = useState(false)
  const [showUser, setShowUser] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [activeTab, setActiveTab] = useState(0)
  const [stickerConfig, setStickerConfig] = useState({ x: 475, y: 24, scale: 1 })
  const [stickerPreviewPath, setStickerPreviewPath] = useState<string | null>(null)
  const [previewLoading, setStickerPreviewLoading] = useState(false)
  const [encryptionKey, setEncryptionKey] = useState<string | null>(null)
  const [newEncryptionKey, setNewEncryptionKey] = useState('')
  const [showEncryptionKey, setShowEncryptionKey] = useState(false)
  const [editingEncryptionKey, setEditingEncryptionKey] = useState(false)
  const [savingEncryptionKey, setSavingEncryptionKey] = useState(false)
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [importFilePath, setImportFilePath] = useState<string | null>(null)
  const [importEncryptionKey, setImportEncryptionKey] = useState('')
  const [exportEncryptionKey, setExportEncryptionKey] = useState('')
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [dangerModal, setDangerModal] = useState<{ open: boolean, type: 'reset-db' | 'factory-reset' | 'reset-config' | null }>({
    open: false,
    type: null
  })
  const [performingDangerAction, setPerformingDangerAction] = useState(false)
  const [connectionValues, setConnectionValues] = useState<Record<string, any>>({})
  const [isLocked, setIsLocked] = useState(true)
  const showToast = useToast()
  const [resetDbModalOpen, setResetDbModalOpen] = useState(false)
  const [exportingDb, setExportingDb] = useState(false)
  const [clearingDb, setClearingDb] = useState(false)
  const [testingConn, setTestingConn] = useState(false)
  const [requiredConfigModal, setRequiredConfigModal] = useState<{ open: boolean, missing: string[], erpName?: string }>({ open: false, missing: [], erpName: '' })
  const [schemaModal, setSchemaModal] = useState<{
    open: boolean
    header?: string | null
    lines?: string | null
    tables?: string[]
    headerColumns?: { name: string, dataType: string }[]
    lineColumns?: { name: string, dataType: string }[]
    relationCandidates?: string[]
    headerSample?: Record<string, any>[]
    lineSample?: Record<string, any>[]
  }>({ open: false })

  // Confirm modal state
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean
    action: 'save' | null
  }>({ open: false, action: null })

  useEffect(() => {
    // protect route
    const token = getToken()
    if (!token) {
      Router.push('/login')
      return
    }

    loadConfig()
    checkEncryptionStatus()
  }, [])

  // Recharger la config quand on revient sur la page
  useEffect(() => {
    if (router.pathname === '/config') {
      loadConfig()
    }
  }, [router.pathname])

  // Sync active tab from query param
  useEffect(() => {
    const t = String(router.query.tab || '').toLowerCase()
    if (t) {
      const map: Record<string, number> = { erp: 0, db: 1, fne: 2, sticker: 3, sec: 3 }
      const idx = map[t]
      if (idx !== undefined && idx !== activeTab) {
        setActiveTab(idx)
      }
    }
  }, [router.query.tab])

  // Sticker preview effect
  /*
  useEffect(() => {
    if (activeTab === 3) {
      const timer = setTimeout(() => {
        updateStickerPreview()
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [stickerConfig, activeTab])
  */

  async function updateStickerPreview() {
    try {
      setStickerPreviewLoading(true)
      const res = await (window as any).ipc.invoke('get-sticker-preview', stickerConfig)
      if (res && res.ok && res.filePath) {
        const dataRes = await (window as any).ipc.invoke('read-file-as-data-url', res.filePath)
        if (dataRes && dataRes.ok && dataRes.url) {
          setStickerPreviewPath(dataRes.url)
        }
      }
    } catch (e) {
      console.error('Failed to get sticker preview', e)
    } finally {
      setStickerPreviewLoading(false)
    }
  }

  async function checkEncryptionStatus() {
    try {
      // Encryption is always enabled, just load the key
      await loadEncryptionKey()
    } catch (e) {
      console.error('Failed to check encryption status', e)
    }
  }

  async function loadEncryptionKey() {
    try {
      const res = await (window as any).ipc.invoke('export-encryption-key')
      if (res && res.ok && res.key) {
        setEncryptionKey(res.key)
      } else {
        setEncryptionKey(null)
      }
    } catch (e) {
      console.error('Failed to load encryption key', e)
      setEncryptionKey(null)
    }
  }

  async function handleCopyEncryptionKey() {
    if (!encryptionKey) return
    try {
      await navigator.clipboard.writeText(encryptionKey)
      showToast('Clé copiée dans le presse-papiers', 'success')
    } catch (e) {
      // Fallback for older browsers
      const textArea = document.createElement('textarea')
      textArea.value = encryptionKey
      textArea.style.position = 'fixed'
      textArea.style.opacity = '0'
      document.body.appendChild(textArea)
      textArea.select()
      try {
        document.execCommand('copy')
        showToast('Clé copiée dans le presse-papiers', 'success')
      } catch (err) {
        showToast('Erreur lors de la copie', 'error')
      }
      document.body.removeChild(textArea)
    }
  }

  async function loadConfig() {
    try {
      setLoading(true)
      const c = await (window as any).ipc.invoke('get-config')

      let connectorLoaded = false

      // Vérifier si c'est la nouvelle structure ERP
      if (c.erpType && c.erpVersion && c.connectorId) {
        setErpConfig(c as ERPConfig)
        setCfg((prev: any) => ({
          ...prev,
          apiKey: (c as ERPConfig).apiKey || '',
          pointOfSale: (c as any).pointOfSale ?? prev.pointOfSale,
          establishment: (c as any).establishment ?? prev.establishment,
          commercialMessage: (c as any).commercialMessage ?? prev.commercialMessage,
          footer: (c as any).footer ?? prev.footer,
        }))
        if ((c as ERPConfig).stickerConfig) {
          setStickerConfig((c as ERPConfig).stickerConfig!)
        }

        // Charger le connecteur d'abord
        try {
          const connectorRes = await (window as any).ipc.invoke('get-connector', c.connectorId)
          if (connectorRes && connectorRes.ok) {
            const connector = connectorRes.data
            setCurrentConnector(connector)
            connectorLoaded = true

            // Charger les valeurs de connexion depuis la config sauvegardée
            const savedConnection = c.connection || {}

            // Initialiser avec les valeurs par défaut du connecteur, puis merger avec les valeurs sauvegardées
            const mergedConnection: Record<string, any> = {}

            // D'abord, initialiser tous les champs avec leurs valeurs par défaut
            for (const [fieldName, fieldConfig] of Object.entries(connector.connectionFields)) {
              if ((fieldConfig as { default?: any }).default !== undefined) {
                mergedConnection[fieldName] = (fieldConfig as { default?: any }).default
              } else {
                mergedConnection[fieldName] = ''
              }
            }

            // Ensuite, écraser avec les valeurs sauvegardées si elles existent
            for (const [fieldName, savedValue] of Object.entries(savedConnection)) {
              if (fieldName in mergedConnection) {
                mergedConnection[fieldName] = savedValue
              }
            }

            setConnectionValues(mergedConnection)
            // external DB params are internal; nothing to merge for UI
          } else {
            console.error('Failed to load connector: invalid response', connectorRes)
            // Si le connecteur n'a pas pu être chargé, garder les valeurs sauvegardées
            const savedConnection = c.connection || {}
            setConnectionValues(savedConnection)
          }
        } catch (e) {
          console.error('Failed to load connector:', e)
          // En cas d'erreur, garder les valeurs sauvegardées
          const savedConnection = c.connection || {}
          setConnectionValues(savedConnection)
        }
      } else {
        // Ancienne structure
        setCfg(c as any)
        // Extraire les valeurs de connexion pour l'ancienne structure
        setConnectionValues({
          host: c.host || '',
          port: c.port || 8069,
          db: c.db || '',
          user: c.user || '',
          password: c.password || '',
        })
      }

      // Charger les connecteurs disponibles
      try {
        const connectorsRes = await (window as any).ipc.invoke('get-available-connectors')
        console.log('Connectors response:', connectorsRes)
        if (connectorsRes && connectorsRes.ok) {
          const connectors = connectorsRes.data || []
          console.log('Available connectors:', connectors)
          setAvailableConnectors(connectors)

          // Si on a une config ERP mais pas de connecteur chargé, essayer de le charger depuis la liste
          if (c.erpType && c.erpVersion && c.connectorId && !connectorLoaded) {
            const foundConnector = connectors.find((conn: Connector) => conn.connectorId === c.connectorId)
            if (foundConnector) {
              console.log('Found connector in available list, loading it:', foundConnector)
              setCurrentConnector(foundConnector)

              // Initialiser les valeurs de connexion avec ce connecteur
              const savedConnection = c.connection || {}
              const mergedConnection: Record<string, any> = {}

              for (const [fieldName, fieldConfig] of Object.entries(foundConnector.connectionFields)) {
                if ((fieldConfig as { default?: any }).default !== undefined) {
                  mergedConnection[fieldName] = (fieldConfig as { default?: any }).default
                } else {
                  mergedConnection[fieldName] = ''
                }
              }

              for (const [fieldName, savedValue] of Object.entries(savedConnection)) {
                if (fieldName in mergedConnection) {
                  mergedConnection[fieldName] = savedValue
                }
              }

              setConnectionValues(mergedConnection)
              // external DB params are internal; nothing to merge for UI
            }
          }
          // Si aucune config ERP n'est définie, sélectionner Odoo 17 par défaut si disponible
          if ((!c.erpType || !c.erpVersion || !c.connectorId) && !connectorLoaded) {
            const defaultOdoo = connectors.find((conn: Connector) => conn.erpType === 'odoo' && (conn.erpVersion === '17' || conn.connectorId.includes('odoo-17')))
            if (defaultOdoo) {
              setCurrentConnector(defaultOdoo)
              const initValues: Record<string, any> = {}
              for (const [fieldName, fieldConfig] of Object.entries(defaultOdoo.connectionFields)) {
                initValues[fieldName] = (fieldConfig as any).default ?? ''
              }
              setConnectionValues(initValues)
              setErpConfig({
                erpType: defaultOdoo.erpType,
                erpVersion: defaultOdoo.erpVersion,
                connectorId: defaultOdoo.connectorId,
                connection: initValues,
                apiKey: cfg.apiKey || '',
                pointOfSale: cfg.pointOfSale,
                establishment: cfg.establishment,
                commercialMessage: cfg.commercialMessage,
                footer: cfg.footer,
              })
            }
          }
        } else {
          console.error('Failed to load connectors:', connectorsRes)
        }
      } catch (e) {
        console.error('Failed to load connectors:', e)
      }
    } catch (e) {
      console.error('Failed to load config', e)
      showToast(`Erreur lors du chargement de la configuration ${e.toString()}`, 'error')
    } finally {
      setLoading(false)
    }
  }

  function validateRequiredFields(): string[] {
    if (!currentConnector) return []
    const missing: string[] = []
    for (const [fieldName, fieldConfig] of Object.entries(currentConnector.connectionFields)) {
      const cfgField = fieldConfig as { required?: boolean, label?: string }
      if (cfgField.required) {
        const val = connectionValues[fieldName]
        if (val === undefined || val === null || String(val).trim() === '') {
          missing.push(cfgField.label || fieldName)
        }
      }
    }
    return missing
  }

  async function handleSave() {
    setSaving(true)
    try {
      // Si on utilise la nouvelle structure ERP
      if (erpConfig && erpConfig.connectorId) {
        const configToSave: ERPConfig = {
          ...erpConfig,
          connection: connectionValues,
          apiKey: (cfg.apiKey && cfg.apiKey.trim() !== '' ? cfg.apiKey : (erpConfig as any).apiKey || ''),
          pointOfSale: cfg.pointOfSale,
          establishment: cfg.establishment,
          commercialMessage: cfg.commercialMessage,
          footer: cfg.footer,
          stickerConfig: stickerConfig,
        }
        await (window as any).ipc.invoke('save-config', configToSave)
        showToast('Configuration enregistrée', 'success')
        setEditMode(false)
        // Recharger la config pour s'assurer que tout est synchronisé
        await loadConfig()
        await refreshConfig()
      } else {
        // Ancienne structure
        await (window as any).ipc.invoke('save-config', cfg)
        showToast('Configuration enregistrée', 'success')
        setEditMode(false)
        await refreshConfig()
      }
    } catch (e) {
      console.error(e)
      showToast("Erreur lors de l'enregistrement", 'error')
    }
    setSaving(false)
  }

  async function handleERPTypeChange(erpType: ERPType) {
    if (!editMode) return

    // Filtrer les connecteurs par type
    const connectorsForType = availableConnectors.filter(c => c.erpType === erpType)

    if (connectorsForType.length > 0) {
      const firstConnector = connectorsForType[0]
      await handleConnectorChange(firstConnector)
    } else {
      setErpConfig({
        erpType,
        erpVersion: '',
        connectorId: '',
        connection: {},
        apiKey: erpConfig?.apiKey || cfg.apiKey || '',
        pointOfSale: cfg.pointOfSale,
        establishment: cfg.establishment,
        commercialMessage: cfg.commercialMessage,
        footer: cfg.footer,
      })
      setCurrentConnector(null)
      setConnectionValues({})
    }
  }

  async function handleERPVersionChange(erpVersion: string) {
    if (!editMode) return

    const connector = availableConnectors.find(
      c => c.erpType === erpConfig?.erpType && c.erpVersion === erpVersion
    )

    if (connector) {
      await handleConnectorChange(connector)
    }
  }

  async function handleConnectorChange(connector: Connector) {
    setCurrentConnector(connector)

    // Initialiser les valeurs de connexion avec les valeurs par défaut du connecteur
    // Si des valeurs existent déjà, on les garde, sinon on utilise les défauts
    const newConnectionValues: Record<string, any> = {}
    const newExternalValues: Record<string, any> = {}

    // D'abord, initialiser tous les champs avec leurs valeurs par défaut
    for (const [fieldName, fieldConfig] of Object.entries(connector.connectionFields)) {
      if (fieldConfig.default !== undefined) {
        newConnectionValues[fieldName] = fieldConfig.default
      } else {
        newConnectionValues[fieldName] = ''
      }
    }

    // external DB params are internal; not exposed in UI

    // Ensuite, préserver les valeurs existantes si elles existent
    for (const [fieldName, existingValue] of Object.entries(connectionValues)) {
      if (fieldName in newConnectionValues && existingValue !== undefined && existingValue !== null && existingValue !== '') {
        newConnectionValues[fieldName] = existingValue
      }
    }

    setConnectionValues(newConnectionValues)

    setErpConfig({
      erpType: connector.erpType,
      erpVersion: connector.erpVersion,
      connectorId: connector.connectorId,
      connection: newConnectionValues,
      apiKey: erpConfig?.apiKey || cfg.apiKey || '',
      pointOfSale: cfg.pointOfSale,
      establishment: cfg.establishment,
      commercialMessage: cfg.commercialMessage,
      footer: cfg.footer,
    })
  }

  function handleConnectionFieldChange(fieldName: string, value: any) {
    setConnectionValues({
      ...connectionValues,
      [fieldName]: value,
    })
  }

  const handleOpenConfirm = (action: 'save') => {
    setConfirmModal({ open: true, action })
  }

  const handleCloseConfirm = () => {
    setConfirmModal({ open: false, action: null })
  }

  const handlePerformDangerAction = async () => {
    if (!dangerModal.type) return
    setPerformingDangerAction(true)
    try {
      if (dangerModal.type === 'reset-db') {
        const res = await (window as any).ipc.invoke('clear-sqlite-db')
        if (res && res.ok) {
          showToast('Base de données locale réinitialisée', 'success')
        } else {
          showToast(`Erreur: ${res?.error || 'Inconnue'}`, 'error')
        }
      } else if (dangerModal.type === 'factory-reset') {
        const res = await (window as any).ipc.invoke('factory-reset')
        if (res && res.ok) {
          showToast('Logiciel remis à zéro', 'success')
          // Déconnexion et redirection
          logout()
          router.push('/login')
        } else {
          showToast(`Erreur: ${res?.error || 'Inconnue'}`, 'error')
        }
      } else if (dangerModal.type === 'reset-config') {
        const res = await (window as any).ipc.invoke('reset-store')
        if (res && res.ok) {
          showToast('Configuration réinitialisée avec succès', 'success')
          // Reload config and encryption key after a short delay
          setTimeout(async () => {
            await loadConfig()
            await loadEncryptionKey()
          }, 100)
        } else {
          showToast(`Erreur: ${res?.message || 'Réinitialisation échouée'}`, 'error')
        }
      }
    } catch (err: any) {
      showToast(`Erreur système: ${err.message}`, 'error')
    } finally {
      setPerformingDangerAction(false)
      setDangerModal({ open: false, type: null })
    }
  }

  const handleConfirmAction = async () => {
    if (confirmModal.action === 'save') {
      await handleSave()
    }
    handleCloseConfirm()
  }


  async function handleSaveEncryptionKey() {
    if (!newEncryptionKey || newEncryptionKey.trim() === '') {
      showToast('Veuillez entrer une clé de chiffrement', 'error')
      return
    }

    setSavingEncryptionKey(true)
    try {
      const res = await (window as any).ipc.invoke('change-encryption-key', newEncryptionKey)
      if (res && res.ok) {
        if (res.message) {
          showToast(res.message, 'warning')
        } else {
          showToast('Clé de chiffrement mise à jour', 'success')
        }
        setEditingEncryptionKey(false)
        setNewEncryptionKey('')
        // Reload config and encryption key after a short delay to ensure store is ready
        setTimeout(async () => {
          await loadConfig()
          await loadEncryptionKey()
        }, 100)
      } else {
        showToast(`Erreur: ${res?.message || 'unknown'}`, 'error')
      }
    } catch (e) {
      console.error('Error saving encryption key:', e)
      showToast("Erreur lors de la mise à jour de la clé", 'error')
    }
    setSavingEncryptionKey(false)
  }

  async function handleExportConfig() {
    setExportModalOpen(true)
  }

  async function handleConfirmExport() {
    if (!exportEncryptionKey || exportEncryptionKey.trim() === '') {
      showToast('Veuillez entrer une clé de chiffrement', 'error')
      return
    }

    setExporting(true)
    try {
      const res = await (window as any).ipc.invoke('export-config', {
        encryptionKey: exportEncryptionKey,
      })
      if (res && res.ok) {
        showToast('Configuration exportée avec succès', 'success')
        setExportModalOpen(false)
        setExportEncryptionKey('')
      } else {
        showToast(`Erreur: ${res?.message || 'Export échoué'}`, 'error')
      }
    } catch (e) {
      showToast("Erreur lors de l'export", 'error')
    }
    setExporting(false)
  }

  async function handleSelectImportFile() {
    try {
      const res = await (window as any).ipc.invoke('select-import-file')
      if (res && res.ok && res.filePath) {
        setImportFilePath(res.filePath)
        setImportModalOpen(true)
      }
    } catch (e) {
      showToast("Erreur lors de la sélection du fichier", 'error')
    }
  }

  async function handleImportConfig() {
    if (!importFilePath) return

    if (!importEncryptionKey || importEncryptionKey.trim() === '') {
      showToast('Veuillez entrer la clé de chiffrement', 'error')
      return
    }

    setImporting(true)
    try {
      const res = await (window as any).ipc.invoke('import-config', {
        filePath: importFilePath,
        encryptionKey: importEncryptionKey,
      })
      if (res && res.ok) {
        showToast('Configuration importée avec succès', 'success')
        setImportModalOpen(false)
        setImportFilePath(null)
        setImportEncryptionKey('')
        // Reload config
        await loadConfig()
      } else {
        showToast(`Erreur: ${res?.message || 'Import échoué'}`, 'error')
      }
    } catch (e) {
      showToast("Erreur lors de l'import", 'error')
    }
    setImporting(false)
  }

  async function handleResetStore() {
    setDangerModal({ open: true, type: 'reset-config' })
  }

  async function handleExportLocalDb() {
    setExportingDb(true)
    try {
      const res = await (window as any).ipc.invoke('export-sqlite-db')
      if (res && res.ok) {
        showToast('Base locale exportée', 'success')
      } else {
        showToast(`Erreur: ${res?.message || 'Export échoué'}`, 'error')
      }
    } catch (e) {
      showToast("Erreur lors de l'export", 'error')
    }
    setExportingDb(false)
  }

  async function handleConfirmResetDb() {
    setClearingDb(true)
    try {
      const res = await (window as any).ipc.invoke('clear-sqlite-db')
      if (res && res.ok) {
        showToast('Base locale réinitialisée', 'success')
        try {
          const r2 = await (window as any).ipc.invoke('clear-external-db')
          if (r2 && r2.ok) {
            showToast('Base externe vidée', 'success')
            try {
              const syncRes = await (window as any).ipc.invoke('sync-invoices')
              if (syncRes && syncRes.ok) {
                showToast('Synchronisation des factures terminée', 'success')
              } else {
                showToast(`Échec de synchronisation: ${syncRes?.error || 'inconnue'}`, 'error')
              }
            } catch (e: any) {
              showToast(`Échec de synchronisation: ${e?.message || 'inconnue'}`, 'error')
            }
          } else {
            showToast(`Erreur: ${r2?.error || 'Vidage de la base externe échoué'}`, 'error')
          }
        } catch (e: any) {
          showToast(`Erreur: ${e?.message || 'Vidage de la base externe échoué'}`, 'error')
        }
      } else {
        showToast(`Erreur: ${res?.message || 'Réinitialisation échouée'}`, 'error')
      }
    } catch (e) {
      showToast('Erreur lors de la réinitialisation', 'error')
    }
    setClearingDb(false)
    setResetDbModalOpen(false)
  }

  async function handleTestConnection() {
    setTestingConn(true)
    try {
      if (currentConnector) {
        const missing = validateRequiredFields()
        if (missing.length > 0) {
          setRequiredConfigModal({ open: true, missing, erpName: currentConnector.name || currentConnector.connectorId })
          setTestingConn(false)
          return
        }
      }
      let cfgToUse: ERPConfig | null = null
      if (erpConfig && erpConfig.connectorId) {
        cfgToUse = {
          erpType: erpConfig.erpType,
          erpVersion: erpConfig.erpVersion,
          connectorId: erpConfig.connectorId,
          connection: connectionValues,
          apiKey: erpConfig.apiKey || cfg.apiKey || '',
          pointOfSale: cfg.pointOfSale,
          establishment: cfg.establishment,
          commercialMessage: cfg.commercialMessage,
          footer: cfg.footer,
        }
      } else {
        const stored = await (window as any).ipc.invoke('get-config')
        if (stored && stored.connectorId) {
          cfgToUse = stored as ERPConfig
        }
      }

      if (!cfgToUse) {
        showToast('Configuration ERP manquante. Veuillez configurer un connecteur.', 'error')
        setTestingConn(false)
        return
      }

      const res = await (window as any).ipc.invoke('test-erp-connection', cfgToUse)
      if (res && res.ok) {
        showToast('Connexion réussie', 'success')
      } else {
        showToast(`Connexion échouée: ${res?.error || 'Erreur inconnue'}`, 'error')
      }
    } catch (e: any) {
      showToast(`Erreur: ${e?.message || e?.toString?.() || 'inconnue'}`, 'error')
    }
    setTestingConn(false)
  }

  if (loading)
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    )

  return (
    <Box>
      <Head>
        <title>Configuration - e-FANEL</title>
      </Head>
      <Card
        elevation={0}
        sx={{
          border: '0px solid #e5e7eb',
          borderRadius: 0,
        }}
      >
        <CardHeader
          title={
            <PageHeader title="Configurations" />
          }
          action={
            <Box sx={{ mt: 1, mr: 2 }}>
              <CompanyIdentity />
            </Box>
          }
          subheader={
            <PageHeader title="" subtitle="Paramètres de connexion à votre sytème de facturation" />
          }
          sx={{
            bgcolor: '#f3f6f9',
            py: 2.5,
            px: 0
          }}
        />
        <CardContent sx={{ p: 0 }}>
          {/* Tabs with Actions */}
          <Box sx={{ borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Tabs
              value={activeTab}
              onChange={(e, newValue) => {
                setActiveTab(newValue)
              }}
              sx={{
                flex: 1,
                px: 3,
                '& .MuiTab-root': {
                  textTransform: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: '#666666',
                  minHeight: 56,
                  '&.Mui-selected': {
                    color: '#1e3a5f',
                    fontWeight: 600,
                  },
                },
                '& .MuiTabs-indicator': {
                  bgcolor: '#1e3a5f',
                  height: 3,
                },
              }}
            >
              <Tab
                icon={<CloudIcon sx={{ fontSize: 20, mb: 0.5 }} />}
                iconPosition="start"
                label="Système de facturation"
              />
              <Tab
                icon={<DatabaseIcon sx={{ fontSize: 20, mb: 0.5 }} />}
                iconPosition="start"
                label="Base de données"
              />
              <Tab
                icon={<BusinessIcon sx={{ fontSize: 20, mb: 0.5 }} />}
                iconPosition="start"
                label="FNE"
              />
              {/* <Tab
                icon={<QrCodeIcon sx={{ fontSize: 20, mb: 0.5 }} />}
                iconPosition="start"
                label="Sticker"
              /> */}
              <Tab
                icon={<SecurityIcon sx={{ fontSize: 20, mb: 0.5 }} />}
                iconPosition="start"
                label="Sécurité"
              />
              <Tab
                icon={<WarningIcon sx={{ fontSize: 20, mb: 0.5 }} />}
                iconPosition="start"
                label="Zone dangereuse"
              />
            </Tabs>
            {/* Action Buttons */}
            {!isLocked && (
              <Box sx={{ display: 'flex', gap: 1.5, px: 3, alignItems: 'center' }}>
                <Button
                  variant="outlined"
                  startIcon={<DownloadConfigIcon />}
                  onClick={handleSelectImportFile}
                  size="small"
                  sx={{
                    textTransform: 'none',
                    borderRadius: 1,
                    borderColor: '#e5e7eb',
                    color: '#333333',
                    px: 2,
                    py: 0.75,
                    fontSize: '0.875rem',
                    '&:hover': {
                      borderColor: '#d1d5db',
                      bgcolor: '#f5f5f5',
                    },
                  }}
                >
                  Importer
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<UploadIcon />}
                  onClick={handleExportConfig}
                  size="small"
                  sx={{
                    textTransform: 'none',
                    borderRadius: 1,
                    borderColor: '#e5e7eb',
                    color: '#333333',
                    px: 2,
                    py: 0.75,
                    fontSize: '0.875rem',
                    '&:hover': {
                      borderColor: '#d1d5db',
                      bgcolor: '#f5f5f5',
                    },
                  }}
                >
                  Exporter
                </Button>
              </Box>
            )}
          </Box>

          {/* Tab Content */}
          <Box sx={{ p: 3, minHeight: 400 }}>
            {isLocked ? (
              <Box sx={{ py: 4 }}>
                <ConfigLock onSuccess={() => setIsLocked(false)} />
              </Box>
            ) : (
              <>
                {/* ERP Tab */}
                {activeTab === 0 && (
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      maxWidth: 800,
                    }}
                  >
                    <Box>
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 600,
                          color: '#333333',
                          mb: 1.5,
                          fontSize: '0.875rem',
                        }}
                      >
                        Paramètres
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          color: '#666666',
                          fontSize: '0.75rem',
                          mb: 2,
                        }}
                      >
                        Sélectionnez votre système de facturation (ERP ou système proprietaire) et sa version
                      </Typography>
                    </Box>

                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                        gap: 3,
                      }}
                    >
                      <FormControl fullWidth size="small" disabled={!editMode}>
                        <InputLabel>Type de système</InputLabel>
                        <Select
                          value={erpConfig?.erpType || ''}
                          onChange={(e) => handleERPTypeChange(e.target.value as ERPType)}
                          label="Type d'ERP"
                        >
                          {availableConnectors.length === 0 ? (
                            <>
                              <MenuItem value="odoo">Odoo</MenuItem>
                              <MenuItem value="sage-100">Sage 100</MenuItem>
                              <MenuItem value="sap">SAP</MenuItem>
                            </>
                          ) : (
                            Array.from(new Set(availableConnectors.map((c: Connector) => c.erpType)))
                              .map((t) => (
                                <MenuItem key={t} value={t as ERPType}>
                                  {t === 'odoo' ? 'Odoo' : t === 'sage-100' ? 'Sage 100' : t === 'sap' ? 'SAP' : t === 'sipef-sys' ? 'SIPEF SYS' : t}
                                </MenuItem>
                              ))
                          )}
                        </Select>
                      </FormControl>

                      <FormControl fullWidth size="small" disabled={!editMode || !erpConfig?.erpType}>
                        <InputLabel>Version</InputLabel>
                        <Select
                          value={erpConfig?.erpVersion || ''}
                          onChange={(e) => handleERPVersionChange(e.target.value)}
                          label="Version"
                        >
                          {availableConnectors.length === 0 ? (
                            <MenuItem disabled value="">
                              <Typography variant="body2" sx={{ color: '#999', fontStyle: 'italic' }}>
                                Aucun connecteur disponible
                              </Typography>
                            </MenuItem>
                          ) : availableConnectors
                            .filter(c => c.erpType === erpConfig?.erpType)
                            .length === 0 ? (
                            <MenuItem disabled value="">
                              <Typography variant="body2" sx={{ color: '#999', fontStyle: 'italic' }}>
                                Aucune version disponible pour {erpConfig?.erpType}
                              </Typography>
                            </MenuItem>
                          ) : (
                            availableConnectors
                              .filter(c => c.erpType === erpConfig?.erpType)
                              .map((connector) => (
                                <MenuItem key={connector.connectorId} value={connector.erpVersion}>
                                  {connector.erpVersion}
                                </MenuItem>
                              ))
                          )}
                        </Select>
                      </FormControl>
                    </Box>

                    {currentConnector && (
                      <Box
                        sx={{
                          p: 2,
                          bgcolor: '#f8f9fa',
                          borderRadius: 1,
                          border: '1px solid #e5e7eb',
                        }}
                      >
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 600,
                            color: '#333333',
                            mb: 0.5,
                          }}
                        >
                          Connecteur: {currentConnector.name}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            color: '#666666',
                            fontSize: '0.75rem',
                          }}
                        >
                          {currentConnector.description}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                )}

                {/* Base de données Tab */}
                {activeTab === 1 && (
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      maxWidth: 800,
                    }}
                  >
                    <Box>
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 600,
                          color: '#333333',
                          mb: 1.5,
                          fontSize: '0.875rem',
                        }}
                      >
                        Paramètres de base de données
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          color: '#666666',
                          fontSize: '0.75rem',
                          mb: 2,
                        }}
                      >
                        {currentConnector
                          ? 'Configurez les informations d\'accès selon votre connecteur'
                          : 'Sélectionnez d\'abord un ERP et une version dans l\'onglet ERP'}
                      </Typography>
                    </Box>

                    {(currentConnector || (erpConfig && erpConfig.connectorId)) ? (
                      <>
                        {/* Champs de connexion dynamiques */}
                        <Box
                          sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 3,
                          }}
                        >
                          <Box
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                              gap: 3,
                            }}
                          >
                            {currentConnector && Object.entries(currentConnector.connectionFields).map(([fieldName, fieldConfig]) => {
                              const isPassword = fieldConfig.type === 'password'
                              const showState = fieldName === 'host' ? showHost :
                                fieldName === 'port' ? showPort :
                                  fieldName === 'database' || fieldName === 'db' ? showDatabase :
                                    fieldName === 'user' ? showUser :
                                      fieldName === 'password' ? showPassword : false
                              const setShowState = fieldName === 'host' ? setShowHost :
                                fieldName === 'port' ? setShowPort :
                                  fieldName === 'database' || fieldName === 'db' ? setShowDatabase :
                                    fieldName === 'user' ? setShowUser :
                                      fieldName === 'password' ? setShowPassword : () => { }

                              return (
                                <TextField
                                  key={fieldName}
                                  fullWidth
                                  label={fieldConfig.label}
                                  type={isPassword && !showState ? 'password' : fieldConfig.type === 'number' ? 'number' : 'text'}
                                  value={connectionValues[fieldName] || ''}
                                  onChange={(e) => handleConnectionFieldChange(fieldName, fieldConfig.type === 'number' ? Number(e.target.value) : e.target.value)}
                                  placeholder={fieldConfig.placeholder}
                                  size="small"
                                  disabled={!editMode}
                                  required={fieldConfig.required}
                                  InputProps={{
                                    startAdornment: (
                                      <InputAdornment position="start">
                                        {isPassword ? (
                                          <VpnKeyIcon fontSize="small" sx={{ color: '#666666' }} />
                                        ) : fieldName.includes('host') || fieldName.includes('server') ? (
                                          <DnsIcon fontSize="small" sx={{ color: '#666666' }} />
                                        ) : fieldName.includes('database') || fieldName.includes('db') ? (
                                          <StorageIcon fontSize="small" sx={{ color: '#666666' }} />
                                        ) : (
                                          <PersonIcon fontSize="small" sx={{ color: '#666666' }} />
                                        )}
                                      </InputAdornment>
                                    ),
                                    endAdornment: isPassword ? (
                                      <InputAdornment position="end">
                                        <IconButton
                                          aria-label={`toggle ${fieldName} visibility`}
                                          onClick={() => setShowState(!showState)}
                                          edge="end"
                                          size="small"
                                          sx={{ color: '#666666' }}
                                        >
                                          {showState ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                        </IconButton>
                                      </InputAdornment>
                                    ) : undefined,
                                  }}
                                  sx={{
                                    '& .MuiOutlinedInput-root': {
                                      borderRadius: 1,
                                      bgcolor: '#ffffff',
                                      '& fieldset': {
                                        borderColor: '#e5e7eb',
                                      },
                                      '&:hover fieldset': {
                                        borderColor: '#d1d5db',
                                      },
                                      '&.Mui-focused fieldset': {
                                        borderColor: '#3b82f6',
                                      },
                                    },
                                  }}
                                />
                              )
                            })}
                          </Box>
                        </Box>

                        {/* External DB params are internal; no UI */}
                        {/* Section Modèle/Table et Liste des champs masquée */}
                        {false && (
                          <>
                            <Divider />

                            {/* Modèle/Table */}
                            <Box>
                              <Typography
                                variant="subtitle2"
                                sx={{
                                  fontWeight: 600,
                                  color: '#333333',
                                  mb: 1,
                                  fontSize: '0.875rem',
                                }}
                              >
                                {currentConnector.model ? 'Modèle Odoo' : 'Table'}
                              </Typography>
                              <TextField
                                fullWidth
                                value={currentConnector.model || currentConnector.table || ''}
                                size="small"
                                disabled
                                sx={{
                                  '& .MuiOutlinedInput-root': {
                                    borderRadius: 1,
                                    bgcolor: '#f8f9fa',
                                  },
                                }}
                              />
                            </Box>

                            {/* Liste des champs */}
                            <Box>
                              <Typography
                                variant="subtitle2"
                                sx={{
                                  fontWeight: 600,
                                  color: '#333333',
                                  mb: 1,
                                  fontSize: '0.875rem',
                                }}
                              >
                                Champs récupérés
                              </Typography>
                              <Box
                                sx={{
                                  p: 2,
                                  bgcolor: '#f8f9fa',
                                  borderRadius: 1,
                                  border: '1px solid #e5e7eb',
                                  maxHeight: 200,
                                  overflow: 'auto',
                                }}
                              >
                                <Box
                                  sx={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 1,
                                  }}
                                >
                                  {currentConnector.fields.map((field) => (
                                    <Chip
                                      key={field}
                                      label={field}
                                      size="small"
                                      sx={{
                                        bgcolor: '#ffffff',
                                        border: '1px solid #e5e7eb',
                                        fontSize: '0.75rem',
                                      }}
                                    />
                                  ))}
                                </Box>
                              </Box>
                            </Box>
                          </>
                        )}

                        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                          <Button
                            onClick={handleTestConnection}
                            variant="contained"
                            startIcon={testingConn ? <CircularProgress size={20} color="inherit" /> : <DnsIcon />}
                            disabled={testingConn}
                            size="small"
                            sx={{ textTransform: 'none', borderRadius: 1, bgcolor: '#16a34a', '&:hover': { bgcolor: '#15803d' } }}
                          >
                            Tester la connexion
                          </Button>

                          {/* <Button
                            onClick={() => setResetDbModalOpen(true)}
                            variant="contained"
                            // startIcon={<WarningIcon />}
                            color="error"
                            size="small"
                            sx={{ textTransform: 'none', borderRadius: 1, bgcolor: '#ef4444', '&:hover': { bgcolor: '#dc2626' } }}
                          >
                            Réinitialiser la base locale
                          </Button> */}
                        </Box>

                        {/* <Divider /> */}


                        {/* <Typography
                      variant="subtitle1"
                      sx={{
                        fontWeight: 600,
                        color: '#333333',
                        fontSize: '0.875rem',
                      }}
                    >
                      Base de données locale
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>

                      <Button
                        onClick={handleExportLocalDb}
                        variant="outlined"
                        startIcon={exportingDb ? <CircularProgress size={20} /> : <DownloadIcon />}
                        disabled={exportingDb}
                        size="small"
                        sx={{ textTransform: 'none', borderRadius: 1 }}
                      >
                        Exporter la base locale
                      </Button>
                      <Button
                        onClick={() => setResetDbModalOpen(true)}
                        variant="contained"
                        startIcon={<WarningIcon />}
                        color="error"
                        size="small"
                        sx={{ textTransform: 'none', borderRadius: 1, bgcolor: '#ef4444', '&:hover': { bgcolor: '#dc2626' } }}
                      >
                        Réinitialiser la base locale
                      </Button>
                    </Box> */}
                      </>
                    ) : (
                      <Alert severity="info" sx={{ borderRadius: 1 }}>
                        Veuillez d'abord sélectionner un ERP et une version dans l'onglet ERP.
                      </Alert>
                    )}
                  </Box>
                )}

                {/* Clé API Tab */}
                {activeTab === 2 && (
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      maxWidth: 600,
                    }}
                  >
                    <Box>
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 600,
                          color: '#333333',
                          mb: 1.5,
                          fontSize: '0.875rem',
                        }}
                      >
                        FNE
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          color: '#666666',
                          fontSize: '0.75rem',
                          mb: 2,
                        }}
                      >
                        Configurez les paramètres FNE (clé API et informations d'établissement)
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                        gap: 3,
                      }}
                    >
                      <TextField
                        fullWidth
                        label="API Key"
                        type={showApiKey ? 'text' : 'password'}
                        value={cfg.apiKey}
                        onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                        placeholder="clé API"
                        size="small"
                        disabled={!editMode}
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <VpnKeyIcon fontSize="small" sx={{ color: '#666666' }} />
                            </InputAdornment>
                          ),
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton
                                aria-label="toggle api key visibility"
                                onClick={() => setShowApiKey(!showApiKey)}
                                edge="end"
                                size="small"
                                sx={{ color: '#666666' }}
                              >
                                {showApiKey ? <VisibilityOffIcon /> : <VisibilityIcon />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        }}
                        sx={{
                          gridColumn: { xs: 'auto', sm: '1 / -1' },
                          '& .MuiOutlinedInput-root': {
                            borderRadius: 1,
                            bgcolor: '#ffffff',
                            '& fieldset': {
                              borderColor: '#e5e7eb',
                            },
                            '&:hover fieldset': {
                              borderColor: '#d1d5db',
                            },
                            '&.Mui-focused fieldset': {
                              borderColor: '#3b82f6',
                            },
                          },
                        }}
                      />
                      <TextField
                        fullWidth
                        label="Point de vente"
                        value={cfg.pointOfSale}
                        onChange={(e) => setCfg({ ...cfg, pointOfSale: e.target.value })}
                        placeholder="ex: Caisse 1"
                        size="small"
                        disabled={!editMode}
                      />
                      <TextField
                        fullWidth
                        label="Établissement"
                        value={cfg.establishment}
                        onChange={(e) => setCfg({ ...cfg, establishment: e.target.value })}
                        placeholder="ex: FNE"
                        size="small"
                        disabled={!editMode}
                      />
                      <TextField
                        fullWidth
                        label="Message commercial"
                        value={cfg.commercialMessage}
                        onChange={(e) => setCfg({ ...cfg, commercialMessage: e.target.value })}
                        placeholder="Message au bas de facture"
                        size="small"
                        disabled={!editMode}
                      />
                      <TextField
                        fullWidth
                        label="Pied de page"
                        value={cfg.footer}
                        onChange={(e) => setCfg({ ...cfg, footer: e.target.value })}
                        placeholder="Informations de pied de page"
                        size="small"
                        disabled={!editMode}
                      />
                    </Box>
                  </Box>
                )}

                {/* Sticker Tab */}
                {/* {activeTab === 3 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                  maxWidth: 1000,
                }}
              >
                <Box>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontWeight: 600,
                      color: '#333333',
                      mb: 1.5,
                      fontSize: '0.875rem',
                    }}
                  >
                    Configuration du Sticker
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      color: '#666666',
                      fontSize: '0.75rem',
                      mb: 2,
                    }}
                  >
                    Ajustez la position et la taille du QR Code sur le PDF. L'aperçu se met à jour automatiquement.
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 4, flexDirection: { xs: 'column', md: 'row' } }}>
                  <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <Box>
                      <Typography variant="body2" gutterBottom sx={{ fontWeight: 500 }}>
                        Position X (Horizontale) : {stickerConfig.x}
                      </Typography>
                      <Box sx={{ px: 1 }}>
                        <TextField
                          type="number"
                          size="small"
                          fullWidth
                          value={stickerConfig.x}
                          onChange={(e) => setStickerConfig({ ...stickerConfig, x: Number(e.target.value) })}
                          disabled={!editMode}
                          InputProps={{ inputProps: { min: 0, max: 600 } }}
                        />
                      </Box>
                    </Box>

                    <Box>
                      <Typography variant="body2" gutterBottom sx={{ fontWeight: 500 }}>
                        Position Y (Verticale) : {stickerConfig.y}
                      </Typography>
                      <Box sx={{ px: 1 }}>
                        <TextField
                          type="number"
                          size="small"
                          fullWidth
                          value={stickerConfig.y}
                          onChange={(e) => setStickerConfig({ ...stickerConfig, y: Number(e.target.value) })}
                          disabled={!editMode}
                          InputProps={{ inputProps: { min: 0, max: 850 } }}
                        />
                      </Box>
                    </Box>

                    <Box>
                      <Typography variant="body2" gutterBottom sx={{ fontWeight: 500 }}>
                        Taille (Scale) : {stickerConfig.scale}
                      </Typography>
                      <Box sx={{ px: 1 }}>
                        <TextField
                          type="number"
                          size="small"
                          fullWidth
                          value={stickerConfig.scale}
                          onChange={(e) => setStickerConfig({ ...stickerConfig, scale: Number(e.target.value) })}
                          disabled={!editMode}
                          InputProps={{ inputProps: { min: 0.1, max: 5, step: 0.1 } }}
                        />
                      </Box>
                    </Box>

                    <Box sx={{ mt: 2, p: 2, bgcolor: '#fff7ed', borderRadius: 1, border: '1px solid #ffedd5' }}>
                      <Typography variant="caption" sx={{ color: '#9a3412', display: 'block', mb: 1 }}>
                        <InfoIcon sx={{ fontSize: 14, verticalAlign: 'middle', mr: 0.5 }} />
                        Note : Un PDF A4 fait environ 595 x 842 points. L'origine (0,0) est en bas à gauche.
                      </Typography>
                    </Box>
                  </Box>

                  <Box sx={{ flex: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#333333' }}>
                      Aperçu du placement
                    </Typography>
                    <Box 
                      sx={{ 
                        width: '100%', 
                        height: 600, 
                        bgcolor: '#f1f5f9', 
                        borderRadius: 1, 
                        border: '1px solid #e2e8f0',
                        overflow: 'hidden',
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {previewLoading && (
                        <Box sx={{ position: 'absolute', zIndex: 10, bgcolor: 'rgba(255,255,255,0.7)', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <CircularProgress size={40} />
                        </Box>
                      )}
                      {stickerPreviewPath ? (
                        <iframe 
                          src={`${stickerPreviewPath}#toolbar=0&navpanes=0&scrollbar=0`} 
                          style={{ width: '100%', height: '100%', border: 'none' }}
                        />
                      ) : (
                        <Typography variant="body2" color="textSecondary">Génération de l'aperçu...</Typography>
                      )}
                    </Box>
                  </Box>
                </Box>
              </Box>
            )} */}

                {/* Sécurité Tab */}
                {activeTab === 3 && (
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      maxWidth: 600,
                    }}
                  >
                    <Box>
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 600,
                          color: '#333333',
                          mb: 1.5,
                          fontSize: '0.875rem',
                        }}
                      >
                        Clé de chiffrement
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          color: '#666666',
                          fontSize: '0.75rem',
                          mb: 2,
                        }}
                      >
                        Le chiffrement est obligatoire. Vous pouvez modifier votre clé de chiffrement ici.
                      </Typography>
                    </Box>

                    {/* Current Key Display */}
                    {encryptionKey && !editingEncryptionKey && (
                      <Box>
                        <Typography
                          variant="body2"
                          sx={{
                            color: '#666666',
                            fontSize: '0.75rem',
                            mb: 1,
                            fontWeight: 500,
                          }}
                        >
                          Clé actuelle
                        </Typography>
                        <TextField
                          fullWidth
                          value={encryptionKey}
                          type={showEncryptionKey ? 'text' : 'password'}
                          size="small"
                          disabled
                          InputProps={{
                            endAdornment: (
                              <InputAdornment position="end">
                                <IconButton
                                  onClick={() => setShowEncryptionKey(!showEncryptionKey)}
                                  edge="end"
                                  size="small"
                                  sx={{ color: '#666666', mr: 1 }}
                                >
                                  {showEncryptionKey ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                </IconButton>
                                <IconButton
                                  onClick={handleCopyEncryptionKey}
                                  edge="end"
                                  size="small"
                                  sx={{ color: '#666666', mr: 1 }}
                                  title="Copier la clé"
                                >
                                  <ContentCopyIcon />
                                </IconButton>
                                <IconButton
                                  onClick={() => {
                                    setEditingEncryptionKey(true)
                                    setNewEncryptionKey('')
                                  }}
                                  edge="end"
                                  size="small"
                                  sx={{ color: '#666666' }}
                                  title="Modifier la clé"
                                >
                                  <EditIcon />
                                </IconButton>
                              </InputAdornment>
                            ),
                          }}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              borderRadius: 1,
                              bgcolor: '#f8f9fa',
                              '& fieldset': {
                                borderColor: '#e5e7eb',
                              },
                              '&.Mui-disabled': {
                                bgcolor: '#f8f9fa',
                                color: '#333333',
                                WebkitTextFillColor: '#333333',
                              },
                            },
                          }}
                        />
                      </Box>
                    )}

                    {/* Edit Key */}
                    {editingEncryptionKey && (
                      <Box>
                        <Typography
                          variant="body2"
                          sx={{
                            color: '#666666',
                            fontSize: '0.75rem',
                            mb: 1,
                            fontWeight: 500,
                          }}
                        >
                          Nouvelle clé de chiffrement
                        </Typography>
                        <TextField
                          fullWidth
                          value={newEncryptionKey}
                          onChange={(e) => setNewEncryptionKey(e.target.value)}
                          type="password"
                          placeholder="Entrez votre nouvelle clé"
                          size="small"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <KeyIcon fontSize="small" sx={{ color: '#666666' }} />
                              </InputAdornment>
                            ),
                            endAdornment: (
                              <InputAdornment position="end">
                                <Button
                                  onClick={() => {
                                    setEditingEncryptionKey(false)
                                    setNewEncryptionKey('')
                                  }}
                                  size="small"
                                  sx={{ color: '#666666', mr: 1, textTransform: 'none' }}
                                >
                                  Annuler
                                </Button>
                                <IconButton
                                  onClick={handleSaveEncryptionKey}
                                  edge="end"
                                  size="small"
                                  disabled={!newEncryptionKey || newEncryptionKey.trim() === '' || savingEncryptionKey}
                                  sx={{ color: '#3b82f6' }}
                                >
                                  {savingEncryptionKey ? <CircularProgress size={20} /> : <SaveKeyIcon />}
                                </IconButton>
                              </InputAdornment>
                            ),
                          }}
                          sx={{
                            mb: 2,
                            '& .MuiOutlinedInput-root': {
                              borderRadius: 1,
                              bgcolor: '#ffffff',
                              '& fieldset': {
                                borderColor: '#e5e7eb',
                              },
                              '&:hover fieldset': {
                                borderColor: '#d1d5db',
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: '#3b82f6',
                              },
                            },
                          }}
                        />
                        <Typography
                          variant="body2"
                          sx={{
                            color: '#666666',
                            fontSize: '0.75rem',
                          }}
                        >
                          Entrez une nouvelle clé pour remplacer la clé actuelle. Les données seront re-chiffrées avec la nouvelle clé.
                        </Typography>
                      </Box>
                    )}

                  </Box>
                )}

                {/* Zone Dangereuse Tab */}
                {activeTab === 4 && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, pt: 3, maxWidth: 800 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem' }}>
                          Réinitialiser la base locale
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#666666', fontSize: '0.75rem' }}>
                          Supprime toutes les factures et l'historique local. Cette action est irréversible.
                        </Typography>
                      </Box>
                      <Button
                        variant="outlined"
                        onClick={() => setResetDbModalOpen(true)}
                        // startIcon={<WarningIcon />}
                        sx={{
                          textTransform: 'none',
                          fontWeight: 600,
                          color: '#ef4444',
                          borderColor: '#ef4444',
                          width: 220,
                          '&:hover': {
                            borderColor: '#dc2626',
                            bgcolor: '#fef2f2'
                          }
                        }}
                      >
                        Réinitialiser la base locale
                      </Button>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem' }}>
                          Réinitialiser la configuration
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#666666', fontSize: '0.75rem' }}>
                          Réinitialise tous les paramètres de l'application (ERP, API, etc.) à leurs valeurs par défaut.
                        </Typography>
                      </Box>
                      <Button
                        variant="outlined"
                        onClick={handleResetStore}
                        // startIcon={<RefreshIcon />}
                        sx={{
                          textTransform: 'none',
                          fontWeight: 600,
                          color: '#ef4444',
                          borderColor: '#ef4444',
                          width: 220,
                          '&:hover': {
                            borderColor: '#dc2626',
                            bgcolor: '#fef2f2'
                          }
                        }}
                      >
                        Réinitialiser la config
                      </Button>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#333333', fontSize: '0.875rem' }}>
                          Remettre le logiciel à zéro
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#666666', fontSize: '0.75rem' }}>
                          Supprime absolument tout (configs, DB, fichiers) et réinitialise l'application.
                        </Typography>
                      </Box>
                      <Button
                        variant="outlined"
                        onClick={() => setDangerModal({ open: true, type: 'factory-reset' })}
                        sx={{
                          textTransform: 'none',
                          fontWeight: 600,
                          color: '#ef4444',
                          borderColor: '#ef4444',
                          width: 220,
                          '&:hover': {
                            borderColor: '#dc2626',
                            bgcolor: '#fef2f2'
                          }
                        }}
                      >
                        Remise à zéro complète
                      </Button>
                    </Box>
                  </Box>
                )}
              </>
            )}
          </Box>

          {/* Actions globales (Enregistrer / Tester connexion / Éditer) - Visible sur tous les onglets sauf Sécurité et Zone dangereuse */}
          {!isLocked && activeTab !== 3 && activeTab !== 4 && (
            <Box
              sx={{
                borderTop: '1px solid #e5e7eb',
                px: 3,
                py: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                bgcolor: '#ffffff',
              }}
            >
              <Button
                variant="contained"
                startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
                onClick={() => handleOpenConfirm('save')}
                disabled={!editMode || saving}
                size="small"
                sx={{
                  textTransform: 'none',
                  borderRadius: 1,
                  bgcolor: '#3b82f6',
                  color: 'white',
                  px: 2.5,
                  py: 0.75,
                  fontSize: '0.875rem',
                  '&:hover': {
                    bgcolor: '#2563eb',
                  },
                  '&:disabled': {
                    bgcolor: '#e5e7eb',
                    color: '#9ca3af',
                  },
                }}
              >
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </Button>
              <FormControlLabel
                control={
                  <Switch
                    checked={editMode}
                    onChange={(e) => setEditMode(e.target.checked)}
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: '#3b82f6',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: '#3b82f6',
                      },
                    }}
                  />
                }
                label={
                  <Typography sx={{ fontSize: '0.875rem', color: '#666666', fontWeight: 500 }}>
                    Éditer
                  </Typography>
                }
              />
            </Box>
          )}

        </CardContent>
      </Card>

      {/* Import Modal */}
      <Dialog
        open={importModalOpen}
        onClose={() => {
          setImportModalOpen(false)
          setImportFilePath(null)
          setImportEncryptionKey('')
        }}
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
            borderBottom: '1px solid #e0f2fe',
            bgcolor: '#f0f9ff',
            py: 2
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <DownloadConfigIcon sx={{ color: '#0369a1', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#0369a1' }}>
              Importer la configuration
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#64748b', fontSize: '0.875rem', mb: 3 }}>
            Fichier sélectionné : <Box component="span" sx={{ fontWeight: 600, color: '#1e293b' }}>{importFilePath ? importFilePath.split(/[/\\]/).pop() : 'Aucun'}</Box>
          </DialogContentText>
          <TextField
            fullWidth
            label="Clé de chiffrement"
            type="password"
            value={importEncryptionKey}
            onChange={(e) => setImportEncryptionKey(e.target.value)}
            placeholder="Entrez la clé si le fichier est chiffré"
            size="small"
            disabled={importing}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <KeyIcon fontSize="small" sx={{ color: '#64748b' }} />
                </InputAdornment>
              ),
            }}
            sx={{
              mb: 2,
              '& .MuiOutlinedInput-root': {
                borderRadius: 1.5,
                bgcolor: '#ffffff',
              },
            }}
          />
          <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
            Le fichier de configuration est chiffré. Entrez la clé de chiffrement pour le décrypter.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button
            onClick={() => {
              setImportModalOpen(false)
              setImportFilePath(null)
              setImportEncryptionKey('')
            }}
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
            onClick={handleImportConfig}
            variant="contained"
            disabled={!importFilePath || !importEncryptionKey || importEncryptionKey.trim() === '' || importing}
            startIcon={importing ? <CircularProgress size={20} color="inherit" /> : <DownloadConfigIcon />}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              bgcolor: '#3b82f6',
              color: 'white',
              '&:hover': {
                bgcolor: '#2563eb',
              },
              '&:disabled': {
                bgcolor: '#e5e7eb',
                color: '#9ca3af',
              },
            }}
          >
            {importing ? 'Importation...' : 'Importer'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Danger Confirmation Modal */}
      <Dialog
        open={dangerModal.open}
        onClose={() => !performingDangerAction && setDangerModal({ open: false, type: null })}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle sx={{ borderBottom: '1px solid #fee2e2', bgcolor: '#fef2f2', py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <WarningIcon sx={{ color: '#ef4444' }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#b91c1c' }}>
              Confirmation requise
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#333333', fontWeight: 500, mb: 1 }}>
            Êtes-vous sûr de vouloir continuer ?
          </DialogContentText>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem' }}>
            {dangerModal.type === 'reset-db'
              ? 'Toutes les données de facturation locales seront définitivement supprimées. Cette opération ne peut pas être annulée.'
              : dangerModal.type === 'reset-config'
                ? 'Tous les paramètres de configuration (ERP, base de données, clé API) seront réinitialisés à leurs valeurs par défaut. Cette action est irréversible.'
                : 'Tous les paramètres de l\'application, la base de données locale et les fichiers téléchargés seront supprimés. Vous serez déconnecté et l\'application sera réinitialisée à son état initial.'
            }
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
          <Button
            onClick={() => setDangerModal({ open: false, type: null })}
            disabled={performingDangerAction}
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
            onClick={handlePerformDangerAction}
            variant="contained"
            disabled={performingDangerAction}
            startIcon={performingDangerAction ? <CircularProgress size={18} color="inherit" /> : null}
            sx={{
              textTransform: 'none',
              bgcolor: '#ef4444',
              color: 'white',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              '&:hover': {
                bgcolor: '#dc2626',
              },
              '&:disabled': {
                bgcolor: '#fca5a5',
                color: 'white',
              },
            }}
          >
            {performingDangerAction ? 'Opération en cours...' : 'Confirmer'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={schemaModal.open}
        onClose={() => setSchemaModal({ open: false })}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle sx={{ borderBottom: '1px solid #e0f2fe', bgcolor: '#f0f9ff', py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <StorageIcon sx={{ color: '#0369a1', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#0369a1' }}>
              Schéma SQL détecté
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <Typography variant="body2" sx={{ mb: 1, fontWeight: 500 }}>Table entête probable: {schemaModal.header || '-'}</Typography>
          <Typography variant="body2" sx={{ mb: 2, fontWeight: 500 }}>Table lignes probable: {schemaModal.lines || '-'}</Typography>

          <Divider sx={{ my: 2 }} />

          <Typography variant="subtitle2" sx={{ mb: 1, color: '#0369a1', fontWeight: 600 }}>Champs de liaison possibles (entête → lignes):</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {(schemaModal.relationCandidates || []).slice(0, 30).map((t) => (
              <Chip key={t} label={t} size="small" variant="outlined" sx={{ borderColor: '#bae6fd', color: '#0369a1' }} />
            ))}
            {(schemaModal.relationCandidates || []).length === 0 && <Chip label="Aucun trouvé" size="small" variant="outlined" />}
          </Box>

          <Typography variant="subtitle2" sx={{ mb: 1, color: '#0369a1', fontWeight: 600 }}>Champs entête:</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {(schemaModal.headerColumns || []).slice(0, 80).map((c) => (
              <Chip key={c.name} label={`${c.name} (${c.dataType})`} size="small" variant="outlined" />
            ))}
          </Box>

          <Typography variant="subtitle2" sx={{ mb: 1, color: '#0369a1', fontWeight: 600 }}>Champs lignes:</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {(schemaModal.lineColumns || []).slice(0, 80).map((c) => (
              <Chip key={c.name} label={`${c.name} (${c.dataType})`} size="small" variant="outlined" />
            ))}
          </Box>

          <Typography variant="subtitle2" sx={{ mb: 1, color: '#0369a1', fontWeight: 600 }}>Tables candidates:</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {(schemaModal.tables || []).slice(0, 50).map((t) => (
              <Chip key={t} label={t} size="small" variant="outlined" />
            ))}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1 }}>
          <Button
            onClick={() => setSchemaModal({ open: false })}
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
            Fermer
          </Button>
        </DialogActions>
      </Dialog>

      {/* Required Config Modal */}
      <Dialog
        open={requiredConfigModal.open}
        onClose={() => setRequiredConfigModal({ open: false, missing: [], erpName: '' })}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle sx={{ borderBottom: '1px solid #ffedd5', bgcolor: '#fff7ed', py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <InfoIcon sx={{ color: '#d97706', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#9a3412' }}>
              Configuration requise
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#333333', fontWeight: 500, mb: 1 }}>
            Paramètres manquants
          </DialogContentText>
          <DialogContentText sx={{ mb: 2, color: '#666666', fontSize: '0.875rem' }}>
            Complétez les paramètres obligatoires pour {requiredConfigModal.erpName}:
          </DialogContentText>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {requiredConfigModal.missing.map((label) => (
              <Chip key={label} label={label} variant="outlined" size="small" sx={{ borderColor: '#fed7aa', color: '#9a3412', bgcolor: '#fffaf5' }} />
            ))}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
          <Button
            onClick={() => setRequiredConfigModal({ open: false, missing: [], erpName: '' })}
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
            Fermer
          </Button>
          <Button
            variant="contained"
            onClick={() => { setRequiredConfigModal({ open: false, missing: [], erpName: '' }); setActiveTab(1) }}
            sx={{
              textTransform: 'none',
              bgcolor: '#3b82f6',
              color: 'white',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              '&:hover': { bgcolor: '#2563eb' }
            }}
          >
            Aller à Base de données
          </Button>
        </DialogActions>
      </Dialog>

      {/* Export Modal */}
      <Dialog
        open={exportModalOpen}
        onClose={() => {
          setExportModalOpen(false)
          setExportEncryptionKey('')
        }}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle sx={{ borderBottom: '1px solid #e0f2fe', bgcolor: '#f0f9ff', py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <UploadIcon sx={{ color: '#0369a1', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#0369a1' }}>
              Exporter la configuration
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#333333', fontWeight: 500, mb: 1 }}>
            Sécuriser l'exportation
          </DialogContentText>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem', mb: 3 }}>
            Entrez une clé de chiffrement pour sécuriser votre fichier de configuration.
          </DialogContentText>
          <TextField
            fullWidth
            label="Clé de chiffrement"
            type="password"
            value={exportEncryptionKey}
            onChange={(e) => setExportEncryptionKey(e.target.value)}
            placeholder="Entrez la clé de chiffrement"
            size="small"
            disabled={exporting}
            required
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <KeyIcon fontSize="small" sx={{ color: '#666666' }} />
                </InputAdornment>
              ),
            }}
            sx={{
              mb: 2,
              '& .MuiOutlinedInput-root': {
                borderRadius: 1,
                bgcolor: '#ffffff',
                '& fieldset': {
                  borderColor: '#e5e7eb',
                },
                '&:hover fieldset': {
                  borderColor: '#d1d5db',
                },
                '&.Mui-focused fieldset': {
                  borderColor: '#3b82f6',
                },
              },
            }}
          />
          <DialogContentText sx={{ color: '#666666', fontSize: '0.75rem' }}>
            Conservez cette clé en lieu sûr. Vous en aurez besoin pour importer ce fichier.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
          <Button
            onClick={() => {
              setExportModalOpen(false)
              setExportEncryptionKey('')
            }}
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
            onClick={handleConfirmExport}
            variant="contained"
            disabled={!exportEncryptionKey || exportEncryptionKey.trim() === '' || exporting}
            startIcon={exporting ? <CircularProgress size={20} color="inherit" /> : <UploadIcon />}
            sx={{
              textTransform: 'none',
              bgcolor: '#3b82f6',
              color: 'white',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              '&:hover': {
                bgcolor: '#2563eb',
              },
              '&:disabled': {
                bgcolor: '#e5e7eb',
                color: '#9ca3af',
              },
            }}
          >
            {exporting ? 'Exportation...' : 'Exporter'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={resetDbModalOpen}
        onClose={() => setResetDbModalOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          },
        }}
      >
        <DialogTitle sx={{ borderBottom: '1px solid #fee2e2', bgcolor: '#fef2f2', py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <WarningIcon sx={{ color: '#ef4444', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#b91c1c' }}>
              Réinitialiser la base locale
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#333333', fontWeight: 500, mb: 1 }}>
            Confirmation requise
          </DialogContentText>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem', mb: 3 }}>
            Cette action va vider la base de données locale. Cette opération est irréversible.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
          <Button
            onClick={() => setResetDbModalOpen(false)}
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
            onClick={handleConfirmResetDb}
            variant="contained"
            startIcon={clearingDb ? <CircularProgress size={20} color="inherit" /> : <RefreshIcon />}
            disabled={clearingDb}
            sx={{
              textTransform: 'none',
              bgcolor: '#ef4444',
              color: 'white',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              '&:hover': { bgcolor: '#dc2626' },
              '&:disabled': { bgcolor: '#fca5a5', color: 'white' }
            }}
          >
            {clearingDb ? 'Réinitialisation...' : 'Confirmer'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Confirm modals */}
      <Dialog
        open={confirmModal.open && confirmModal.action === 'save'}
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
        <DialogTitle sx={{ borderBottom: '1px solid #e0f2fe', bgcolor: '#f0f9ff', py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <InfoIcon sx={{ color: '#0369a1', fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#0369a1' }}>
              Enregistrer la configuration
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <DialogContentText sx={{ color: '#333333', fontWeight: 500, mb: 1 }}>
            Confirmer l'enregistrement
          </DialogContentText>
          <DialogContentText sx={{ color: '#666666', fontSize: '0.875rem' }}>
            Êtes-vous sûr de vouloir enregistrer ces paramètres ?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1, gap: 1 }}>
          <Button
            onClick={handleCloseConfirm}
            disabled={saving}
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
            disabled={saving}
            sx={{
              textTransform: 'none',
              bgcolor: '#3b82f6',
              color: 'white',
              fontWeight: 600,
              borderRadius: 1.5,
              px: 3,
              '&:hover': {
                bgcolor: '#2563eb',
              },
              '&:disabled': {
                bgcolor: '#e5e7eb',
                color: '#9ca3af',
              },
            }}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
          >
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </Button>
        </DialogActions>
      </Dialog>

    </Box>
  )
}
