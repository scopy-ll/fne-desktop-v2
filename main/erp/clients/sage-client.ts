/* eslint-disable @typescript-eslint/no-var-requires */
import { BaseERPClient } from './base'
import os from 'os'
import { ERPRecord, ItemsMapping, Item } from '../types'

let mssql: any = null
function getMssql() {
  if (!mssql) {
    try {
      mssql = eval('require')('mssql')
    } catch (err: any) {
      throw new Error('mssql module not installed. Please install it with: npm install mssql')
    }
  }
  return mssql
}

export class SageClient extends BaseERPClient {
  private connectionString: string
  private pool: any = null

  constructor(connector: any, config: Record<string, any>) {
    super(connector, config)

    // Construire la connection string ODBC pour SQL Server (Sage 100)
    const server = config.server || config.host || 'localhost'
    const database = config.database || config.db || ''
    const user = config.user || config.username || ''
    const password = config.password || ''

    const driver = config.driver || 'ODBC Driver 18 for SQL Server'
    const encrypt = true
    const trustServerCertificate = true
    const domain = config.domain || ''
    this.connectionString = JSON.stringify({ server, database, user, password, encrypt, trustServerCertificate, domain })
  }

  async authenticate(): Promise<void> {
    try {
      const sql = getMssql()
      const parsed = JSON.parse(this.connectionString)
      const hostPort = String(parsed.server).split(',')
      const host = hostPort[0]
      const port = hostPort[1] ? Number(hostPort[1]) : 1433
      const rawUser = String(parsed.user || '')
      const parsedDomain = parsed.domain || ''
      let domain = parsedDomain
      let userName = rawUser
      if (!domain && rawUser.includes('\\')) {
        const parts = rawUser.split('\\')
        domain = parts[0]
        userName = parts[1] || rawUser
      }

      const baseOptions = { encrypt: parsed.encrypt, trustServerCertificate: parsed.trustServerCertificate }

      const cfg = domain
        ? {
          server: host,
          port,
          database: parsed.database,
          options: baseOptions,
          authentication: {
            type: 'ntlm',
            options: { domain, userName, password: parsed.password, workstation: os.hostname() },
          },
        }
        : {
          server: host,
          port,
          user: parsed.user,
          password: parsed.password,
          database: parsed.database,
          options: baseOptions,
        }

      this.pool = await new sql.ConnectionPool(cfg).connect()
    } catch (err: any) {
      console.error(err)
      throw new Error(`Sage 100 connection failed: ${err.message}`)
    }
  }

  async searchRead(domain: any[] = [], fields: string[] = [], offset = 0, limit = 80): Promise<ERPRecord[]> {
    if (!this.pool) {
      await this.authenticate()
    }

    const table = this.connector.table || 'FACTURE'
    const fieldList = fields.length > 0 ? fields.join(', ') : '*'

    // let query = `SELECT ${fieldList} FROM ${table}`
    // let query = `SELECT * FROM F_DOCENTETE d LEFT JOIN F_COMPTET c ON c.CT_Num = d.DO_Tiers WHERE DO_Statut = ${2} AND DO_Provenance != ${0} AND ((d.DO_Domaine = ${0} AND d.DO_Type = ${6}) OR (d.DO_Domaine = ${1} AND d.DO_Type = ${16}))`
    let query = `SELECT d.DO_Piece, d.DO_Type, d.DO_Date, d.DO_Tiers, d.DO_Domaine, c.CT_Type,
     c.CT_Intitule AS CLIENT_Name, c.CT_Telephone AS CLIENT_Phone, c.CT_EMail AS CLIENT_Email FROM F_DOCENTETE 
     d LEFT JOIN F_COMPTET c ON c.CT_Num = d.DO_Tiers 
     WHERE DO_Statut = ${2} 
     AND DO_Provenance = ${0} 
     AND ((d.DO_Domaine = ${0} AND d.DO_Type = ${6}) OR (d.DO_Domaine = ${1} AND d.DO_Type = ${16})) 
     ORDER BY DO_Date DESC OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`

    // DO_Statut = 2 => Statut du document = Accepté
    // DO_Provenance = 0 => Provenance du document = Normale
    // DO_Domaine = 0 et DO_Type = 6 => Facture de vente
    // DO_Domaine = 1 et DO_Type = 16 => Facture d'achat

    // Ajouter des conditions WHERE si domain fourni
    if (domain && domain.length > 0) {
      // TODO: Implémenter la conversion du domain en SQL WHERE
      // Pour l'instant, on ignore le domain
    }

    try {
      const sql = getMssql()
      const request = new sql.Request(this.pool)
      const res = await request.query(query)

      if (Array.isArray(res?.recordset)) {

        const records = res.recordset;
        await Promise.all(records.map(async (record: any) => {

          record.DO_Domaine = record.DO_Domaine === 0 ? 'sale' : 'purchase';
          record.CT_Type = record.CT_Type === 0 ? 'B2C' : 'B2B';

          return record;
        }))
        
        // console.log("---records---", records);
        return records;
      }
      return []
    } catch (err: any) {
      throw new Error(`Sage 100 query failed: ${err.message}`)
    }
  }

