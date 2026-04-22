// Types pour l'interface utilisateur (simplifiés depuis main/erp/types.ts)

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
  model?: string
  table?: string
  fields: string[]
  fieldMapping: Record<string, string>
  itemsMapping?: {
    table: string
    relationField: string
    fields: string[]
    mapping: Record<string, string>
    transformations?: Record<string, string>
  }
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
