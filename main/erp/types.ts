import { InvoiceItem, Item } from '../../renderer/lib/types'

export type ERPType = 'odoo' | 'sage-100' | 'sap' | 'sipef-sys'

export type ConnectionFieldType = 'string' | 'number' | 'password'

export type ConnectionField = {
  type: ConnectionFieldType
  label: string
  required: boolean
  placeholder?: string
  default?: string | number
}

export type ConnectionFields = Record<string, ConnectionField>

export type TaxMapping = {
  taxField: string
  taxNameMapping?: Record<string, string[]>
  customTaxFields?: string[]
}

export type ItemsMapping = {
  table: string
  relationField: string
  fields: string[]
  mapping: Record<string, string>
  transformations?: Record<string, string>
  defaults?: Record<string, any>
  taxMapping?: TaxMapping
}

export type Connector = {
  erpType: ERPType
  erpVersion: string
  connectorId: string
  name: string
  description: string
  connectionType?: 'xmlrpc' | 'odbc' | 'mssql' | 'postgres' | 'mysql' | 'hana' | 'sqlite'
  connectionFields: ConnectionFields
  externalConnectionType?: 'mssql' | 'postgres' | 'mysql' | 'hana' | 'sqlite'
  externalDatabase?: string
  model?: string // Pour Odoo
  table?: string // Pour Sage 100
  fields: string[]
  fieldMapping: Record<string, string>
  itemsMapping?: ItemsMapping
  transformations?: Record<string, string>
  defaults?: Record<string, any>
}

export type ERPConfig = {
  erpType: ERPType
  erpVersion: string
  connectorId: string
  connection: Record<string, any>
  apiKey: string
  pointOfSale: string
  establishment: string
  commercialMessage?: string | null
  footer?: string | null
  stickerConfig?: {
    x: number
    y: number
    scale: number
  }
}

export type ERPRecord = Record<string, any>

export interface ERPClient {
  authenticate(): Promise<void>
  searchRead(domain?: any[], fields?: string[], offset?: number, limit?: number): Promise<ERPRecord[]>
  readItems(record: ERPRecord, itemsMapping: ItemsMapping, full?: boolean): Promise<Item[]>
  write(id: number, fields: Record<string, any>): Promise<boolean>
}

export type { Item }
