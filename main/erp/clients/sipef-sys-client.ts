import os from 'os'
import { BaseERPClient } from './base'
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

function quoteQualifiedIdentifier(identifier: string): string {
  const raw = String(identifier || '').trim()
  if (!raw) return raw
  if (raw.includes('[') || raw.includes(']') || raw.includes('(') || raw.includes(')')) return raw
  return raw
    .split('.')
    .filter(Boolean)
    .map(part => `[${part.replace(/]/g, ']]')}]`)
    .join('.')
}

function quoteFieldList(fields: string[]): string {
  return fields
    .map(f => String(f || '').trim())
    .filter(Boolean)
    .map(f => (/[^\w.]/.test(f) ? f : quoteQualifiedIdentifier(f)))
    .join(', ')
}

type SqlColumnInfo = { name: string, dataType: string }

export class SipefSysClient extends BaseERPClient {
  private connectionString: string
  private pool: any = null

  constructor(connector: any, config: Record<string, any>) {
    super(connector, config)

    const server = config.server || config.host || 'localhost'
    const database = config.database || config.db || ''
    const user = config.user || config.username || ''
    const password = config.password || ''

    const driver = config.driver || 'ODBC Driver 18 for SQL Server'
    const encrypt = config.encrypt ?? true
    const trustServerCertificate = config.trustServerCertificate ?? true
    const domain = config.domain || ''

    this.connectionString = JSON.stringify({ server, database, user, password, driver, encrypt, trustServerCertificate, domain })
  }

  async authenticate(): Promise<void> {
    if (this.pool) return
    try {
      const sql = getMssql()
      const parsed = JSON.parse(this.connectionString)
      const hostPort = String(parsed.server).split(',')
      const host = hostPort[0]
      const port = hostPort[1] ? Number(hostPort[1]) : 1433
      const hostInstance = host.includes('\\') ? host.split('\\') : null
      const server = hostInstance ? hostInstance[0] : host
      const instanceName = hostInstance && hostInstance[1] ? hostInstance[1] : undefined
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
      if (instanceName) (baseOptions as any).instanceName = instanceName

      const cfg = domain
        ? {
          server,
          port,
          database: parsed.database,
          options: baseOptions,
          authentication: {
            type: 'ntlm',
            options: { domain, userName, password: parsed.password, workstation: os.hostname() },
          },
        }
        : {
          server,
          port,
          user: parsed.user,
          password: parsed.password,
          database: parsed.database,
          options: baseOptions,
        }

      this.pool = await new sql.ConnectionPool(cfg).connect()
    } catch (err: any) {
      console.error(err)
      throw new Error(`SIPEF SYS connection failed: ${err.message}`)
    }
  }

  private async getTableColumns(tableName: string): Promise<SqlColumnInfo[]> {
    if (!this.pool) await this.authenticate()
    const sql = getMssql()
    const request = new sql.Request(this.pool)
    request.input('t', sql.NVarChar, tableName)
    const res = await request.query(`
      SELECT COLUMN_NAME as name, DATA_TYPE as dataType
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = @t
      ORDER BY ORDINAL_POSITION
    `)
    return Array.isArray(res?.recordset) ? res.recordset : []
  }

  private chooseJoinKey(headerCols: string[], clientCols: string[]): string | null {
    const headerSet = new Set(headerCols.map((c) => c.toUpperCase()))
    const clientSet = new Set(clientCols.map((c) => c.toUpperCase()))
    const intersection = headerCols.filter((c) => clientSet.has(String(c).toUpperCase()))
    if (intersection.length === 0) return null

    const priorities = [
      'COMPTE_CONTRIBUABLE',
      'CLIENT_ID',
      'IDCLIENT',
      'ID_CLIENT',
      'CODECLIENT',
      'NUMCLIENT',
      'CODE_CLT',
      'CT_NUM',
      'DO_TIERS',
    ]
    for (const p of priorities) {
      if (headerSet.has(p) && clientSet.has(p)) return intersection.find((x) => String(x).toUpperCase() === p) || p
    }
    const nameLike = intersection.find((c) => /CLIENT|TIERS|CT_|COMPTE/i.test(c))
    return nameLike || intersection[0] || null
  }

