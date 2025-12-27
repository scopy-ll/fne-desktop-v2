import { InvoiceItem, Item } from '../../renderer/lib/types-2'
import { Connector, ERPRecord } from './types'

export class ERPMapper {
  static mapRecordToInvoiceItem(record: ERPRecord, connector: Connector, items: Item[] = []): InvoiceItem {
    const invoiceItem: any = {}

    // Appliquer le mapping des champs
    for (const [targetField, sourceField] of Object.entries(connector.fieldMapping)) {
      const value = this.getNestedValue(record, sourceField)
      const transformation = connector.transformations?.[targetField]
      invoiceItem[targetField] = this.transformValue(value, transformation, targetField)
    }

    // Appliquer les valeurs par défaut
    if (connector.defaults) {
      for (const [field, defaultValue] of Object.entries(connector.defaults)) {
        if (invoiceItem[field] === undefined || invoiceItem[field] === null) {
          invoiceItem[field] = defaultValue
          // console.log('field', field, 'defaultValue', defaultValue)
        }
      }
    }

    // Ajouter les items
    invoiceItem.items = items

    // console.log('invoiceItem', invoiceItem.establishment)

    return invoiceItem as InvoiceItem
  }

  static getNestedValue(obj: any, path: string): any {
    if (!obj || !path) return undefined

    return path.split('.').reduce((current, key) => {
      if (current === null || current === undefined) {
        return undefined
      }

      if (typeof current !== 'object') {
        return undefined
      }

      // Gérer les Many2one d'Odoo qui sont des tuples [id, name]
      if (Array.isArray(current[key]) && current[key].length === 2 && typeof current[key][0] === 'number') {
        return current[key][1] // Retourner le nom (display_name)
      }

      // Gérer les relations Many2one simples
      if (Array.isArray(current[key]) && current[key].length > 0) {
        return current[key]
      }

      return current[key]
    }, obj)
  }

  static transformValue(value: any, transformation?: string, fieldName?: string): any {
    // Gérer les valeurs false d'Odoo
    if (value === false) {
      return null
    }

    if (value === null || value === undefined) {
      return null
    }

    if (!transformation) {
      return value
    }

    switch (transformation) {
      case 'number':
        {
          const n = Number(value)
          return isNaN(n) ? ERPMapper.stableIntFromString(String(value)) : n
        }

      case 'number|null':
        {
          if (value === false || value === null || value === undefined) return null
          const n2 = Number(value)
          return isNaN(n2) ? ERPMapper.stableIntFromString(String(value)) : n2
        }

      case 'boolean':
        if (typeof value === 'boolean') return value
        if (value === 'true' || value === 'True' || value === 1) return true
        if (value === 'false' || value === 'False' || value === 0) return false
        return Boolean(value)

      case 'string':
        return String(value || '')

      case 'move_type_transform':
        // Transformer move_type d'Odoo en invoiceType
        // 'out_invoice' -> 'sale', 'in_invoice' -> 'purchase', etc.
        if (typeof value === 'string') {
          if (value === 'out_invoice' || value === 'out_refund') {
            return 'sale'
          } else if (value === 'in_invoice' || value === 'in_refund') {
            return 'purchase'
          }
          // Si c'est déjà une valeur valide, la retourner
          return value
        }
        return value || 'sale'

      default:
        return value
    }
  }

  static stableIntFromString(s: string): number {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = (h >>> 0) * 16777619
    }
    return h >>> 0
  }

  static validateMapping(connector: Connector): { valid: boolean; errors: string[] } {
    const errors: string[] = []
    const requiredFields = [
      'invoiceType',
      'paymentMethod',
      'template',
      'isRne',
      'clientCompanyName',
      'clientPhone',
      'clientEmail',
      'pointOfSale',
      'establishment',
      'foreignCurrencyRate',
      'items',
    ]

    // Vérifier que tous les champs requis sont mappés
    for (const field of requiredFields) {
      if (field === 'items') {
        // Items est géré séparément via itemsMapping
        if (!connector.itemsMapping) {
          errors.push(`Le mapping des items (itemsMapping) est requis`)
        }
      } else if (!connector.fieldMapping[field]) {
        errors.push(`Le champ requis '${field}' n'est pas mappé`)
      }
    }

    // Vérifier que itemsMapping est complet si présent
    if (connector.itemsMapping) {
      const requiredItemFields = ['description', 'quantity', 'amount']
      for (const field of requiredItemFields) {
        if (!connector.itemsMapping.mapping[field]) {
          errors.push(`Le champ item requis '${field}' n'est pas mappé dans itemsMapping`)
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  }
}

