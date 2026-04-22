import { createSecureStore, enableEncryption, exportEncryptionKey, isEncryptionEnabled, changeEncryptionKey, resetStore, setDeviceUid, getDeviceUid } from './secure-store'
import { app, ipcMain, dialog } from 'electron'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import { ERPClientFactory } from './erp/factory'
import { ERPMapper } from './erp/mapper'
import { createWindow } from './helpers'
import { ERPConfig } from './erp/types'
import Store from 'electron-store'
import serve from 'electron-serve'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import os from 'os'

const isProd = app.isPackaged

function formatError(err: any): string {
  try {
    if (!err) return 'Unknown error'
    const name = (err as any)?.name
    if (name === 'AggregateError' && Array.isArray((err as any).errors)) {
      const msgs = ((err as any).errors || []).map((e: any) => (e && e.message) ? e.message : String(e)).filter(Boolean)
      return msgs.join(' | ') || 'AggregateError'
    }
    const msg = (err as any)?.message || String(err)
    const code = (err as any)?.code
    const detail = (err as any)?.detail
    const extra = [code, detail].filter(Boolean).join(' ')
    return extra ? `${msg} (${extra})` : msg
  } catch {
    try { return (err as any)?.message || String(err) } catch { return 'Unknown error' }
  }
}

function getPostgresCreds(erpCfg: ERPConfig, connector: any): { host?: string, port: number, user?: string, password?: string, database?: string } {
  const host = (erpCfg.connection as any)?.host
  const port = 5432
  const user = connector.externalConnectionUser || process.env.FNE_PG_USER || (erpCfg.connection as any)?.user
  const password = connector.externalConnectionPassword || process.env.FNE_PG_PASSWORD || (erpCfg.connection as any)?.password
  const database = connector.externalDatabase || 'fne_central'
  return { host, port, user, password, database }
}