  async searchRead(_domain: any[] = [], fields: string[] = [], offset = 0, limit = 80): Promise<ERPRecord[]> {
    if (!this.pool) await this.authenticate()

    const sql = getMssql()
    const table = this.connector.table || 'FACTURE'
    const orderByField = this.connector.orderByField
    const orderBy = orderByField ? quoteQualifiedIdentifier(orderByField) : '(SELECT NULL)'

    const safeOffset = Number.isFinite(Number(offset)) ? Math.max(0, Number(offset)) : 0
    const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Number(limit)) : 80

    const normalizeTableName = (t: string) => {
      const raw = String(t || '').replace(/\[|\]/g, '').trim()
      const parts = raw.split('.').filter(Boolean)
      return String(parts[parts.length - 1] || raw).toUpperCase()
    }

    if (normalizeTableName(table) === 'FACTURE') {
      const headerCols = (await this.getTableColumns(table)).map((c) => String(c.name).toUpperCase())
      const detailsTable = this.connector.itemsMapping?.table || 'DETAILFACTURE'
      const detailCols = (await this.getTableColumns(detailsTable)).map((c) => String(c.name).toUpperCase())
      const clientCols = (await this.getTableColumns('CLIENTS')).map((c) => String(c.name).toUpperCase())

      const canJoinOnIdFacture = headerCols.includes('IDFACTURE') && detailCols.includes('IDFACTURE')
      const canJoinOnNumFacture = headerCols.includes('NUMFACTURE') && detailCols.includes('NUMFACTURE')
      const joinInvoiceField = canJoinOnIdFacture ? 'IDFACTURE' : (canJoinOnNumFacture ? 'NUMFACTURE' : null)

      const clientHasIdClient = clientCols.includes('IDCLIENT')
      const clientHasCodeClt = clientCols.includes('CODECLT')

      const relationField = String(this.connector.itemsMapping?.relationField || 'NUMFACTURE').trim()
      const requested = Array.isArray(fields) ? fields : []
      const selectFields = Array.from(
        new Set(
          [relationField, ...requested]
            .map((f) => String(f || '').trim())
            .filter(Boolean)
            .filter((f) => f.toLowerCase() !== 'items')
        )
      )

      const overrideClientFields = new Set(['NOMCLIENT', 'TEL_CLT', 'EMAIL_CLT', 'COMPTE_CONTRIBUABLE', 'CONDITION_VENTE'])
      const baseSelectParts = selectFields
        .filter((f) => !overrideClientFields.has(f.toUpperCase()))
        .filter((f) => headerCols.includes(f.toUpperCase()))
        .map((f) => `f.${quoteQualifiedIdentifier(f)} as ${quoteQualifiedIdentifier(f)}`)

      const canUseDetailsIdClient = !!joinInvoiceField && detailCols.includes('IDCLIENT')
      const useHeaderIdClient = headerCols.includes('IDCLIENT')

      const joins: string[] = []
      let idClientRef: string | null = null
      if (useHeaderIdClient) {
        idClientRef = `f.${quoteQualifiedIdentifier('IDCLIENT')}`
      } else if (canUseDetailsIdClient && joinInvoiceField) {
        joins.push(`
          LEFT JOIN (
            SELECT ${quoteQualifiedIdentifier(joinInvoiceField)} as INV_KEY, MAX(${quoteQualifiedIdentifier('IDCLIENT')}) as IDCLIENT
            FROM ${quoteQualifiedIdentifier(detailsTable)}
            GROUP BY ${quoteQualifiedIdentifier(joinInvoiceField)}
          ) ic
            ON ic.INV_KEY = f.${quoteQualifiedIdentifier(joinInvoiceField)}
        `)
        idClientRef = 'ic.IDCLIENT'
      }

      const joinClauses: string[] = []
      if (idClientRef && clientHasIdClient) {
        joinClauses.push(`ON (c.IDCLIENT = ${idClientRef} OR CAST(c.IDCLIENT AS NVARCHAR(255)) = CAST(${idClientRef} AS NVARCHAR(255)))`)
      }
      if (idClientRef && clientHasCodeClt) {
        joinClauses.push(`ON (
          c.CODECLT = CAST(${idClientRef} AS NVARCHAR(255))
          OR (
            ISNUMERIC(c.CODECLT) = 1
            AND ISNUMERIC(${idClientRef}) = 1
            AND CAST(c.CODECLT AS INT) = CAST(${idClientRef} AS INT)
          )
        )`)
      }
      if (joinClauses.length === 0) joinClauses.push(`ON 1 = 0`)

      // Optional ModeReglement join (by MO_CODE -> fetch MO_LIBELLE)
      const modeRegCols = (await this.getTableColumns('ModeRèglement')).map((c) => String(c.name).toUpperCase())
      const hasModeRegTable = modeRegCols.length > 0
      const canJoinModeReg = hasModeRegTable && headerCols.includes('MO_CODE') && modeRegCols.includes('MO_CODE')
      const modeRegJoin = canJoinModeReg
        ? `LEFT JOIN ${quoteQualifiedIdentifier('ModeRèglement')} m ON m.${quoteQualifiedIdentifier('MO_CODE')} = f.${quoteQualifiedIdentifier('MO_CODE')}`
        : ''

      const orderCol = (orderByField && headerCols.includes(String(orderByField).toUpperCase()))
        ? String(orderByField)
        : (headerCols.includes('DATEFACTURE') ? 'DATEFACTURE' : 'NUMFACTURE')
      const orderSql = `f.${quoteQualifiedIdentifier(orderCol)} DESC`

      const pageRange = { from: safeOffset + 1, to: safeOffset + safeLimit }

      for (let i = 0; i < joinClauses.length; i++) {
        const joinClause = joinClauses[i]
        const clientJoin = `
          LEFT JOIN ${quoteQualifiedIdentifier('CLIENTS')} c
            ${joinClause}
        `

        const pickClientExpr = (col: string): string | null => {
          const up = col.toUpperCase()
          const fHas = headerCols.includes(up)
          const cHas = clientCols.includes(up)
          if (fHas && cHas) return `COALESCE(f.${quoteQualifiedIdentifier(col)}, c.${quoteQualifiedIdentifier(col)}) as ${quoteQualifiedIdentifier(col)}`
          if (fHas) return `f.${quoteQualifiedIdentifier(col)} as ${quoteQualifiedIdentifier(col)}`
          if (cHas) return `c.${quoteQualifiedIdentifier(col)} as ${quoteQualifiedIdentifier(col)}`
          return null
        }

        const getClientWithSocieteFallback = (col: string) => {
          const up = col.toUpperCase()
          const fHas = headerCols.includes(up)
          const cHas = clientCols.includes(up)
          const sHas = clientCols.includes('SOCIETE')

          let baseExpr = ''
          if (fHas && cHas) baseExpr = `COALESCE(f.${quoteQualifiedIdentifier(col)}, c.${quoteQualifiedIdentifier(col)})`
          else if (fHas) baseExpr = `f.${quoteQualifiedIdentifier(col)}`
          else if (cHas) baseExpr = `c.${quoteQualifiedIdentifier(col)}`

          if (!baseExpr) return sHas ? `c.SOCIETE as ${quoteQualifiedIdentifier(col)}` : null

          if (sHas) {
            return `COALESCE(NULLIF(LTRIM(RTRIM(${baseExpr})), ''), c.SOCIETE) as ${quoteQualifiedIdentifier(col)}`
          }
          return `${baseExpr} as ${quoteQualifiedIdentifier(col)}`
        }

        const getBillingTypeExpr = () => {
          const cHas = clientCols.includes('IDTYPESOCIETE')
          if (!cHas) return `f.CONDITION_VENTE as CONDITION_VENTE`
          return `CASE WHEN c.IDTYPESOCIETE IS NOT NULL AND LTRIM(RTRIM(CAST(c.IDTYPESOCIETE AS NVARCHAR(255)))) <> '' THEN 'B2B' ELSE 'B2C' END as CONDITION_VENTE`
        }

        const clientSelectParts = [
          getClientWithSocieteFallback('NOMCLIENT'),
          getClientWithSocieteFallback('PRENOMS_CLT'),
          pickClientExpr('TEL_CLT'),
          pickClientExpr('EMAIL_CLT'),
          pickClientExpr('SOCIETE'),
          pickClientExpr('COMPTE_CONTRIBUABLE'),
          getBillingTypeExpr(),
        ].filter(Boolean) as string[]

        const pickModeRegExpr = (col: string): string | null => {
          const up = col.toUpperCase()
          const fHas = headerCols.includes(up)
          const mHas = modeRegCols.includes(up)
          if (!canJoinModeReg) {
            return fHas ? `f.${quoteQualifiedIdentifier(col)} as ${quoteQualifiedIdentifier(col)}` : null
          }
          if (fHas && mHas) return `COALESCE(f.${quoteQualifiedIdentifier(col)}, m.${quoteQualifiedIdentifier(col)}) as ${quoteQualifiedIdentifier(col)}`
          if (fHas) return `f.${quoteQualifiedIdentifier(col)} as ${quoteQualifiedIdentifier(col)}`
          if (mHas) return `m.${quoteQualifiedIdentifier(col)} as ${quoteQualifiedIdentifier(col)}`
          return null
        }
        const modeRegSelectParts = [
          pickModeRegExpr('MO_LIBELLE'),
        ].filter(Boolean) as string[]

        const selectList = [...baseSelectParts, ...clientSelectParts, ...modeRegSelectParts].join(', ') || 'f.*'
        const fromSql = `FROM ${quoteQualifiedIdentifier(table)} f ${joins.join('\n')} ${clientJoin} ${modeRegJoin}`

        const query = safeOffset === 0
          ? `SELECT TOP ${safeLimit} ${selectList} ${fromSql} ORDER BY ${orderSql}`
          : `
            SELECT ${selectList}
            FROM (
              SELECT ROW_NUMBER() OVER (ORDER BY ${orderSql}) AS rn, ${selectList}
              ${fromSql}
            ) t
            WHERE t.rn BETWEEN ${pageRange.from} AND ${pageRange.to}
            ORDER BY t.rn
          `

        const request = new sql.Request(this.pool)
        const res = await request.query(query)
        const rows = Array.isArray(res?.recordset) ? res.recordset : []
        const hasClient = rows.some((r: any) => r && r.NOMCLIENT !== null && r.NOMCLIENT !== undefined && String(r.NOMCLIENT).trim() !== '')
        if (hasClient || i === joinClauses.length - 1) return rows
      }
      return []
    }

