import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
import type { ERPConfig, Connector } from './erp-types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Format a Date to Odoo expected datetime string in UTC: 'YYYY-MM-DD HH:MM:SS'
export function formatOdooDatetime(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0')
  const yyyy = date.getUTCFullYear()
  const mm = pad(date.getUTCMonth() + 1)
  const dd = pad(date.getUTCDate())
  const hh = pad(date.getUTCHours())
  const mi = pad(date.getUTCMinutes())
  const ss = pad(date.getUTCSeconds())
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`
}

export async function checkERPConfigCompleteness(cfg: any): Promise<{ complete: boolean, missing: string[], connector?: Connector | null }> {
  try {
    // Nouvelle structure ERP
    if (cfg?.erpType && cfg?.erpVersion && cfg?.connectorId) {
      const connection = cfg.connection || {}
      const apiKeyOk = !!(cfg?.apiKey && cfg.apiKey.trim() !== '')

      let connector: Connector | null = null
      try {
        const connectorsRes = await (window as any).ipc.invoke('get-available-connectors')
        const connectors = connectorsRes?.ok ? connectorsRes.connectors || [] : []
        connector = (connectors.find((c: any) => c.connectorId === cfg.connectorId) || null) as Connector | null
      } catch {
        connector = null
      }

      const hasConnectionFields = Object.keys(connection).length > 0
      let hasRequiredFields = false
      const missing: string[] = []

      if (cfg.erpType === 'sap') {
        const baseUrl = connection.baseUrl
        const authType = (connection.authType || 'basic').toLowerCase()
        if (!baseUrl) missing.push('Base URL')
        if (authType === 'basic') {
          if (!connection.username) missing.push('Username')
          if (!connection.password) missing.push('Password')
          hasRequiredFields = !!(baseUrl && connection.username && connection.password)
        } else if (authType === 'oauth2') {
          if (!connection.tokenUrl) missing.push('Token URL')
          if (!connection.clientId) missing.push('Client ID')
          if (!connection.clientSecret) missing.push('Client Secret')
          hasRequiredFields = !!(baseUrl && connection.tokenUrl && connection.clientId && connection.clientSecret)
        } else if (authType === 'apikey' || authType === 'apiKey') {
          if (!connection.apiKeyHeader) missing.push('API Key Header')
          if (!connection.apiKeyValue) missing.push('API Key Value')
          hasRequiredFields = !!(baseUrl && connection.apiKeyHeader && connection.apiKeyValue)
        } else {
          hasRequiredFields = !!baseUrl
        }
      } else if (connector && connector.connectionFields) {
        const fields = connector.connectionFields
        const requiredEntries = Object.entries(fields).filter(([_, cfg]: any) => !!cfg?.required)
        hasRequiredFields = requiredEntries.every(([key]) => {
          const v = (connection as any)[key]
          const ok = v !== undefined && v !== null && String(v).trim() !== ''
          if (!ok) missing.push((fields as any)[key]?.label || key)
          return ok
        })
      } else {
        const hostOk = !!(connection.host || connection.server)
        const dbOk = !!(connection.db || connection.database)
        if (!hostOk) missing.push('Host')
        if (!dbOk) missing.push('Database')
        hasRequiredFields = hostOk && dbOk
      }

      const complete = hasConnectionFields && hasRequiredFields && apiKeyOk
      return { complete, missing, connector }
    }

    // Ancienne structure (compatibilité)
    const oldOk = !!(
      cfg?.host &&
      cfg?.port &&
      cfg?.port > 0 &&
      cfg?.db &&
      cfg?.user &&
      cfg?.password &&
      cfg?.apiKey &&
      (cfg?.model || 'invoice.fne')
    )
    const missingOld: string[] = []
    if (!cfg?.host) missingOld.push('Host')
    if (!(cfg?.port && cfg.port > 0)) missingOld.push('Port')
    if (!cfg?.db) missingOld.push('Database')
    if (!cfg?.user) missingOld.push('User')
    if (!cfg?.password) missingOld.push('Password')
    if (!cfg?.apiKey) missingOld.push('Clé API')
    return { complete: oldOk, missing: missingOld, connector: null }
  } catch {
    return { complete: false, missing: ['Erreur de vérification'], connector: null }
  }
}
