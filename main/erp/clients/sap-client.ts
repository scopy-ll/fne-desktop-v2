/* eslint-disable @typescript-eslint/no-var-requires */
import { BaseERPClient } from './base'
import { ERPClient, ERPRecord, ItemsMapping, Item } from '../types'

// Lazy load @sap/hana-client to avoid bundling issues
let hana: any = null
function getHana() {
  if (!hana) {
    try {
      // eslint-disable-next-line no-eval
      hana = eval('require')('@sap/hana-client')
    } catch (err: any) {
      throw new Error('SAP HANA client non installé. Installez-le avec: npm install @sap/hana-client')
    }
  }
  return hana
}

export class SapClient extends BaseERPClient implements ERPClient {
  private connection: any = null

  constructor(connector: any, config: Record<string, any>) {
    super(connector, config)
  }

  async authenticate(): Promise<void> {
    if (this.connection) return
    const hanaClient = getHana()

    const serverNode = this.config.serverNode || this.config.host || 'localhost:39015'
    const uid = this.config.uid || this.config.user || this.config.username
    const pwd = this.config.pwd || this.config.password
    const databaseName = this.config.databaseName || this.config.db

    if (!uid || !pwd) {
      throw new Error('Identifiants HANA manquants (uid/pwd)')
    }

    const connParams: Record<string, any> = { serverNode, uid, pwd }
    if (databaseName) connParams.databaseName = databaseName

    try {
      this.connection = hanaClient.createConnection()
      await new Promise<void>((resolve, reject) => {
        this.connection.connect(connParams, (err: any) => {
          if (err) return reject(new Error(`Connexion HANA échouée: ${err.message || String(err)}`))
          resolve()
        })
      })
    } catch (err: any) {
      throw new Error(`Connexion SAP HANA échouée: ${err?.message || String(err)}`)
    }
  }

  private buildWhere(domain: any[]): { clause: string; params: any[] } {
    const params: any[] = []
    const expressions: string[] = []
    for (const d of Array.isArray(domain) ? domain : []) {
      // Support basique: ['field','operator','value'] ou {field,op,value}
      const field = Array.isArray(d) ? d[0] : d?.field
      const op = Array.isArray(d) ? d[1] : d?.op
      const value = Array.isArray(d) ? d[2] : d?.value
      if (!field || !op) continue
      switch (String(op).toLowerCase()) {
        case '=':
        case '==':
          expressions.push(`${field} = ?`)
          params.push(value)
          break
        case '!=':
        case '<>':
          expressions.push(`${field} <> ?`)
          params.push(value)
          break
        case '>':
        case '>=':
        case '<':
        case '<=':
          expressions.push(`${field} ${op} ?`)
          params.push(value)
          break
        case 'ilike':
        case 'like':
          expressions.push(`${field} LIKE ?`)
          params.push(String(value).replace(/%/g, '') + '%')
          break
        case 'in':
          if (Array.isArray(value) && value.length > 0) {
            expressions.push(`${field} IN (${value.map(() => '?').join(', ')})`)
            params.push(...value)
          }
          break
        default:
          // Ignore opérateurs non supportés
          break
      }
    }
    const clause = expressions.length > 0 ? `WHERE ${expressions.join(' AND ')}` : ''
    return { clause, params }
  }