    const tryQuery = async (fieldList: string) => {
      const query = safeOffset === 0
        ? `SELECT TOP ${safeLimit} ${fieldList} FROM ${quoteQualifiedIdentifier(table)} ORDER BY ${orderBy}`
        : `SELECT ${fieldList === '*' ? '*' : fieldList} FROM (SELECT ROW_NUMBER() OVER (ORDER BY ${orderBy}) AS rn, ${fieldList === '*' ? '*' : fieldList} FROM ${quoteQualifiedIdentifier(table)}) t WHERE t.rn BETWEEN ${safeOffset + 1} AND ${safeOffset + safeLimit} ORDER BY t.rn`
      const request = new sql.Request(this.pool)
      const res = await request.query(query)
      return Array.isArray(res?.recordset) ? res.recordset : []
    }

    const tryQueryWithClientJoin = async (fieldList: string, clientTable = 'CLIENTS') => {
      const headerCols = (await this.getTableColumns(table)).map((c) => c.name)
      const clientCols = (await this.getTableColumns(clientTable)).map((c) => c.name)
      const joinKey = this.chooseJoinKey(headerCols, clientCols)
      if (!joinKey) return null

      const headerSet = new Set(headerCols.map((c) => c.toUpperCase()))
      const clientSet = new Set(clientCols.map((c) => c.toUpperCase()))

      const buildSelectList = (): string => {
        if (fieldList === '*') {
          const neededClientFields = (Array.isArray(fields) ? fields : [])
            .map((f) => String(f || '').trim())
            .filter(Boolean)
            .filter((f) => !headerSet.has(f.toUpperCase()) && clientSet.has(f.toUpperCase()))
            .slice(0, 50)
            .map((f) => `c.${quoteQualifiedIdentifier(f)} as ${quoteQualifiedIdentifier(f)}`)
          const extras = neededClientFields.length > 0 ? `, ${neededClientFields.join(', ')}` : ''
          return `f.*${extras}`
        }

        const resolved = (Array.isArray(fields) ? fields : []).map((f) => String(f || '').trim()).filter(Boolean)
        const selectParts = resolved.map((f) => {
          const up = f.toUpperCase()
          if (headerSet.has(up)) return `f.${quoteQualifiedIdentifier(f)} as ${quoteQualifiedIdentifier(f)}`
          if (clientSet.has(up)) return `c.${quoteQualifiedIdentifier(f)} as ${quoteQualifiedIdentifier(f)}`
          return null
        }).filter(Boolean) as string[]
        return selectParts.length > 0 ? selectParts.join(', ') : 'f.*'
      }

      const selectList = buildSelectList()
      const fromSql = `
        ${quoteQualifiedIdentifier(table)} f
        LEFT JOIN ${quoteQualifiedIdentifier(clientTable)} c
          ON f.${quoteQualifiedIdentifier(joinKey)} = c.${quoteQualifiedIdentifier(joinKey)}
      `
      const orderSql = `f.${orderByField ? quoteQualifiedIdentifier(orderByField) : quoteQualifiedIdentifier(joinKey)}`
      const query = safeOffset === 0
        ? `SELECT TOP ${safeLimit} ${selectList} FROM ${fromSql} ORDER BY ${orderSql}`
        : `SELECT ${selectList === '*' ? '*' : selectList} FROM (SELECT ROW_NUMBER() OVER (ORDER BY ${orderSql}) AS rn, ${selectList === '*' ? '*' : selectList} FROM ${fromSql}) t WHERE t.rn BETWEEN ${safeOffset + 1} AND ${safeOffset + safeLimit} ORDER BY t.rn`
      const request = new sql.Request(this.pool)
      const res = await request.query(query)
      return Array.isArray(res?.recordset) ? res.recordset : []
    }