  async readItems(record: ERPRecord, itemsMapping: ItemsMapping, full = false): Promise<Item[]> {
    if (!this.pool) {
      await this.authenticate()
    }

    const itemsTable = itemsMapping.table
    const relationField = itemsMapping.relationField

    // const query = `SELECT ${itemsMapping.fields.join(', ')}
    const query = `SELECT *
                   FROM ${itemsTable}
                   WHERE ${relationField} = @relId 
                   AND AR_Ref IS NOT NULL`

    try {
      const sql = getMssql()
      const request = new sql.Request(this.pool)
      const relVal = record[relationField]
      const relType = typeof relVal === 'number' ? sql.Int : sql.VarChar
      request.input('relId', relType, relVal)
      const res = await request.query(query)
      const lines = Array.isArray(res?.recordset) ? res.recordset : []

      // console.log("---lines---", lines);

      const items: Item[] = lines.map((line: any) => {
        const item: any = {}

        for (const [targetField, sourceField] of Object.entries(itemsMapping.mapping)) {
          const value = line[sourceField]
          const transformation = itemsMapping.transformations?.[targetField]
          item[targetField] = this.transformValue(value, transformation)
        }

        if (itemsMapping.defaults) {
          for (const [field, defaultValue] of Object.entries(itemsMapping.defaults)) {
            if (item[field] === undefined || item[field] === null) {
              item[field] = defaultValue
            }
          }
        }

        return item as Item
      })

      return items
    } catch (err: any) {
      throw new Error(`Sage 100 items query failed: ${err.message}`)
    }
  }

  async write(id: number, fields: Record<string, any>): Promise<boolean> {
    if (!this.pool) {
      await this.authenticate()
    }

    const table = this.connector.table || 'FACTURE'
    const setClause = Object.keys(fields)
      .map(key => `${key} = ?`)
      .join(', ')

    const query = `UPDATE ${table} SET ${setClause} WHERE ID = ?`
    try {
      const sql = getMssql()
      const request = new sql.Request(this.pool)
      let i = 0
      for (const key of Object.keys(fields)) {
        const name = `p${++i}`
        request.input(name, fields[key])
      }
      request.input('id', sql.Int, id)
      const q = query.replace(/\?/, () => `@p${1}`).replace(/\?/, () => `@p${2}`).replace(/\?/, () => `@p${3}`).replace(/ID = \?/, 'ID = @id')
      await request.query(q)
      return true
    } catch (err: any) {
      throw new Error(`Sage 100 update failed: ${err.message}`)
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      try { await this.pool.close() } catch { }
      this.pool = null
    }
  }
}