async function connectPg(pg: any, creds: { host?: string, port: number, user?: string, password?: string, database?: string }) {
  const { host, port, user, password, database } = creds
  const attempts: Array<{ host?: string, port: number, user?: string, password?: string, database?: string }> = []
  attempts.push({ host, port, user, password, database })
  if (user && user.toLowerCase() === 'admin') {
    attempts.push({ host, port, user: 'postgres', password, database })
    attempts.push({ host, port, user: 'postgres', password: undefined, database })
    attempts.push({ host, port, user: 'odoo', password, database })
    attempts.push({ host, port, user: 'odoo', password: undefined, database })
  }
  let lastErr: any = null
  for (const a of attempts) {
    try {
      const client = new pg.Client(a)
      await client.connect()
      return client
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr
}

if (isProd) {
  serve({ directory: 'app' })
} else {
  app.setPath('userData', `${app.getPath('userData')} (development)`)
}

; (async () => {
  await app.whenReady()

  const isMac = process.platform === 'darwin'

  const mainWindow = createWindow('main', {
    width: 1200,
    height: 800,
    show: false,
    fullscreen: isMac,
    resizable: !isMac,
    movable: !isMac,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      devTools: !isProd,
    },
  })

  if (!isMac) {
    mainWindow.maximize()
  }
  
  mainWindow.show()

  // Auto-updater configuration
  log.transports.file.level = 'info'
  autoUpdater.logger = log
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  log.info('App starting...')

  if (isProd) {
    autoUpdater.checkForUpdatesAndNotify()
  } else {
    // Simulate update detection in development
    setTimeout(() => {
      log.info('Simulating update available in dev mode...')
      mainWindow.webContents.send('update-available', {
        version: '1.1.0',
        releaseNotes: 'Ceci est une mise à jour simulée pour le développement.',
      })
    }, 10000) // Trigger after 10 seconds
  }

  autoUpdater.on('checking-for-update', () => {
    log.info('Checking for update...')
  })

  autoUpdater.on('update-available', (info) => {
    log.info('Update available.', info)
    mainWindow.webContents.send('update-available', info)
  })

  autoUpdater.on('update-not-available', (info) => {
    log.info('Update not available.', info)
  })

  autoUpdater.on('error', (err) => {
    log.error('Error in auto-updater: ', err)
    mainWindow.webContents.send('update-error', err.message)
  })

  autoUpdater.on('download-progress', (progressObj) => {
    let log_message = "Download speed: " + progressObj.bytesPerSecond
    log_message = log_message + ' - Downloaded ' + progressObj.percent + '%'
    log_message = log_message + ' (' + progressObj.transferred + "/" + progressObj.total + ')'
    log.info(log_message)
    mainWindow.webContents.send('update-download-progress', progressObj)
  })

  autoUpdater.on('update-downloaded', (info) => {
    log.info('Update downloaded', info)
    mainWindow.webContents.send('update-downloaded')
  })

  ipcMain.handle('install-update', () => {
    log.info('Manual install requested')
    if (isProd) {
      autoUpdater.quitAndInstall(false, true)
    } else {
      log.info('Simulating quit and install in dev mode...')
      app.relaunch()
      app.exit()
    }
  })

  ipcMain.handle('start-update', () => {
    log.info('Manual update start requested')
    if (isProd) {
      autoUpdater.downloadUpdate()
    } else {
      // Simulate download progress in development
      let percent = 0
      const interval = setInterval(() => {
        percent += 10
        mainWindow.webContents.send('update-download-progress', {
          percent,
          bytesPerSecond: 1024 * 1024,
          transferred: percent * 1024,
          total: 100 * 1024
        })
        
        if (percent >= 100) {
          clearInterval(interval)
          setTimeout(() => {
            mainWindow.webContents.send('update-downloaded', { version: '1.1.0' })
            log.info('Simulated update download complete')
          }, 1000)
        }
      }, 500)
    }
  })

  try {
    initDB()
  } catch (e) {
    console.error('Failed to initialize SQLite DB', e)
  }

  if (isProd) {
    await mainWindow.loadURL('app://./')
  } else {
    const port = process.argv[2]
    await mainWindow.loadURL(`http://localhost:${port}/`)
    mainWindow.webContents.openDevTools()
  }

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (isProd) {
      const key = String(input.key || '')
      const lower = key.toLowerCase()
      const isReload = (lower === 'r' && (input.meta || input.control)) || key === 'F5'
      const isDevtools = ((lower === 'i' && (input.meta || input.control) && input.shift) || key === 'F12')
      if (isReload || isDevtools) {
        event.preventDefault()
      }
    }
  })

  const ensureDir = (p: string) => {
    try {
      if (!fs.existsSync(p)) {
        fs.mkdirSync(p, { recursive: true })
      }
    } catch {}
  }

  const getUniqueSavePath = (dir: string, filename: string) => {
    let base = path.join(dir, filename)
    if (!fs.existsSync(base)) return base
    const ext = path.extname(filename)
    const name = path.basename(filename, ext)
    let i = 1
    while (true) {
      const candidate = path.join(dir, `${name} (${i})${ext}`)
      if (!fs.existsSync(candidate)) return candidate
      i++
    }
  }

  const targetDir = path.join(app.getPath('documents'), 'FNE', 'FACTURES')
  ensureDir(targetDir)

  const sanitizeName = (s: string) => {
    const r = s.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').replace(/\s+/g, ' ').trim()
    return r.length > 120 ? r.slice(0, 120) : r
  }

  const downloadCtx = new Map<number, { filename?: string; subdir?: string; docId?: number }>()

  ipcMain.on('set-download-context', (evt, ctx: { filename?: string; subdir?: string; docId?: number }) => {
    downloadCtx.set(evt.sender.id, ctx || {})
  })

  mainWindow.webContents.session.on('will-download', (_event, item, webContents) => {
    const mime = String((item as any).getMimeType?.() || '')
    const filename = String((item as any).getFilename?.() || 'document')
    const isPdf = mime.toLowerCase() === 'application/pdf' || path.extname(filename).toLowerCase() === '.pdf'
    if (!isPdf) return
    const ctx = downloadCtx.get(webContents.id) || {}
    const baseName = sanitizeName(String(ctx.filename || path.basename(filename, path.extname(filename)) || 'facture'))
    const finalName = baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`
    const dir = ctx.subdir ? path.join(targetDir, sanitizeName(ctx.subdir)) : targetDir
    ensureDir(dir)
    const savePath = getUniqueSavePath(dir, finalName)
    ;(item as any).setSavePath?.(savePath)
    item.once('done', (_e: any, state: any) => {
      try {
        webContents.send('download-saved', { ok: state === 'completed', path: savePath, state, id: ctx.docId || null })
        if (state === 'completed' && ctx.docId) {
          performUpdateRecord(ctx.docId, { file_path: savePath }).catch(err => {
            console.error('performUpdateRecord error in will-download', err)
          })
        }
      } catch {}
      try { downloadCtx.delete(webContents.id) } catch {}
    })
})

ipcMain.handle('clear-external-db', async () => {
  try {
    const cfg = await getConfig()
    const erpCfg = cfg as ERPConfig
    if (erpCfg && (erpCfg as any).connectorId) {
      const connector = await ERPClientFactory.loadConnector(erpCfg.connectorId)
      if (connector.externalConnectionType === 'mssql') {
        try {
          const sql = eval('require')('mssql')
          const server = (erpCfg.connection as any)?.server
          const user = (erpCfg.connection as any)?.user
          const password = (erpCfg.connection as any)?.password
          const database = connector.externalDatabase || 'FNE_CENTRAL'
          await ensureExternalDbProvisioned(erpCfg)
          const pool = await new sql.ConnectionPool({
            server,
            database,
            user,
            password,
            options: { trustServerCertificate: true }
          }).connect()
          const req = new sql.Request(pool)
          try {
            await req.query("TRUNCATE TABLE facture")
          } catch {
            await req.query("DELETE FROM facture")
          }
          try { pool.close() } catch {}
          return { ok: true }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      } else if (connector.externalConnectionType === 'postgres') {
        try {
          const pg = eval('require')('pg')
          const { host, port, user, password, database } = getPostgresCreds(erpCfg, connector)
          await ensureExternalDbProvisioned(erpCfg)
          const client = await connectPg(pg, { host, port, user, password, database })
          try {
            await client.query('TRUNCATE TABLE facture')
          } catch {
            await client.query('DELETE FROM facture')
          }
          await client.end().catch(() => {})
          return { ok: true }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      }
    }
    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: formatError(err) }
  }
})

  ipcMain.handle('file-exists', async (_evt, p: string) => {
    try { return !!(p && fs.existsSync(p)) } catch { return false }
  })

  ipcMain.handle('read-file-as-data-url', async (_evt, p: string) => {
    try {
      if (!p || !fs.existsSync(p)) return { ok: false, error: 'Fichier introuvable' }
      const buf = fs.readFileSync(p)
      const base64 = buf.toString('base64')
      const ext = path.extname(p).toLowerCase()
      const mime = ext === '.pdf' ? 'application/pdf' : 'application/octet-stream'
      return { ok: true, url: `data:${mime};base64,${base64}` }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('get-mac-address', async () => {
    try {
      const ifaces = os.networkInterfaces()
      let mac = ''
      for (const k of Object.keys(ifaces)) {
        const list = ifaces[k] || []
        for (const i of list) {
          if (i && !i.internal && i.mac && i.mac !== '00:00:00:00:00:00') {
            mac = i.mac
            break
          }
        }
        if (mac) break
      }
      return { ok: !!mac, mac }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('set-device-uid', async (_evt, uid: string) => {
    try {
      const res = await setDeviceUid(uid)
      return res
    } catch (err: any) {
      return { ok: false, message: err?.message || String(err) }
    }
  })

  ipcMain.handle('get-device-uid', async () => {
    try {
      const res = await getDeviceUid()
      return res
    } catch (err: any) {
      return { ok: false, message: err?.message || String(err) }
    }
  })

  ipcMain.handle('get-workstations', async () => {
    try {
      const store = await ensureStore()
      const list = (store.get('workstations') as any[]) || []
      const limit = Number(store.get('workstationLimit') ?? 1)
      return { ok: true, data: list, limit }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('ensure-current-workstation', async (_evt, { mac }: { mac?: string | null }) => {
    try {
      let currentMac = mac || ''
      if (!currentMac) {
        const ifaces = os.networkInterfaces()
        for (const k of Object.keys(ifaces)) {
          const list = ifaces[k] || []
          for (const i of list) {
            if (i && !i.internal && i.mac && i.mac !== '00:00:00:00:00:00') {
              currentMac = i.mac
              break
            }
          }
          if (currentMac) break
        }
      }
      const store = await ensureStore()
      const list = ((store.get('workstations') as any[]) || []).slice()
      const exists = list.find((w) => w.mac && currentMac && String(w.mac).toLowerCase() === String(currentMac).toLowerCase())
      if (!exists) {
        if (list.length === 0) {
          const now = new Date().toISOString()
          list.push({
            id: `ws_${Date.now()}`,
            mac: currentMac || null,
            firstName: '',
            lastName: '',
            principal: true,
            passwordHash: null,
            createdAt: now,
            updatedAt: now,
          })
          store.set('workstations', list)
        }
      }
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('add-workstation', async (_evt, { requesterMac, payload }: { requesterMac?: string | null, payload: { firstName: string, lastName: string, password: string } }) => {
    try {
      const store = await ensureStore()
      const limit = Number(store.get('workstationLimit') ?? 1)
      const list = ((store.get('workstations') as any[]) || []).slice()
      const requester = list.find((w) => w.mac && requesterMac && String(w.mac).toLowerCase() === String(requesterMac).toLowerCase())
      const isPrincipal = !!requester?.principal
      if (!isPrincipal) return { ok: false, error: 'Action réservée au poste principal' }
      if (list.length >= limit) return { ok: false, error: 'Limite de postes atteinte' }
      const pwd = String(payload?.password || '')
      const hash = pwd ? crypto.createHash('sha256').update(pwd).digest('hex') : null
      const now = new Date().toISOString()
      list.push({
        id: `ws_${Date.now()}`,
        mac: null,
        firstName: String(payload?.firstName || ''),
        lastName: String(payload?.lastName || ''),
        principal: false,
        passwordHash: hash,
        createdAt: now,
        updatedAt: now,
      })
      store.set('workstations', list)
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('update-workstation', async (_evt, { mac, requesterMac, fields }: { mac?: string | null, requesterMac?: string | null, fields: any }) => {
    try {
      const store = await ensureStore()
      const list = ((store.get('workstations') as any[]) || []).slice()
      const targetIdx = list.findIndex((w) => w.mac && mac && String(w.mac).toLowerCase() === String(mac).toLowerCase())
      if (targetIdx < 0) return { ok: false, error: 'Poste introuvable' }
      const isSelf = mac && requesterMac && String(mac).toLowerCase() === String(requesterMac).toLowerCase()
      if (!isSelf) return { ok: false, error: 'Modification réservée au poste courant' }
      const now = new Date().toISOString()
      const updated = { ...list[targetIdx] }
      if (fields.firstName !== undefined) updated.firstName = String(fields.firstName || '')
      if (fields.lastName !== undefined) updated.lastName = String(fields.lastName || '')
      if (fields.password) {
        const hash = crypto.createHash('sha256').update(String(fields.password)).digest('hex')
        updated.passwordHash = hash
      }
      updated.updatedAt = now
      list[targetIdx] = updated
      store.set('workstations', list)
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('delete-workstation', async (_evt, { mac, requesterMac }: { mac?: string | null, requesterMac?: string | null }) => {
    try {
      const store = await ensureStore()
      const list = ((store.get('workstations') as any[]) || []).slice()
      const requester = list.find((w) => w.mac && requesterMac && String(w.mac).toLowerCase() === String(requesterMac).toLowerCase())
      const isPrincipal = !!requester?.principal
      if (!isPrincipal) return { ok: false, error: 'Action réservée au poste principal' }
      const idx = list.findIndex((w) => w.mac && mac && String(w.mac).toLowerCase() === String(mac).toLowerCase())
      if (idx < 0) return { ok: false, error: 'Poste introuvable' }
      if (list[idx].principal) return { ok: false, error: 'Impossible de supprimer le poste principal' }
      list.splice(idx, 1)
      store.set('workstations', list)
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  // leave window open and navigation behavior as before
})()

app.on('window-all-closed', () => {
  app.quit()
})

ipcMain.on('message', async (event, arg) => {
  event.reply('message', `${arg} World!`)
})


let cfgStore: Store | null = null

async function ensureStore() {
  if (!cfgStore) {
    try {
      const secure = await createSecureStore()
      try {
        void secure.get('config')
        cfgStore = secure
      } catch (err) {
        console.error('secure store read failed, falling back to plain Store', err)
        try {
          cfgStore = new Store({ name: 'odoo-config-plain' })
        } catch (e) {
          console.error('plain store init failed', e)
          cfgStore = new Store({ name: 'odoo-config-plain' })
        }
      }
    } catch (err) {
      console.error('createSecureStore failed, falling back to plain Store', err)
      try {
        cfgStore = new Store({ name: 'odoo-config-plain' })
      } catch (e) {
        console.error('plain store init failed', e)
        cfgStore = new Store({ name: 'odoo-config-plain' })
      }
    }
  }
  return cfgStore
}

async function ensureExternalDbProvisioned(erpCfg: ERPConfig): Promise<void> {
  const connector = await ERPClientFactory.loadConnector(erpCfg.connectorId)
  if (connector.externalConnectionType === 'mssql') {
    const sql = eval('require')('mssql')
    const server = (erpCfg.connection as any)?.server
    const user = (erpCfg.connection as any)?.user
    const password = (erpCfg.connection as any)?.password
    const dbName = connector.externalDatabase || 'FNE_CENTRAL'
    if (server && user && password && dbName) {
      const poolMaster = await new sql.ConnectionPool({
        server,
        database: 'master',
        user,
        password,
        options: { trustServerCertificate: true }
      }).connect()
      const reqMaster = new sql.Request(poolMaster)
      await reqMaster.query(`
        IF DB_ID('${dbName.replace(/'/g, "''")}') IS NULL
        BEGIN
          EXEC('CREATE DATABASE [${dbName.replace(/]/g, "]]")}]')
        END
      `)
      try { poolMaster.close() } catch {}
      const poolExt = await new sql.ConnectionPool({
        server,
        database: dbName,
        user,
        password,
        options: { trustServerCertificate: true }
      }).connect()
      const reqExt = new sql.Request(poolExt)
      await reqExt.query(`
        IF OBJECT_ID('dbo.facture', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.facture (
            id INT PRIMARY KEY,
            reference NVARCHAR(255) NULL,
            invoice_json NVARCHAR(MAX) NOT NULL,
            etat_certif INT DEFAULT 0,
            date_certif NVARCHAR(255) NULL,
            token NVARCHAR(255) NULL,
            file_path NVARCHAR(MAX) NULL,
            workstation_id INT NULL,
            created_at DATETIME DEFAULT GETDATE(),
            updated_at DATETIME DEFAULT GETDATE()
          );
        END
        ELSE
        BEGIN
            IF COL_LENGTH('dbo.facture', 'workstation_id') IS NULL
            BEGIN
                ALTER TABLE dbo.facture ADD workstation_id INT NULL;
            END
        END
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_facture_reference' AND object_id = OBJECT_ID('dbo.facture'))
        BEGIN
          CREATE INDEX idx_facture_reference ON dbo.facture(reference);
        END
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_facture_certif' AND object_id = OBJECT_ID('dbo.facture'))
        BEGIN
          CREATE INDEX idx_facture_certif ON dbo.facture(etat_certif);
        END
      `)
      try { poolExt.close() } catch {}
    }
  } else if (connector.externalConnectionType === 'postgres') {
    const pg = eval('require')('pg')
    const { host, port, user, password, database: dbName } = getPostgresCreds(erpCfg, connector)
    if (host && user && dbName) {
      const clientMaster = await connectPg(pg, { host, port, user, password, database: 'postgres' })
      const existsRes = await clientMaster.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
      if (!(existsRes && existsRes.rowCount > 0)) {
        await clientMaster.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`)
      }
      await clientMaster.end().catch(() => {})
      const clientExt = await connectPg(pg, { host, port, user, password, database: dbName })
      await clientExt.query(`
        CREATE TABLE IF NOT EXISTS facture (
          id INTEGER PRIMARY KEY,
          reference TEXT NULL,
          invoice_json TEXT NOT NULL,
          etat_certif INTEGER DEFAULT 0,
          date_certif TEXT NULL,
          token TEXT NULL,
          file_path TEXT NULL,
          workstation_id INTEGER NULL,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );
      `)
      try {
        await clientExt.query(`ALTER TABLE facture ADD COLUMN workstation_id INTEGER NULL`)
      } catch {}
      await clientExt.query(`CREATE INDEX IF NOT EXISTS idx_facture_reference ON facture(reference);`)
      await clientExt.query(`CREATE INDEX IF NOT EXISTS idx_facture_certif ON facture(etat_certif);`)
      await clientExt.end().catch(() => {})
    }
  }
}