  async searchRead(domain: any[] = [], fields: string[] = [], offset = 0, limit = 100): Promise<ERPRecord[]> {
    if (!this.connection) await this.authenticate()

    const table = this.connector.table || 'invoices'
    const qualified = table

    // Éviter les champs non scalaires comme 'items'
    const cleanFields = (Array.isArray(fields) ? fields : []).filter(f => f && f !== 'items')
    const baseSelect = cleanFields.length > 0 ? ['ID', ...cleanFields] : []
    const dedupedSelect = baseSelect.filter((v, i, arr) => arr.indexOf(v) === i)
    const selectList = dedupedSelect.length > 0 ? dedupedSelect.join(', ') : '*'

    const { clause, params } = this.buildWhere(domain)
    const sql = `SELECT ${selectList} FROM ${qualified} ${clause} ORDER BY ID DESC LIMIT ? OFFSET ?`

    try {
      const stmt = await new Promise<any>((resolve, reject) => {
        this.connection.prepare(sql, (err: any, statement: any) => {
          if (err) return reject(err)
          resolve(statement)
        })
      })
      const rows: any[] = await new Promise<any[]>((resolve, reject) => {
        stmt.exec([...params, limit, offset], (err: any, result: any[]) => {
          if (err) return reject(err)
          resolve(Array.isArray(result) ? result : [])
        })
      })
      // Assurer la présence de record.id si possible
      return rows.map((r: any) => ({
        ...r,
        id: r.id ?? r.ID ?? r.InvoiceId ?? r.invoice_id ?? null,
      }))
    } catch (err: any) {
      throw new Error(`Requête HANA échouée: ${err?.message || String(err)}`)
    }
  }

  async readItems(record: ERPRecord, itemsMapping: ItemsMapping, full = false): Promise<Item[]> {
    if (!this.connection) await this.authenticate()

    const itemsTable = itemsMapping.table
    const qualified = itemsTable

    const relationField = itemsMapping.relationField
    // Utiliser record.id si disponible, sinon le champ de relation
    const relationValue = (record?.id ?? record?.ID ?? record?.[relationField])

    if (relationValue === undefined || relationValue === null) {
      return []
    }

    const fieldList = Array.isArray(itemsMapping.fields) && itemsMapping.fields.length > 0
      ? itemsMapping.fields.join(', ')
      : '*'

    const sql = `SELECT ${fieldList} FROM ${qualified} WHERE ${relationField} = ?`
    try {
      const stmt = await new Promise<any>((resolve, reject) => {
        this.connection.prepare(sql, (err: any, statement: any) => {
          if (err) return reject(err)
          resolve(statement)
        })
      })
      const lines: any[] = await new Promise<any[]>((resolve, reject) => {
        stmt.exec([relationValue], (err: any, result: any[]) => {
          if (err) return reject(err)
          resolve(Array.isArray(result) ? result : [])
        })
      })

      const items: Item[] = lines.map((line: any) => {
        const item: any = full ? line : {}
        for (const [targetField, sourceField] of Object.entries(itemsMapping.mapping)) {
          const value = line[sourceField]
          const transformation = itemsMapping.transformations?.[targetField]
          item[targetField] = this.transformValue(value, transformation)
        }
        // Par défaut pour taxes
        item.taxes = item.taxes ?? 'TVA'
        item.customTaxes = item.customTaxes ?? null
        return item as Item
      })

      return items
    } catch (err: any) {
      throw new Error(`Requête HANA items échouée: ${err?.message || String(err)}`)
    }
  }

  async write(id: number, fields: Record<string, any>): Promise<boolean> {
    if (!this.connection) await this.authenticate()

    const table = this.connector.table || 'invoices'
    const qualified = table

    const keys = Object.keys(fields)
    if (keys.length === 0) return true

    const setClause = keys.map(k => `${k} = ?`).join(', ')
    const sql = `UPDATE ${qualified} SET ${setClause} WHERE ID = ?`
    const values = [...Object.values(fields), id]

    try {
      const stmt = await new Promise<any>((resolve, reject) => {
        this.connection.prepare(sql, (err: any, statement: any) => {
          if (err) return reject(err)
          resolve(statement)
        })
      })
      await new Promise<void>((resolve, reject) => {
        stmt.exec(values, (err: any) => {
          if (err) return reject(err)
          resolve()
        })
      })
      return true
    } catch (err: any) {
      throw new Error(`Mise à jour HANA échouée: ${err?.message || String(err)}`)
    }
  }
}