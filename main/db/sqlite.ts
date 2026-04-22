import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import { app } from 'electron'

type InvoiceJSON = Record<string, any>

let db: Database.Database | null = null

function getDbPaths() {
  const userData = app.getPath('userData')
  const dbPath = path.join(userData, 'fne.sqlite')
  return {
    dbPath,
    walPath: `${dbPath}-wal`,
    shmPath: `${dbPath}-shm`,
  }
}

export function initDB() {
  if (db) return db
  const { dbPath } = getDbPaths()
  db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS facture (
      id INTEGER PRIMARY KEY,
      reference TEXT,
      invoice_json TEXT NOT NULL,
      etat_certif INTEGER DEFAULT 0,
      date_certif TEXT,
      token TEXT,
      file_path TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_facture_reference ON facture(reference);
    CREATE INDEX IF NOT EXISTS idx_facture_certif ON facture(etat_certif);
  `)
  try {
    db.exec(`ALTER TABLE facture ADD COLUMN file_path TEXT`)
  } catch {}
  try {
    db.exec(`ALTER TABLE facture ADD COLUMN workstation_id INTEGER`)
  } catch {}

  return db
}

export function fetchAllInvoices(): any[] {
  if (!db) throw new Error('DB not initialized')
  const rows = db.prepare('SELECT * FROM facture ORDER BY id DESC').all()
  return rows.map((r: any) => {
    let invoice: InvoiceJSON = {}
    try { invoice = JSON.parse(r.invoice_json) } catch {}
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
}

export function insertInvoice(record: { id: number, reference?: string, invoice: InvoiceJSON }) {
  if (!db) throw new Error('DB not initialized')
  const stmt = db.prepare(`INSERT INTO facture (id, reference, invoice_json) VALUES (?, ?, ?)`)
  stmt.run(record.id, record.reference || record.invoice.reference || '-', JSON.stringify(record.invoice))
}

export function upsertInvoicesIfNotExists(records: { id: number, reference?: string, invoice: InvoiceJSON }[]) {
  if (!db) throw new Error('DB not initialized')
  const existsStmt = db.prepare('SELECT 1 FROM facture WHERE id = ? LIMIT 1')
  const insertStmt = db.prepare('INSERT INTO facture (id, reference, invoice_json) VALUES (?, ?, ?)')
  const tx = db.transaction((rs: { id: number, reference?: string, invoice: InvoiceJSON }[]) => {
    for (const r of rs) {
      const exists = existsStmt.get(r.id)
      if (!exists) {
        insertStmt.run(r.id, r.reference || r.invoice.reference || '-', JSON.stringify(r.invoice))
      }
    }
  })
  tx(records)
}

export function updateCertification(id: number, etatCertif: boolean, dateCertif: string, token?: string, workstationId?: number) {
  if (!db) throw new Error('DB not initialized')
  const stmt = db.prepare(`UPDATE facture SET etat_certif = ?, date_certif = ?, token = ?, workstation_id = ?, updated_at = datetime('now') WHERE id = ?`)
  stmt.run(etatCertif ? 1 : 0, dateCertif, token || null, workstationId || null, id)
}

export function updateDownloadedPath(id: number, filePath: string) {
  if (!db) throw new Error('DB not initialized')
  const stmt = db.prepare(`UPDATE facture SET file_path = ?, updated_at = datetime('now') WHERE id = ?`)
  stmt.run(filePath, id)
}

export function getInvoiceStatus(id: number): { etat_certif: number } | null {
  if (!db) throw new Error('DB not initialized')
  return db.prepare('SELECT etat_certif FROM facture WHERE id = ?').get(id) as any
}

export function updateInvoiceJSON(id: number, updater: (invoice: InvoiceJSON) => InvoiceJSON) {
  if (!db) throw new Error('DB not initialized')
  const select = db.prepare('SELECT invoice_json FROM facture WHERE id = ?')
  const row = select.get(id) as any
  if (!row) return
  let invoice: InvoiceJSON = {}
  try { invoice = JSON.parse(row.invoice_json) } catch {}
  const next = updater(invoice)
  const update = db.prepare(`UPDATE facture SET invoice_json = ?, updated_at = datetime('now') WHERE id = ?`)
  update.run(JSON.stringify(next), id)
}

export function deleteInvoice(id: number) {
  if (!db) throw new Error('DB not initialized')
  const stmt = db.prepare('DELETE FROM facture WHERE id = ?')
  stmt.run(id)
}

export function exportDB(): { path: string } {
  if (!db) throw new Error('DB not initialized')
  const { dbPath } = getDbPaths()
  return { path: dbPath }
}

export function clearDB() {
  if (!db) throw new Error('DB not initialized')
  db.exec('DELETE FROM facture')
  db.exec('VACUUM')
}

export function forceResetDB(): void {
  const { dbPath, walPath, shmPath } = getDbPaths()
  try {
    if (db) {
      try { db.close() } catch { }
      db = null
    }
  } catch { }
  try { if (fs.existsSync(walPath)) fs.rmSync(walPath, { force: true }) } catch { }
  try { if (fs.existsSync(shmPath)) fs.rmSync(shmPath, { force: true }) } catch { }
  try { if (fs.existsSync(dbPath)) fs.rmSync(dbPath, { force: true }) } catch { }
  initDB()
}