async function getConfig(): Promise<ERPConfig | Record<string, any>> {
  const store = await ensureStore()
  let stored: Record<string, any> = {}
  try {
    stored = (store.get('config') as Record<string, any>) || {}
  } catch (err) {
    try {
      const plain = new Store({ name: 'odoo-config-plain' })
      stored = (plain.get('config') as Record<string, any>) || {}
      cfgStore = plain
    } catch { }
  }

  // Si la config a déjà la nouvelle structure (erpType, erpVersion, etc.)
  if (stored.erpType && stored.erpVersion && stored.connectorId) {
    return stored as ERPConfig
  }

  // Sinon, retourner l'ancienne structure pour compatibilité
  const defaults = {
    host: '',
    port: 0,
    db: '',
    user: '',
    password: '',
    apiKey: '',
    pointOfSale: 'Caisse 1',
    establishment: 'FNE',
    commercialMessage: null,
    footer: null,
    model: '',
    fields: [],
  }
  return Object.assign({}, defaults, stored)
}

ipcMain.handle('get-config', async () => {
  return await getConfig()
})

ipcMain.handle('save-config', async (_evt, cfg) => {
  const store = await ensureStore()
  store.set('config', cfg)
  try {
    const erpCfg = cfg as ERPConfig
    if (erpCfg && (erpCfg as any).connectorId) {
      await ensureExternalDbProvisioned(erpCfg)
    }
  } catch {}
  return { ok: true }
})

