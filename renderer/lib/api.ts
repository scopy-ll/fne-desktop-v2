// Client API (authentication, certification)
// type Config = {
//   host: string
//   port: number
//   db: string
//   user: string
//   password: string
// }

import { InvoiceItem, User, Workstation } from "./types"

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || ''

const TOKEN_KEY = 'auth_token'
const USER_KEY = 'auth_user'
// const CONFIG_KEY = 'odoo_config'

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, '')
  const p = path.startsWith('/') ? path : `/${path}`
  return `${b}${p}`
}

export async function authLogin(username: string, password: string) {
  if (!BASE_URL) {
    throw new Error('NEXT_PUBLIC_BASE_URL non défini')
  }
  const url = joinUrl(BASE_URL, '/customer-auth/login')

  let deviceUid: string | undefined
  try {
    const uidRes = await (window as any)?.ipc?.invoke?.('get-device-uid')
    if (uidRes && uidRes.ok && uidRes.uid) {
      deviceUid = String(uidRes.uid)
    }
  } catch { }

  const payload: any = { username, password }
  payload.mac_address = deviceUid || 'none'

  // console.log('deviceUid', deviceUid);

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '')
    let message = `Authentification échouée (${res.status})`
    if (bodyText) {
      try {
        const err = JSON.parse(bodyText)
        message = err?.message || message
      } catch {
        message = bodyText || message
      }
    }
    throw new Error(message)
  }

  const data = await res.json().catch(() => ({}))
  const token: string | undefined = data.authToken
  let user: User = null

  if (!token) {
    throw new Error('Réponse de login sans token')
  }

  // Save token immediately
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch (e) {
    console.warn('Échec de sauvegarde token', e)
  }

  // Fetch connected user from /auth/me
  try {
    const meUrl = joinUrl(BASE_URL, '/customer-auth/me')
    const meRes = await fetch(meUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    })
    if (meRes.ok) {
      user = await meRes.json().catch(() => user)
      try {
        const deviceUid =
          (user && user.mac_address) || null
        if (deviceUid) {
          await (window as any)?.ipc?.invoke?.('set-device-uid', String(deviceUid))
        }
      } catch { }
    } else {
      const errText = await meRes.text().catch(() => '')
      let msg = `Chargement du profil échoué (${meRes.status})`
      if (errText) {
        try {
          const err = JSON.parse(errText)
          msg = err?.message || msg
        } catch {
          msg = errText || msg
        }
      }
      console.warn(msg)
    }
  } catch (e) {
    console.warn('Erreur lors de la récupération du profil:', e)
  }

  // Persist user (fallback to username if unavailable)
  try {
    const toStore = user ?? { username }
    localStorage.setItem(USER_KEY, JSON.stringify(toStore))
  } catch (e) {
    console.warn('Échec de sauvegarde user', e)
  }

  return { token, user }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch (e) {
    return null
  }
}

export function getUser<T = any>(): T | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as T) : null
  } catch (e) {
    return null
  }
}

export function logout() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch { }
}

export async function verifyConfigCode(code: string): Promise<boolean> {
  const token = getToken()
  if (!token) throw new Error('Non authentifié')
  if (!BASE_URL) throw new Error('NEXT_PUBLIC_BASE_URL non défini')

  const url = joinUrl(BASE_URL, '/customer-config/verify-code')
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ code }),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.message || 'Code incorrect')
  }

  const data = await res.json()
  console.log("DATA", data);
  
  return !!data.ok || data.status === 'success' || !!data.valid
}

export async function fetchLicenceOffers() {
  const token = getToken()
  if (!token) throw new Error('Non authentifié')
  if (!BASE_URL) throw new Error('NEXT_PUBLIC_BASE_URL non défini')

  const url = joinUrl(BASE_URL, '/customer-licence/offres')
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '')
    let message = `Récupération des offres échouée (${res.status})`
    if (bodyText) {
      try {
        const err = JSON.parse(bodyText)
        message = err?.message || message
      } catch {
        message = bodyText || message
      }
    }
    throw new Error(message)
  }

  return await res.json()
}


const CERTIFY_URL = process.env.NEXT_PUBLIC_CERTIFY_URL || 'scopy/'