    try {
      if (Array.isArray(fields) && fields.length > 0) {
        const fieldList = quoteFieldList(fields)
        const base = await tryQuery(fieldList)
        console.log("base");

        const headerCols = (await this.getTableColumns(table)).map((c) => c.name.toUpperCase())
        const needsJoin = fields.some((f) => !headerCols.includes(String(f || '').toUpperCase()))
        if (!needsJoin) return base
        try {
          const withJoin = await tryQueryWithClientJoin('*')
          return withJoin || base
        } catch {
          return base
        }
      }
      return await tryQuery('*')
    } catch {
      try {
        const withJoin = await tryQueryWithClientJoin('*')
        if (withJoin) return withJoin
      } catch { }
      return await tryQuery('*')
    }
  }

  async readItems(record: ERPRecord, itemsMapping: ItemsMapping, full = false): Promise<Item[]> {
    if (!this.pool) await this.authenticate()

    const sql = getMssql()
    const itemsTable = itemsMapping.table
    const configuredRelationField = itemsMapping.relationField
    const relationValueFromConfig = record?.[configuredRelationField]

    const relationField = configuredRelationField
    const relationValue = relationValueFromConfig

    // console.log("relationField: ", relationField);
    // console.log("relationValue: ", relationValue);
    // const relationValue = 'N° 24350S027/12133'

    const safeFields = Array.isArray(itemsMapping.fields) && itemsMapping.fields.length > 0 ? itemsMapping.fields : []
    const fieldList = safeFields.length > 0 ? quoteFieldList(safeFields) : '*'

    const tryQuery = async (fieldList: string) => {
      const query = `SELECT ${fieldList} FROM ${itemsTable} WHERE ${relationField} = @relId`

      const request = new sql.Request(this.pool)

      request.input('relId', sql.Int, parseInt(relationValue))
      const res = await request.query(query)
      return Array.isArray(res?.recordset) ? res.recordset : []
    }

    let lines: any[] = []
    try {
      lines = await tryQuery(fieldList)
    } catch {
      try {
        lines = await tryQuery('*')
      } catch (err) {
        console.log(err);
        return []
      }
    }

    const items: Item[] = lines.map((line: any) => {
      const item: any = full ? line : {}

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

      item.reference = item.reference.trim();

      return item as Item
    })

    return items
    // return []
  }

  async write(_id: number, _fields: Record<string, any>): Promise<boolean> {
    throw new Error('Write not supported for SIPEF SYS')
  }

  async close(): Promise<void> {
    if (this.pool) {
      try { await this.pool.close() } catch { }
      this.pool = null
    }
  }
}
