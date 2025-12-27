import { ERPClient, ERPRecord, ItemsMapping, Item } from '../types'

export abstract class BaseERPClient implements ERPClient {
  protected connector: any
  protected config: Record<string, any>

  constructor(connector: any, config: Record<string, any>) {
    this.connector = connector
    this.config = config
  }

  abstract authenticate(): Promise<void>
  abstract searchRead(domain?: any[], fields?: string[], offset?: number, limit?: number): Promise<ERPRecord[]>
  abstract readItems(record: ERPRecord, itemsMapping: ItemsMapping, full?: boolean): Promise<Item[]>
  abstract write(id: number, fields: Record<string, any>): Promise<boolean>

  protected transformValue(value: any, transformation?: string): any {
    if (value === false || value === null || value === undefined) {
      return null
    }

    if (!transformation) {
      return value
    }

    switch (transformation) {
      case 'number':
        return Number(value) || 0
      case 'number|null':
        return value === false || value === null ? null : Number(value) || null
      case 'positive number|null':
        return value === false || value === null ? null : Number(value) < -1 * Number(value) ? null : Number(value) || null
      case 'boolean':
        return Boolean(value)
      case 'string':
        return String(value || '')
      default:
        return value
    }
  }
}