export async function sendForCertification(invoice: InvoiceItem) {
  const token = getToken()
  const user = getUser<any>()
  let apiKey: string | undefined
  let cfgExtras: any = {}
  try {
    const c = await (window as any)?.ipc?.invoke?.('get-config')
    apiKey = c?.apiKey
    cfgExtras = {
      pointOfSale: c?.pointOfSale,
      establishment: c?.establishment,
      commercialMessage: c?.commercialMessage,
      footer: c?.footer,
    }
  } catch { }

  // console.log('---user---', user);

  const baseHeaders: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  }

  const lUrl = joinUrl(BASE_URL, '/customer-licence/verify')
  // Step 1: verify licence
  const verifyRes = await fetch(`${lUrl}?customer_id=${user?.customer_id}`, {
    method: 'GET',
    headers: baseHeaders
  })
  if (!verifyRes.ok) {
    const bodyText = await verifyRes.text().catch(() => '')
    let message = `Licence invalide (${verifyRes.status})`
    if (bodyText) {
      try {
        const err = JSON.parse(bodyText)
        message = err?.message || message
      } catch {
        message = bodyText || message
      }
    }
    throw new Error(message)
  }

  // Step 2: send invoice to external certification API
  if (!CERTIFY_URL) {
    throw new Error('Endpoint de certification non configuré')
  }

  // Payment method mapping (MO_LIBELLE -> API expected values)
  const mapPaymentMethod = (method: string): string => {
    const m = String(method || '').toUpperCase().trim()
    if (m === 'ESPECE') return 'cash'
    if (m === 'CHEQUE') return 'check'
    if (m === 'VIREMENT') return 'transfer'
    if (m === 'TRAITE') return 'deferred'
    if (m === 'MOBILE MONEY' || m === 'MOBILEMONEY') return 'mobile-money'
    if (m.includes('CARTE')) return 'card'
    return method // fallback to original if no match
  }

  const body: any = {
    ...invoice,
    paymentMethod: mapPaymentMethod(invoice.paymentMethod),
    // isRne: invoice.isRne ? 'true' : 'false',
    isRne: invoice.isRne,
    pointOfSale: (cfgExtras.pointOfSale || invoice.pointOfSale || 'Caisse 1'),
    establishment: (cfgExtras.establishment || invoice.establishment || 'FNE'),
    commercialMessage: (cfgExtras.commercialMessage ?? invoice.commercialMessage ?? null),
    footer: (cfgExtras.footer ?? invoice.footer ?? null),
    items: (invoice.items || []).map((item: any) => ({
      ...item,
      taxes: Array.isArray(item.taxes) ? item.taxes : [item.taxes],
    })),
  };
  console.log('---body---', body);

  baseHeaders['Authorization'] = `Bearer ${apiKey}`
  const certifyRes = await fetch(CERTIFY_URL, {
    method: 'POST',
    headers: baseHeaders,
    body: JSON.stringify(body),
  })
  if (!certifyRes.ok) {
    const bodyText = await certifyRes.text().catch(() => '')

    let message = `Certification échouée (${certifyRes.status})`
    if (bodyText) {
      try {
        const err = JSON.parse(bodyText)
        message = err?.message || message
      } catch {
        message = bodyText || message
      }
    }
    throw new Error(message)
  }

  const data = await certifyRes.json().catch(() => user)

  baseHeaders['Authorization'] = `Bearer ${token}`
  const registerUrl = joinUrl(BASE_URL, '/customer-certification/faire-une')
  const registerRes = await fetch(registerUrl, {
    method: 'POST',
    headers: baseHeaders,
    body: JSON.stringify({}),
  })
  if (!registerRes.ok) {
    const bodyText = await registerRes.text().catch(() => '')
    let message = `Enregistrement de la certification échoué (${registerRes.status})`
    if (bodyText) {
      try {
        const err = JSON.parse(bodyText)
        message = err?.message || message
      } catch {
        message = bodyText || message
      }
    }
    throw new Error(message)
  }

  return { ok: true, data }
}

export async function fetchWorkstations(): Promise<{ list: Workstation[], remaining: number, mainWorkstation: Workstation | null }> {
  if (!BASE_URL) {
    throw new Error('NEXT_PUBLIC_BASE_URL non défini')
  }
  const token = getToken()
  // console.log(token);

  const url = joinUrl(BASE_URL, '/customer-wks/obtenir-tous')
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(txt || `HTTP ${res.status}`)
  }
  const data = await res.json().catch(() => ({}))
  // console.log('data', data);

  const list = Array.isArray(data?.workstations) ? data.workstations as Workstation[] : []
  const remaining = Number(data?.remaining ?? 1)
  const mainWorkstation = data?.mainWorkstation || null
  return { list, remaining, mainWorkstation }
}

export async function addWorkstation(payload: { username: string, firstname: string, lastname: string, password: string }) {
  if (!BASE_URL) {
    throw new Error('NEXT_PUBLIC_BASE_URL non défini')
  }
  const token = getToken()
  const url = joinUrl(BASE_URL, '/customer-wks/ajouter-un')
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return await res.json().catch(() => ({}))
}

export async function updateWorkstation(payload: { workstation_id: number, firstname?: string, lastname?: string, username?: string }) {
  if (!BASE_URL) {
    throw new Error('NEXT_PUBLIC_BASE_URL non défini')
  }
  const token = getToken()
  const url = joinUrl(BASE_URL, `/customer-wks/modifier-un`)
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return await res.json().catch(() => ({}))
}

export async function updateWorkstationPassword(payload: { workstation_id: number, mot_de_passe: string }) {
  if (!BASE_URL) {
    throw new Error('NEXT_PUBLIC_BASE_URL non défini')
  }
  const token = getToken()
  const url = joinUrl(BASE_URL, `/customer-wks/modifier-mot-de-passe`)
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return await res.json().catch(() => ({}))
}

export async function deleteWorkstation(payload: { workstation_id: number }) {
  if (!BASE_URL) {
    throw new Error('NEXT_PUBLIC_BASE_URL non défini')
  }
  const token = getToken()
  const url = joinUrl(BASE_URL, `/customer-wks/supprimer-un`)
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return await res.json().catch(() => ({}))
}

export async function activateLicence(licenceKey: string, location?: { latitude: number, longitude: number }) {
  const token = getToken()
  if (!token) throw new Error('Non authentifié')

  const url = joinUrl(BASE_URL, '/customer-licence/activate')
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      licence_key: licenceKey,
      location: {
        type: 'point',
        data: {
          lat: location?.latitude,
          lng: location?.longitude
        }
      }
    })
  })

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '')
    let message = `Activation échouée (${res.status})`
    try {
      const err = JSON.parse(bodyText)
      message = err?.message || message
    } catch {
      message = bodyText || message
    }
    throw new Error(message)
  }
  return true
}

export default {
  authLogin,
  getToken,
  getUser,
  logout,
  sendForCertification,
  fetchWorkstations,
  addWorkstation,
  updateWorkstation,
  updateWorkstationPassword,
  deleteWorkstation,
  activateLicence,
  // getConfig,
  // saveConfig,
}
