/* eslint-disable @typescript-eslint/no-var-requires */
const xmlrpc = require('xmlrpc')
import { URL } from 'url'
import { BaseERPClient } from './base'
import { ERPRecord, ItemsMapping, Item } from '../types'

export class OdooClient extends BaseERPClient {
  private url: string
  private db: string
  private username: string
  private password: string
  private uid: number | null = null
  private common: any
  private object: any

  constructor(connector: any, config: Record<string, any>) {
    super(connector, config)

    const host = config.host || 'localhost'
    const port = config.port || 8069
    this.url = config.url || `http://${host}:${port}`
    this.db = config.db
    this.username = config.user || config.username || ''
    this.password = config.password

    const u = new URL(this.url)
    const protocol = u.protocol.replace(':', '')
    const hostname = u.hostname
    const portNum = u.port ? Number(u.port) : protocol === 'https' ? 443 : 80
    const path = u.pathname.replace(/\/$/, '')

    this.common = xmlrpc.createClient({ host: hostname, port: portNum, path: `${path}/xmlrpc/2/common` })
    this.object = xmlrpc.createClient({ host: hostname, port: portNum, path: `${path}/xmlrpc/2/object` })
  }

  async authenticate(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.common.methodCall('authenticate', [this.db, this.username, this.password, {}], (err: any, uid: any) => {
        if (err) return reject(err)
        if (!uid) return reject(new Error('Authentication failed'))
        this.uid = Number(uid)
        resolve()
      })
    })
  }

  async searchRead(domain: any[] = [], fields: string[] = [], offset = 0, limit = 80): Promise<ERPRecord[]> {
    return new Promise(async (resolve, reject) => {
      try {
        if (!this.uid) await this.authenticate()
        const model = this.connector.model || 'account.move'

        const cleanFields = fields.filter(f =>
          f !== 'payment_method_id' &&
          f !== 'template_id' &&
          f !== 'is_rne' &&
          f !== 'rne' &&
          f !== 'pos_session_id' &&
          f !== 'footer' &&
          f !== 'amount_discount' &&
          f !== 'pos_session_id.name'
        );

        // Filtrer les champs pour ne garder que les champs de base (pas les champs imbriqués)
        // Les champs imbriqués comme "partner_id.vat" doivent être chargés via la relation
        const relationFields = new Set<string>()

        // Extraire les relations à charger
        cleanFields.forEach(f => {
          if (f.includes('.')) {
            const parts = f.split('.')
            if (parts.length > 0) {
              relationFields.add(parts[0])
            }
          }
        })

        const params = [
          this.db,
          this.uid,
          this.password,
          model,
          'search_read',
          [domain],
          { fields: [], offset, limit, order: 'create_date desc' },
        ]
        this.object.methodCall('execute_kw', params, (err: any, res: any) => {
          if (err) return reject(err)

          // Pour chaque enregistrement, charger les relations si nécessaire
          const records = Array.isArray(res) ?
            res.filter(d => (!d.origin_payment_id || d.name != d.origin_payment_id[1]) && d.payment_state == 'paid')
            : [];

          // console.log("----RECORDS----", records);

          // Charger les relations pour chaque enregistrement
          Promise.all(records.map(async (record: any) => {

            // establishment
            record.company_id = record.company_id[1];

            // payment method
            if (this.connector.paymentMapping) {
              if (Array.isArray(record[this.connector.paymentMapping.relationField]) && record[this.connector.paymentMapping.relationField].length > 0) {
                const paymentParams = [
                  this.db,
                  this.uid,
                  this.password,
                  this.connector.paymentMapping.table,
                  'read',
                  [[record[this.connector.paymentMapping.relationField][0]]],
                  { fields: [] },
                ];
                const paymentMethod = await this.makCall(paymentParams);
                if (Array.isArray(paymentMethod) && paymentMethod.length > 0) {
                  const method = paymentMethod[0];
                  record.payment_method_id = method.journal_id[1];
                }
              }
            }

            // currency and rate
            const items: any[] = await this.readItems(record, this.connector.itemsMapping, true);
            if (items.length > 0) {
              // console.log('----ITEMS----', items);

              record.currency_id = items[0].currency_id[1];
              record.currency_rate = items[0].currency_rate;
            }

            // relations
            for (const relationField of Array.from(relationFields)) {
              if (record[relationField] && Array.isArray(record[relationField]) && record[relationField].length > 0) {
                const relationId = record[relationField][0] // ID de la relation

                // Déterminer le modèle de la relation (simplifié, à améliorer)
                let relationModel = ''
                if (relationField === 'partner_id') relationModel = 'res.partner';

                if (relationModel) {
                  try {
                    const relationParams = [
                      this.db,
                      this.uid,
                      this.password,
                      relationModel,
                      'read',
                      [[relationId]],
                      { fields: [] },
                    ]

                    const resRel = await this.makCall(relationParams);
                    if (Array.isArray(resRel) && resRel.length > 0) {
                      record[relationField] = resRel[0]

                      if (relationField === 'partner_id') {
                        const partnerType = record[relationField].company_type;
                        record.template_id = partnerType == 'company' ? "B2B" : "B2C";
                      }
                    }
                  } catch (err) {
                    // Ignorer les erreurs de chargement de relation
                    console.warn(`Failed to load relation ${relationField}:`, err)
                  }
                }
              }
            }

            return record
          })).then((enrichedRecords) => {
            resolve(enrichedRecords)
          }).catch(reject)
        })
      } catch (err) {
        reject(err)
      }
    })
  }

  async readItems(record: ERPRecord, itemsMapping: ItemsMapping, full?: boolean): Promise<Item[]> {
    return new Promise(async (resolve, reject) => {
      try {
        if (!this.uid) await this.authenticate()

        const lineParams = [
          this.db,
          this.uid,
          this.password,
          itemsMapping.table,
          'read',
          [record[itemsMapping.relationField]],
          { fields: [] },
        ]

        this.object.methodCall('execute_kw', lineParams, (err: any, lines: any) => {
          if (err) return reject(err)

          // Charger les taxes pour chaque ligne si nécessaire
          Promise.all((Array.isArray(lines) ? lines : []).map(async (line: any) => {
            const item: any = full ? line : {};

            // Mapper les champs de base
            for (const [targetField, sourceField] of Object.entries(itemsMapping.mapping)) {
              const value = this.getNestedValue(line, sourceField)
              const transformation = itemsMapping.transformations?.[targetField]
              item[targetField] = this.transformValue(value, transformation)
            }

            // Mapper les taxes si taxMapping est défini
            if (itemsMapping.taxMapping && line[itemsMapping.taxMapping.taxField]) {
              let taxIds: number[] = []
              const taxFieldValue = line[itemsMapping.taxMapping.taxField]

              // Gérer les Many2many d'Odoo qui peuvent être :
              // - Un tableau d'IDs : [1, 2, 3]
              // - Un tableau de tuples : [[1, "Name1"], [2, "Name2"]]
              if (Array.isArray(taxFieldValue)) {
                if (taxFieldValue.length > 0) {
                  // Si c'est un tableau de tuples [[id, name], ...]
                  if (Array.isArray(taxFieldValue[0])) {
                    taxIds = taxFieldValue.map((tuple: any[]) => tuple[0]).filter((id: any) => typeof id === 'number')
                  } else {
                    // Sinon c'est un tableau d'IDs
                    taxIds = taxFieldValue.filter((id: any) => typeof id === 'number')
                  }
                }
              }

              if (taxIds.length > 0) {
                // Charger les détails des taxes
                const taxDetails = await this.loadTaxDetails(taxIds, itemsMapping.taxMapping.customTaxFields || [])

                // Mapper les taxes selon la configuration
                const { taxes, customTaxes } = this.mapTaxes(
                  taxDetails,
                  itemsMapping.taxMapping.taxNameMapping || {}
                )

                item.taxes = taxes
                item.customTaxes = customTaxes
              } else {
                item.taxes = 'TVA'
                item.customTaxes = null
              }
            } else {
              // Valeurs par défaut pour taxes
              item.taxes = 'TVA'
              item.customTaxes = null
            }

            return item as Item
          })).then((items) => {
            resolve(items)
          }).catch(reject)
        })
      } catch (err) {
        reject(err)
      }
    })
  }

  async makCall(params: any[]): Promise<any> {
    return new Promise((resolve, reject) => {
      this.object.methodCall('execute_kw', params, (err: any, res: any) => {
        if (err) return reject(err)
        resolve(res)
      })
    })
  }

  private async loadTaxDetails(taxIds: number[], customFields: string[]): Promise<any[]> {
    return new Promise((resolve, reject) => {
      if (taxIds.length === 0) {
        return resolve([])
      }

      const fields = ['name', 'amount', ...customFields]
      const params = [
        this.db,
        this.uid,
        this.password,
        'account.tax',
        'read',
        [taxIds],
        { fields },
      ]

      this.object.methodCall('execute_kw', params, (err: any, taxes: any) => {
        if (err) {
          console.warn('Failed to load tax details:', err)
          return resolve([])
        }
        resolve(Array.isArray(taxes) ? taxes : [])
      })
    })
  }

  private mapTaxes(
    taxDetails: any[],
    taxNameMapping: Record<string, string[]>
  ): { taxes: string; customTaxes: any[] | null } {
    if (taxDetails.length === 0) {
      return { taxes: 'TVA', customTaxes: null }
    }

    // Chercher une correspondance dans taxNameMapping
    for (const tax of taxDetails) {
      const taxName = tax.name || ''

      for (const [mappedTax, patterns] of Object.entries(taxNameMapping)) {
        if (patterns.some(pattern => taxName.toLowerCase().includes(pattern.toLowerCase()))) {
          // Taxe standard trouvée
          return { taxes: mappedTax, customTaxes: null }
        }
      }
    }

    // Aucune correspondance trouvée, créer des customTaxes
    const customTaxes = taxDetails.map(tax => ({
      name: tax.name || 'Tax',
      amount: typeof tax.amount === 'number' ? tax.amount : 0,
    }))

    return { taxes: 'TVA', customTaxes: customTaxes.length > 0 ? customTaxes : null }
  }

  async write(id: number, fields: Record<string, any>): Promise<boolean> {
    return new Promise(async (resolve, reject) => {
      try {
        if (!this.uid) await this.authenticate()
        const model = this.connector.model || 'account.move'
        const params = [this.db, this.uid, this.password, model, 'write', [[id], fields]]
        this.object.methodCall('execute_kw', params, (err: any, res: any) => {
          if (err) return reject(err)
          resolve(true)
        })
      } catch (err) {
        reject(err)
      }
    })
  }

  private getNestedValue(obj: any, path: string): any {
    if (!obj || !path) return undefined

    const parts = path.split('.')
    let current = obj

    for (const key of parts) {
      if (current === null || current === undefined) {
        return undefined
      }

      if (typeof current !== 'object') {
        return undefined
      }

      // Gérer les Many2one qui sont des tuples [id, name]
      if (Array.isArray(current[key]) && current[key].length === 2 && typeof current[key][0] === 'number') {
        current = current[key][1] // Utiliser le nom (display_name)
      } else if (current[key] && typeof current[key] === 'object' && !Array.isArray(current[key])) {
        // Si c'est un objet (relation chargée), continuer la navigation
        current = current[key]
      } else {
        current = current[key]
      }
    }

    return current
  }
}