ipcMain.handle('enable-encryption', async () => {
  const res = await enableEncryption()
  // reset in-memory store so future calls use encrypted store
  cfgStore = null
  return res
})

ipcMain.handle('export-encryption-key', async () => {
  return await exportEncryptionKey()
})

ipcMain.handle('is-encryption-enabled', async () => {
  return await isEncryptionEnabled()
})


ipcMain.handle('change-encryption-key', async (_evt, newKey: string) => {
  const res = await changeEncryptionKey(newKey)
  // reset in-memory store so future calls use new key
  cfgStore = null
  return res
})

ipcMain.handle('reset-store', async () => {
  const res = await resetStore()
  // reset in-memory store
  cfgStore = null
  return res
})

ipcMain.handle('export-config', async (_evt, { encryptionKey }) => {
  try {
    const cfg = await getConfig()
    const result = await dialog.showSaveDialog({
      title: 'Exporter la configuration',
      defaultPath: 'fne-config.enc',
      filters: [
        { name: 'Encrypted Files', extensions: ['enc'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })

    if (result.canceled || !result.filePath) {
      return { ok: false, message: 'Export annulé' }
    }

    if (!encryptionKey || encryptionKey.trim() === '') {
      return { ok: false, message: 'Clé de chiffrement requise' }
    }

    // Encrypt the configuration
    const algorithm = 'aes-256-gcm'
    const iv = crypto.randomBytes(16)
    const key = crypto.scryptSync(encryptionKey, 'salt', 32)
    const cipher = crypto.createCipheriv(algorithm, key, iv)

    const plaintext = JSON.stringify(cfg, null, 2)
    let encrypted = cipher.update(plaintext, 'utf8', 'hex')
    encrypted += cipher.final('hex')
    const authTag = cipher.getAuthTag()

    // Save encrypted data with IV and authTag
    const encryptedData = {
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      encrypted: encrypted,
    }

    fs.writeFileSync(result.filePath, JSON.stringify(encryptedData, null, 2), 'utf8')
    return { ok: true, filePath: result.filePath }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
})

ipcMain.handle('import-config', async (_evt, { filePath, encryptionKey }) => {
  try {
    if (!fs.existsSync(filePath)) {
      return { ok: false, message: 'Fichier introuvable' }
    }

    if (!encryptionKey || encryptionKey.trim() === '') {
      return { ok: false, message: 'Clé de chiffrement requise' }
    }

    let encryptedData: any
    try {
      const fileContent = fs.readFileSync(filePath, 'utf8')
      encryptedData = JSON.parse(fileContent)
    } catch (err) {
      return { ok: false, message: 'Format de fichier invalide' }
    }

    // Check if file has encrypted format
    if (!encryptedData.iv || !encryptedData.authTag || !encryptedData.encrypted) {
      return { ok: false, message: 'Format de fichier invalide. Le fichier doit être chiffré.' }
    }

    // Decrypt the configuration
    try {
      const algorithm = 'aes-256-gcm'
      const iv = Buffer.from(encryptedData.iv, 'hex')
      const authTag = Buffer.from(encryptedData.authTag, 'hex')
      const key = crypto.scryptSync(encryptionKey, 'salt', 32)
      const decipher = crypto.createDecipheriv(algorithm, key, iv)
      decipher.setAuthTag(authTag)

      let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8')
      decrypted += decipher.final('utf8')

      const importedData = JSON.parse(decrypted)

      // Save imported config
      const store = await ensureStore()
      store.set('config', importedData)

      // Reset in-memory store to reload new config
      cfgStore = null

      return { ok: true, data: importedData }
    } catch (err: any) {
      if (err.message && err.message.includes('Unsupported state')) {
        return { ok: false, message: 'Clé de chiffrement incorrecte' }
      }
      return { ok: false, message: `Erreur de déchiffrement: ${err?.message || String(err)}` }
    }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
})

ipcMain.handle('select-import-file', async () => {
  try {
    const result = await dialog.showOpenDialog({
      title: 'Importer la configuration',
      filters: [
        { name: 'Encrypted Files', extensions: ['enc'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    })

    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { ok: false, message: 'Import annulé' }
    }

    return { ok: true, filePath: result.filePaths[0] }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
})

ipcMain.handle('fetch-records', async () => {
  try {
    const cfg = await getConfig()
    const erpCfg = cfg as ERPConfig
    if (erpCfg && (erpCfg as any).connectorId) {
      ERPClientFactory.clearCache()
      const connector = await ERPClientFactory.loadConnector(erpCfg.connectorId)
      if (connector.externalConnectionType === 'mssql') {
        try {
          const sql = eval('require')('mssql')
          const server = (erpCfg.connection as any)?.server
          const user = (erpCfg.connection as any)?.user
          const password = (erpCfg.connection as any)?.password
          const database = connector.externalDatabase || 'FNE_CENTRAL'
          await ensureExternalDbProvisioned(erpCfg)
          const pool = await new sql.ConnectionPool({
            server,
            database,
            user,
            password,
            options: { trustServerCertificate: true }
          }).connect()
          const req = new sql.Request(pool)
          const res = await req.query("SELECT id, reference, invoice_json, etat_certif, date_certif, token, file_path, workstation_id FROM facture ORDER BY id DESC")
          const rows = Array.isArray(res?.recordset) ? res.recordset : []
          const mapped = rows.map((r: any) => {
            let invoice: Record<string, any> = {}
            try { invoice = JSON.parse(r.invoice_json || '{}') } catch {}
            const certifiedState = r.etat_certif ? 'certified' : 'not_certified'
            return {
              ...invoice,
              id: r.id,
              reference: r.reference || invoice.reference || '-',
              certifiedState,
              certifiedDate: r.date_certif || null,
              token: r.token || invoice.token || null,
              filePath: r.file_path || null,
              workstation_id: r.workstation_id || null,
            }
          })
          try { pool.close() } catch {}
          return { ok: true, data: mapped }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      } else if (connector.externalConnectionType === 'postgres') {
        try {
          const pg = eval('require')('pg')
          const { host, port, user, password, database } = getPostgresCreds(erpCfg, connector)
          await ensureExternalDbProvisioned(erpCfg)
          const client = await connectPg(pg, { host, port, user, password, database })
          const res = await client.query('SELECT id, reference, invoice_json, etat_certif, date_certif, token, file_path, workstation_id, created_at FROM facture ORDER BY id DESC')
          const rows = Array.isArray(res?.rows) ? res.rows : []
          const mapped = rows.map((r: any) => {
            let invoice: Record<string, any> = {}
            try { invoice = JSON.parse(r.invoice_json || '{}') } catch {}
            const certifiedState = r.etat_certif ? 'certified' : 'not_certified'
            return {
              ...invoice,
              id: r.id,
              reference: r.reference || invoice.reference || '-',
              certifiedState,
              certifiedDate: r.date_certif || null,
              token: r.token || invoice.token || null,
              filePath: r.file_path || null,
              workstation_id: r.workstation_id || null,
              addedToDbDate: r.created_at || null,
            }
          })
          await client.end().catch(() => {})
          return { ok: true, data: mapped }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      }
    }
    const data = fetchAllInvoices()
    return { ok: true, data }
  } catch (err: any) {
    return { ok: false, error: formatError(err) }
  }
})

ipcMain.handle('get-record-status', async (_evt, id: number) => {
  try {
    const cfg = await getConfig()
    const erpCfg = cfg as ERPConfig
    if (erpCfg && (erpCfg as any).connectorId) {
      const connector = await ERPClientFactory.loadConnector(erpCfg.connectorId)
      if (connector.externalConnectionType === 'mssql') {
        try {
          const sql = eval('require')('mssql')
          const server = (erpCfg.connection as any)?.server
          const user = (erpCfg.connection as any)?.user
          const password = (erpCfg.connection as any)?.password
          const database = connector.externalDatabase || 'FNE_CENTRAL'
          await ensureExternalDbProvisioned(erpCfg)
          const pool = await new sql.ConnectionPool({
            server,
            database,
            user,
            password,
            options: { trustServerCertificate: true }
          }).connect()
          const req = new sql.Request(pool)
          req.input('id', sql.Int, Number(id))
          const res = await req.query("SELECT etat_certif FROM facture WHERE id = @id")
          try { pool.close() } catch {}
          const row = res?.recordset?.[0]
          return { ok: true, etat_certif: row ? !!row.etat_certif : false }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      } else if (connector.externalConnectionType === 'postgres') {
        try {
          const pg = eval('require')('pg')
          const { host, port, user, password, database } = getPostgresCreds(erpCfg, connector)
          await ensureExternalDbProvisioned(erpCfg)
          const client = await connectPg(pg, { host, port, user, password, database })
          const res = await client.query('SELECT etat_certif FROM facture WHERE id = $1', [Number(id)])
          await client.end().catch(() => {})
          const row = res?.rows?.[0]
          return { ok: true, etat_certif: row ? !!row.etat_certif : false }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      }
    }
    const status = getInvoiceStatus(id)
    return { ok: true, etat_certif: status ? !!status.etat_certif : false }
  } catch (err: any) {
    return { ok: false, error: formatError(err) }
  }
})

async function performUpdateRecord(id: number, fields: any) {
  const cfg = await getConfig()
  const erpCfg = cfg as ERPConfig
  if (erpCfg && (erpCfg as any).connectorId) {
    ERPClientFactory.clearCache()
    const connector = await ERPClientFactory.loadConnector(erpCfg.connectorId)
    if (connector.externalConnectionType === 'mssql') {
      const sql = eval('require')('mssql')
      const server = (erpCfg.connection as any)?.server
      const user = (erpCfg.connection as any)?.user
      const password = (erpCfg.connection as any)?.password
      const database = connector.externalDatabase || 'FNE_CENTRAL'
      await ensureExternalDbProvisioned(erpCfg)
      const pool = await new sql.ConnectionPool({
        server,
        database,
        user,
        password,
        options: { trustServerCertificate: true }
      }).connect()
      
      const setParts = []
      const req = new sql.Request(pool)
      req.input('id', sql.Int, Number(id))

      if ('etat_certif' in fields || 'certified' in fields) {
        const etat = Boolean(fields.etat_certif ?? fields.certified)
        req.input('etat', sql.Int, etat ? 1 : 0)
        setParts.push('etat_certif = @etat')
      }
      if ('date_certif' in fields) {
        req.input('date', sql.NVarChar, String(fields.date_certif))
        setParts.push('date_certif = @date')
      }
      if ('token' in fields) {
        req.input('token', sql.NVarChar, fields.token === null ? null : String(fields.token))
        setParts.push('token = @token')
      }
      if ('file_path' in fields) {
        req.input('filePath', sql.NVarChar, fields.file_path === null ? null : String(fields.file_path))
        setParts.push('file_path = @filePath')
      }
      if ('workstation_id' in fields) {
        req.input('workstationId', sql.Int, fields.workstation_id ? Number(fields.workstation_id) : null)
        setParts.push('workstation_id = @workstationId')
      }

      if (setParts.length > 0) {
        const query = `UPDATE facture SET ${setParts.join(', ')}, updated_at = GETDATE() WHERE id = @id`
        await req.query(query)
      }
      try { pool.close() } catch {}
    } else if (connector.externalConnectionType === 'postgres') {
      const pg = eval('require')('pg')
      const { host, port, user, password, database } = getPostgresCreds(erpCfg, connector)
      await ensureExternalDbProvisioned(erpCfg)
      const client = await connectPg(pg, { host, port, user, password, database })
      
      const setParts = []
      const params: any[] = [Number(id)]
      let i = 2

      if ('etat_certif' in fields || 'certified' in fields) {
        const etat = Boolean(fields.etat_certif ?? fields.certified) ? 1 : 0
        setParts.push(`etat_certif = $${i++}`)
        params.push(etat)
      }
      if ('date_certif' in fields) {
        setParts.push(`date_certif = $${i++}`)
        params.push(String(fields.date_certif))
      }
      if ('token' in fields) {
        setParts.push(`token = $${i++}`)
        params.push(fields.token === null ? null : String(fields.token))
      }
      if ('file_path' in fields) {
        setParts.push(`file_path = $${i++}`)
        params.push(fields.file_path === null ? null : String(fields.file_path))
      }
      if ('workstation_id' in fields) {
        setParts.push(`workstation_id = $${i++}`)
        params.push(fields.workstation_id ? Number(fields.workstation_id) : null)
      }

      if (setParts.length > 0) {
        const query = `UPDATE facture SET ${setParts.join(', ')}, updated_at = NOW() WHERE id = $1`
        await client.query(query, params)
      }
      await client.end().catch(() => {})
    }
  }

  // Always update local SQLite for consistency and local viewing
  if ('etat_certif' in fields || 'certified' in fields) {
    const etat = Boolean(fields.etat_certif ?? fields.certified)
    const date = fields.date_certif ?? new Date().toISOString()
    const token = fields.token
    const workstationId = fields.workstation_id ? Number(fields.workstation_id) : undefined
    updateCertification(id, etat, date, token, workstationId)
  }
  if ('file_path' in fields) {
    updateDownloadedPath(id, fields.file_path)
  }
  return { ok: true }
}

ipcMain.handle('update-record', async (_evt, { id, fields }) => {
  try {
    return await performUpdateRecord(id, fields)
  } catch (err: any) {
    return { ok: false, error: formatError(err) }
  }
})

ipcMain.handle('delete-record', async (_evt, id: number) => {
  try {
    const cfg = await getConfig()
    const erpCfg = cfg as ERPConfig
    if (erpCfg && (erpCfg as any).connectorId) {
      ERPClientFactory.clearCache()
      const connector = await ERPClientFactory.loadConnector(erpCfg.connectorId)
      if (connector.externalConnectionType === 'mssql') {
        try {
          const sql = eval('require')('mssql')
          const server = (erpCfg.connection as any)?.server
          const user = (erpCfg.connection as any)?.user
          const password = (erpCfg.connection as any)?.password
          const database = connector.externalDatabase || 'FNE_CENTRAL'
          await ensureExternalDbProvisioned(erpCfg)
          const pool = await new sql.ConnectionPool({
            server,
            database,
            user,
            password,
            options: { trustServerCertificate: true }
          }).connect()
          const req = new sql.Request(pool)
          req.input('id', sql.Int, Number(id))
          await req.query("DELETE FROM facture WHERE id = @id")
          try { pool.close() } catch {}
          return { ok: true }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      } else if (connector.externalConnectionType === 'postgres') {
        try {
          const pg = eval('require')('pg')
          const { host, port, user, password, database } = getPostgresCreds(erpCfg, connector)
          await ensureExternalDbProvisioned(erpCfg)
          const client = await connectPg(pg, { host, port, user, password, database })
          await client.query('DELETE FROM facture WHERE id = $1', [Number(id)])
          await client.end().catch(() => {})
          return { ok: true }
        } catch (err: any) {
          return { ok: false, error: formatError(err) }
        }
      }
    }
    deleteInvoice(id)
    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: formatError(err) }
  }
})

ipcMain.handle('export-sqlite-db', async () => {
  try {
    const { path: dbPath } = exportDB()
    const result = await dialog.showSaveDialog({
      title: 'Exporter la base locale',
      defaultPath: 'fne.sqlite',
      filters: [
        { name: 'SQLite DB', extensions: ['sqlite', 'db'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })
    if (result.canceled || !result.filePath) {
      return { ok: false, message: 'Export annulé' }
    }
    fs.copyFileSync(dbPath, result.filePath)
    return { ok: true, filePath: result.filePath }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
})

  ipcMain.handle('clear-sqlite-db', async () => {
    try {
      forceResetDB()
      try {
        const downloadsDir = path.join(app.getPath('documents'), 'FNE', 'FACTURES')
        if (fs.existsSync(downloadsDir)) {
          fs.rmSync(downloadsDir, { recursive: true, force: true })
        }
        const stickersDir = path.join(app.getPath('documents'), 'FNE', 'STICKERS')
        if (fs.existsSync(stickersDir)) {
          fs.rmSync(stickersDir, { recursive: true, force: true })
        }
        const fneDir = path.join(app.getPath('documents'), 'FNE')
        try {
          const items = fs.existsSync(fneDir) ? fs.readdirSync(fneDir) : []
          if (items.length === 0) {
            fs.rmdirSync(fneDir)
          }
        } catch {}
      } catch {}
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: formatError(err) }
    }
  })

  ipcMain.handle('factory-reset', async () => {
    try {
      // 1. Reset Store (configs & encryption keys)
      await resetStore()
      
      // 2. Reset DB (SQLite)
      forceResetDB()
      
      // 3. Delete all local files in Documents/FNE
      try {
        const fneDir = path.join(app.getPath('documents'), 'FNE')
        if (fs.existsSync(fneDir)) {
          fs.rmSync(fneDir, { recursive: true, force: true })
        }
      } catch {}
      
      // 4. Delete temp preview files
      try {
        const tmpDir = app.getPath('temp')
        const items = fs.readdirSync(tmpDir)
        for (const item of items) {
          if (item.startsWith('sticker_preview_')) {
            try { fs.unlinkSync(path.join(tmpDir, item)) } catch {}
          }
        }
      } catch {}

      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: formatError(err) }
    }
  })

ipcMain.handle('get-sticker-preview', async (_evt, payload: { x: number, y: number, scale: number }) => {
  try {
    const pdfLib = eval('require')('pdf-lib')
    const QRCode = eval('require')('qrcode')
    const fs = eval('require')('fs')
    const path = eval('require')('path')

    // Créer un PDF vide (A4)
    const pdfDoc = await pdfLib.PDFDocument.create()
    const page = pdfDoc.addPage([595.28, 841.89]) // A4 en points
    const { width, height } = page.getSize()

    // Générer un QR code fictif
    const qrDataUrl: string = await new Promise((resolve, reject) => {
      QRCode.toDataURL('https://e-fanel.com/preview-sticker', { margin: 1 }, (err: any, url: string) => {
        if (err) reject(err); else resolve(url)
      })
    })
    const pngImage = await pdfDoc.embedPng(qrDataUrl)

    // Calculer la taille basée sur le scale (base 96 points)
    const baseSize = 96
    const size = baseSize * (payload.scale || 1)
    
    // Dessiner le QR
    page.drawImage(pngImage, {
      x: payload.x,
      y: payload.y,
      width: size,
      height: size
    })

    const pdfBytes = await pdfDoc.save()
    const tmpDir = app.getPath('temp')
    const previewPath = path.join(tmpDir, `sticker_preview_${Date.now()}.pdf`)
    fs.writeFileSync(previewPath, pdfBytes)

    return { ok: true, filePath: previewPath }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})

ipcMain.handle('select-pdf-file', async () => {
  try {
    const result = await dialog.showOpenDialog({
      title: 'Sélectionner un PDF',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile'],
    })
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { ok: false, message: 'Sélection annulée' }
    }
    return { ok: true, filePath: result.filePaths[0] }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
})

ipcMain.handle('stamp-pdf-with-qr', async (_evt, payload: { inputPath: string, url: string, x?: number, y?: number, size?: number, scale?: number }) => {
  try {
    const pdfLib = eval('require')('pdf-lib')
    const QRCode = eval('require')('qrcode')
    const fs = eval('require')('fs')
    const path = eval('require')('path')

    if (!payload || !payload.inputPath || !payload.url) {
      return { ok: false, error: 'Paramètres manquants' }
    }
    const inputPath = payload.inputPath
    if (!fs.existsSync(inputPath)) {
      return { ok: false, error: 'Fichier PDF introuvable' }
    }

    const bytes = fs.readFileSync(inputPath)
    const pdfDoc = await pdfLib.PDFDocument.load(bytes)
    const qrDataUrl: string = await new Promise((resolve, reject) => {
      QRCode.toDataURL(payload.url, { margin: 1 }, (err: any, url: string) => {
        if (err) reject(err); else resolve(url)
      })
    })
    const pngImage = await pdfDoc.embedPng(qrDataUrl)
    const pages = pdfDoc.getPages()
    const page = pages[0]
    const { width, height } = page.getSize()
    
    // Utiliser les paramètres de configuration s'ils sont fournis
    const baseSize = 96
    const scale = Number(payload.scale || 1)
    const size = Number(payload.size || (baseSize * scale))
    const margin = 24
    
    const x = Number.isFinite(payload.x) ? Number(payload.x) : (width - size - margin)
    const y = Number.isFinite(payload.y) ? Number(payload.y) : (margin)
    
    page.drawImage(pngImage, { x, y, width: size, height: size })

    const pdfBytes = await pdfDoc.save()
    const dir = path.dirname(inputPath)
    const base = path.basename(inputPath, path.extname(inputPath))
    const tmpOutPath = path.join(dir, `${base}_sticker.pdf`)
    fs.writeFileSync(tmpOutPath, pdfBytes)

    // Copier dans le dossier de téléchargement dédié aux stickers
    const stickersDir = path.join(app.getPath('documents'), 'FNE', 'STICKERS')
    if (!fs.existsSync(stickersDir)) {
      try { fs.mkdirSync(stickersDir, { recursive: true }) } catch {}
    }
    const finalPath = (function () {
      const name = `${base}_sticker.pdf`
      let candidate = path.join(stickersDir, name)
      if (!fs.existsSync(candidate)) return candidate
      const ext = path.extname(name)
      const n = path.basename(name, ext)
      let i = 1
      while (true) {
        const p = path.join(stickersDir, `${n} (${i})${ext}`)
        if (!fs.existsSync(p)) return p
        i++
      }
    })()
    try { fs.copyFileSync(tmpOutPath, finalPath) } catch {}

    return { ok: true, outputPath: finalPath }
  } catch (err: any) {
    let message = err?.message || String(err)
    if (/Cannot find module 'pdf-lib'/.test(message) || /Cannot find module 'qrcode'/.test(message)) {
      message = "Modules requis non installés: pdf-lib, qrcode. Exécutez: npm i pdf-lib qrcode"
    }
    return { ok: false, error: message }
  }
})

ipcMain.handle('test-erp-connection', async (_evt, cfg?: ERPConfig) => {
  try {
    const config = cfg || (await getConfig() as ERPConfig)
    if (!config || !(config as any).connectorId) {
      return { ok: false, error: 'Configuration ERP manquante' }
    }
    const client = await ERPClientFactory.createClient(config)
    await client.authenticate()
    // fermer la connexion si le client le supporte
    try { (client as any).close && await (client as any).close() } catch { }
    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})

ipcMain.handle('sync-invoices', async () => {
  const cfg = await getConfig()
    try {
      const erpConfig = cfg as ERPConfig
      if (!(erpConfig as any).connectorId) {
        return { ok: false, error: 'Configuration ERP manquante ou invalide' }
      }
    ERPClientFactory.clearCache()
    const connector = await ERPClientFactory.loadConnector(erpConfig.connectorId)
    const client = await ERPClientFactory.createClient(erpConfig)
    await client.authenticate()
    const limit = 80
    const records = await client.searchRead([], connector.fields, 0, limit)
    // console.log('Fetched records:', records);

    const toInsert = await Promise.all(
      records.map(async (record) => {
        let items: any[] = []
        if (connector.itemsMapping) {
          try {
            items = await client.readItems(record, connector.itemsMapping, false);
            // console.log('Fetched items:', items);
          } catch (err: any) {
            console.error('Error fetching items:', err)
          }
        }
        const invoiceItem: InvoiceItem = ERPMapper.mapRecordToInvoiceItem(record, connector, items)
        const mapped = {
          ...invoiceItem,
          // id: record.id || 0,
          // reference: record.name || (record as any).reference || '-',
          certifiedState: (record as any).certified_state || 'not_certified',
        }
        return { id: mapped.id, reference: mapped.reference, invoice: mapped }
      })
    )
    try {
      if (connector.externalConnectionType === 'mssql') {
        const sql = eval('require')('mssql')
        const server = (erpConfig.connection as any)?.server
        const user = (erpConfig.connection as any)?.user
        const password = (erpConfig.connection as any)?.password
        const database = connector.externalDatabase || 'FNE_CENTRAL'
        await ensureExternalDbProvisioned(erpConfig)
        const pool = await new sql.ConnectionPool({
          server,
          database,
          user,
          password,
          options: { trustServerCertificate: true }
        }).connect()
        for (const it of toInsert) {
          const req = new sql.Request(pool)
          const asNum = Number(it.id)
          const bounded =
            Number.isFinite(asNum) && asNum > 0 && asNum <= 2147483647
              ? asNum
              : (ERPMapper.stableIntFromString(String(it.id)) & 0x7fffffff)
          req.input('id', sql.Int, bounded)
          req.input('reference', sql.NVarChar, String(it.reference || '-'))
          req.input('invoice_json', sql.NVarChar, JSON.stringify(it.invoice || {}))
          await req.query(`
            IF NOT EXISTS (SELECT 1 FROM facture WHERE id = @id)
            BEGIN
              INSERT INTO facture (id, reference, invoice_json, etat_certif, date_certif, token, file_path, created_at, updated_at)
              VALUES (@id, @reference, @invoice_json, 0, NULL, NULL, NULL, GETDATE(), GETDATE())
            END
            ELSE
            BEGIN
              UPDATE facture SET reference = @reference, invoice_json = @invoice_json, updated_at = GETDATE() WHERE id = @id
            END
          `)
        }
        try { pool.close() } catch {}
      } else if (connector.externalConnectionType === 'postgres') {
        const pg = eval('require')('pg')
        const { host, port, user, password, database } = getPostgresCreds(erpConfig, connector)
        await ensureExternalDbProvisioned(erpConfig)
        const client = await connectPg(pg, { host, port, user, password, database })
        for (const it of toInsert) {
          const asNum = Number(it.id)
          const bounded =
            Number.isFinite(asNum) && asNum > 0 && asNum <= 2147483647
              ? asNum
              : (ERPMapper.stableIntFromString(String(it.id)) & 0x7fffffff)
          await client.query(
            `
            INSERT INTO facture (id, reference, invoice_json, created_at, updated_at)
            VALUES ($1, $2, $3, NOW(), NOW())
            ON CONFLICT (id) DO UPDATE
            SET reference = EXCLUDED.reference, invoice_json = EXCLUDED.invoice_json, updated_at = NOW();
            `,
            [bounded, String(it.reference || '-'), JSON.stringify(it.invoice || {})]
          )
        }
        await client.end().catch(() => {})
      } else {
        upsertInvoicesIfNotExists(toInsert)
      }
    } catch (err: any) {
      upsertInvoicesIfNotExists(toInsert)
    }
    try { (client as any).close && await (client as any).close() } catch {}
    return { ok: true, inserted: toInsert.length, mapped_records: toInsert, original_records: records }
  } catch (err: any) {
    console.error('Error syncing invoices:', err)
    return { ok: false, error: formatError(err) }
  }
})

// Nouveaux handlers pour la gestion des connecteurs
ipcMain.handle('get-available-connectors', async () => {
  try {
    const connectors = await ERPClientFactory.getAvailableConnectors()
    return { ok: true, data: connectors }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})

ipcMain.handle('get-connector', async (_evt, connectorId: string) => {
  try {
    const connector = await ERPClientFactory.loadConnector(connectorId)
    return { ok: true, data: connector }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})

ipcMain.handle('validate-mapping', async (_evt, connectorId: string) => {
  try {
    const connector = await ERPClientFactory.loadConnector(connectorId)
    const validation = ERPMapper.validateMapping(connector)
    return { ok: validation.valid, errors: validation.errors }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})

ipcMain.handle('inspect-sage-schema', async () => {
  try {
    const cfg = await getConfig()
    const erpConfig = cfg as ERPConfig
    if (!(erpConfig as any).connectorId) {
      return { ok: false, error: 'Configuration ERP manquante' }
    }
    const connector = await ERPClientFactory.loadConnector(erpConfig.connectorId)
    if (connector.erpType !== 'sage-100') {
      return { ok: false, error: 'Inspection disponible uniquement pour Sage 100' }
    }
    const client = await ERPClientFactory.createClient(erpConfig)
    await client.authenticate()
    const sqlClient: any = client as any
    let tables: any[] = []
    let cols: any[] = []
    let headerCandidates: string[] = []
    let lineCandidates: string[] = []
    try {
      const sql = eval('require')('mssql')
      const req = new sql.Request((sqlClient as any).pool)
      const tRes = await req.query("SELECT name FROM sys.tables ORDER BY name")
      tables = Array.isArray(tRes?.recordset) ? tRes.recordset.map((r: any) => r.name) : []
      const likeList = tables.filter((n: string) => /^(F_|FACT|DOC)/i.test(n)).slice(0, 50)
      const inList = likeList.map((n: string) => "'" + n.replace(/'/g, "''") + "'").join(',')
      const cReq = new sql.Request((sqlClient as any).pool)
      const cRes = await cReq.query(inList.length > 0 ? `SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME IN (${inList})` : `SELECT TOP 0 TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS`)
      cols = Array.isArray(cRes?.recordset) ? cRes.recordset : []

      const hRes = await req.query("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME IN ('DO_PIECE','DO_TYPE','DO_DATE','CT_NUM') GROUP BY TABLE_NAME HAVING COUNT(*) >= 2")
      headerCandidates = Array.isArray(hRes?.recordset) ? hRes.recordset.map((r: any) => r.TABLE_NAME) : []
      const lRes = await req.query("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME IN ('DL_QTE','DL_PRIXUNITAIRE','AR_REF','DO_PIECE') GROUP BY TABLE_NAME HAVING COUNT(*) >= 2")
      lineCandidates = Array.isArray(lRes?.recordset) ? lRes.recordset.map((r: any) => r.TABLE_NAME) : []
    } catch { }
    try { (client as any).close && await (client as any).close() } catch { }
    const scoreHeader = (t: string): number => {
      const c = cols.filter((x: any) => x.TABLE_NAME === t).map((x: any) => String(x.COLUMN_NAME).toUpperCase())
      const keys = ['DO_PIECE', 'DO_TYPE', 'DO_DATE', 'CT_NUM', 'ETABLISSEMENT', 'POINT_VENTE']
      return keys.reduce((s, k) => s + (c.includes(k) ? 1 : 0), 0)
    }
    const scoreLines = (t: string): number => {
      const c = cols.filter((x: any) => x.TABLE_NAME === t).map((x: any) => String(x.COLUMN_NAME).toUpperCase())
      const keys = ['DL_QTE', 'DL_PRIXUNITAIRE', 'DL_TAXE1', 'AR_REF', 'DO_PIECE']
      return keys.reduce((s, k) => s + (c.includes(k) ? 1 : 0), 0)
    }
    const candidates = tables.filter((n: string) => /^(F_|FACT|DOC)/i.test(n))
    let header = headerCandidates.includes('F_DOCENTETE') ? 'F_DOCENTETE' : null
    if (!header) {
      header = headerCandidates[0] || candidates.map((t: string) => ({ t, s: scoreHeader(t) })).sort((a, b) => b.s - a.s)[0]?.t || null
    }
    let lines = lineCandidates.includes('F_DOCLIGNE') ? 'F_DOCLIGNE' : null
    if (!lines) {
      lines = lineCandidates[0] || candidates.map((t: string) => ({ t, s: scoreLines(t) })).sort((a, b) => b.s - a.s)[0]?.t || null
    }
    return { ok: true, tables, headerCandidates, lineCandidates, header, lines, columns: cols }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})

ipcMain.handle('inspect-mssql-schema', async () => {
  try {
    const cfg = await getConfig()
    const erpConfig = cfg as ERPConfig
    if (!(erpConfig as any).connectorId) {
      return { ok: false, error: 'Configuration ERP manquante' }
    }
    const connector = await ERPClientFactory.loadConnector(erpConfig.connectorId)
    const connectionType = (connector as any).connectionType || (connector as any).externalConnectionType
    if (connectionType !== 'mssql') {
      return { ok: false, error: 'Inspection disponible uniquement pour SQL Server (mssql)' }
    }

    const conn: any = (erpConfig as any).connection || {}
    const sql = eval('require')('mssql')
    const serverRaw = String(conn.server || conn.host || '').trim()
    const hostPort = serverRaw.split(',')
    const host = hostPort[0]
    const port = hostPort[1] ? Number(hostPort[1]) : 1433
    const hostInstance = host.includes('\\') ? host.split('\\') : null
    const server = hostInstance ? hostInstance[0] : host
    const instanceName = hostInstance && hostInstance[1] ? hostInstance[1] : undefined

    const rawUser = String(conn.user || conn.username || '')
    const parsedDomain = String(conn.domain || '').trim()
    let domain = parsedDomain
    let userName = rawUser
    if (!domain && rawUser.includes('\\')) {
      const parts = rawUser.split('\\')
      domain = parts[0]
      userName = parts[1] || rawUser
    }

    const baseOptions: any = { encrypt: conn.encrypt ?? true, trustServerCertificate: conn.trustServerCertificate ?? true }
    if (instanceName) baseOptions.instanceName = instanceName

    const poolCfg = domain
      ? {
        server,
        port,
        database: conn.database || conn.db || '',
        options: baseOptions,
        authentication: {
          type: 'ntlm',
          options: { domain, userName, password: conn.password || '', workstation: os.hostname() },
        },
      }
      : {
        server,
        port,
        user: rawUser,
        password: conn.password || '',
        database: conn.database || conn.db || '',
        options: baseOptions,
      }

    const pool = await new sql.ConnectionPool(poolCfg).connect()
    try {
      const req = new sql.Request(pool)
      const tRes = await req.query("SELECT TABLE_NAME as name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME")
      const tables = Array.isArray(tRes?.recordset) ? tRes.recordset.map((r: any) => r.name) : []

      const headerTable = String((connector as any).table || '').trim() || null
      const linesTable = String((connector as any).itemsMapping?.table || '').trim() || null

      const quoteQualified = (identifier: string) => {
        const raw = String(identifier || '').trim()
        if (!raw) return raw
        if (raw.includes('[') || raw.includes(']') || raw.includes('(') || raw.includes(')')) return raw
        return raw
          .split('.')
          .filter(Boolean)
          .map((part) => `[${part.replace(/]/g, ']]')}]`)
          .join('.')
      }

      const normalizeForInfoSchema = (tableName: string | null): string | null => {
        if (!tableName) return null
        const raw = String(tableName).replace(/\[|\]/g, '')
        const parts = raw.split('.').filter(Boolean)
        return parts[parts.length - 1] || null
      }

      const getColumns = async (tableName: string | null) => {
        const normalized = normalizeForInfoSchema(tableName)
        if (!normalized) return []
        const cReq = new sql.Request(pool)
        cReq.input('t', sql.NVarChar, normalized)
        const cRes = await cReq.query(`
          SELECT COLUMN_NAME as name, DATA_TYPE as dataType
          FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_NAME = @t
          ORDER BY ORDINAL_POSITION
        `)
        return Array.isArray(cRes?.recordset) ? cRes.recordset : []
      }

      const getSample = async (tableName: string | null) => {
        if (!tableName) return []
        const sReq = new sql.Request(pool)
        const sRes = await sReq.query(`SELECT TOP 3 * FROM ${quoteQualified(tableName)}`)
        return Array.isArray(sRes?.recordset) ? sRes.recordset : []
      }

      const headerColumns = await getColumns(headerTable)
      const lineColumns = await getColumns(linesTable)
      const headerSample = await getSample(headerTable)
      const lineSample = await getSample(linesTable)

      const headerSet = new Set(headerColumns.map((c: any) => String(c.name).toUpperCase()))
      const relationCandidates = lineColumns
        .map((c: any) => String(c.name))
        .filter((n: string) => headerSet.has(n.toUpperCase()))
        .slice(0, 50)

      return {
        ok: true,
        headerTable,
        linesTable,
        tables,
        headerColumns,
        lineColumns,
        relationCandidates,
        headerSample,
        lineSample,
      }
    } finally {
      try { await pool.close() } catch { }
    }
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) }
  }
})
import { InvoiceItem } from '../renderer/lib/types'
import { initDB, fetchAllInvoices, upsertInvoicesIfNotExists, updateCertification, deleteInvoice, exportDB, clearDB, forceResetDB, updateDownloadedPath, getInvoiceStatus } from './db/sqlite'
