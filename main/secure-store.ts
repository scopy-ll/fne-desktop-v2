import Store from 'electron-store'
import keytar from 'keytar'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { app } from 'electron'

const SERVICE = 'fne-desktop-v2'
const ACCOUNT = 'electron-store-encryption-key'
const STORE_NAME = 'odoo-config'
const DEVICE_ACCOUNT = 'device-uid'

async function getOrCreateEncryptionKey(): Promise<string> {
  // try to read key from keytar
  let key = await keytar.getPassword(SERVICE, ACCOUNT)
  if (!key) {
    // generate 32 bytes (256 bits) and store as hex
    key = crypto.randomBytes(32).toString('hex')
    await keytar.setPassword(SERVICE, ACCOUNT, key)
  }
  return key
}

export async function createSecureStore(): Promise<Store> {
  const userData = app.getPath('userData')
  const plainFile = path.join(userData, `${STORE_NAME}.json`)
  const plainFileAlt = path.join(userData, `odoo-config-plain.json`)

  // Encryption is mandatory - always use encrypted store
  let key = await keytar.getPassword(SERVICE, ACCOUNT)
  if (!key) {
    // Generate a key if none exists
    key = await getOrCreateEncryptionKey()
  }

  const store = new Store({ name: STORE_NAME, encryptionKey: key })
  
  // If plain file exists, migrate it to encrypted store
  if (fs.existsSync(plainFile) || fs.existsSync(plainFileAlt)) {
    try {
      const sourcePath = fs.existsSync(plainFile) ? plainFile : plainFileAlt
      const raw = fs.readFileSync(sourcePath, 'utf8')
      const plainData = JSON.parse(raw)
      Object.entries(plainData).forEach(([k, v]) => store.set(k, v))
      // Remove plain file after migration
      try {
        fs.unlinkSync(sourcePath)
      } catch (err) {
        console.warn('Failed to remove plain store file', err)
      }
    } catch (err) {
      // Ignore parsing errors
    }
  }

  return store
}

export async function enableEncryption(): Promise<{ ok: boolean; message?: string } > {
  try {
    const key = await getOrCreateEncryptionKey()

    const userData = app.getPath('userData')
    const plainFile = path.join(userData, `${STORE_NAME}.json`)

    // Read existing plain data (if any)
    let plainData: any = null
    if (fs.existsSync(plainFile)) {
      try {
        const raw = fs.readFileSync(plainFile, 'utf8')
        plainData = JSON.parse(raw)
      } catch (err) {
        // ignore parsing error
        plainData = null
      }
    }

    // Create encrypted store and migrate data if present
    const encStore = new Store({ name: STORE_NAME, encryptionKey: key })
    if (plainData) {
      // write the existing content into encrypted store
      Object.entries(plainData).forEach(([k, v]) => encStore.set(k, v))
      // remove plain file
      try {
        fs.unlinkSync(plainFile)
      } catch (err) {
        // non-fatal
        console.warn('Failed to remove plain store file', err)
      }
    }

    return { ok: true }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
}

export async function exportEncryptionKey(): Promise<{ ok: boolean; key?: string; message?: string }> {
  try {
    const key = await keytar.getPassword(SERVICE, ACCOUNT)
    if (!key) return { ok: false, message: 'No encryption key found' }
    return { ok: true, key }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
}

export async function isEncryptionEnabled(): Promise<boolean> {
  try {
    const key = await keytar.getPassword(SERVICE, ACCOUNT)
    return !!key
  } catch {
    return false
  }
}

export async function resetStore(): Promise<{ ok: boolean; message?: string }> {
  try {
    const userData = app.getPath('userData')
    const encFile = path.join(userData, `${STORE_NAME}.json`)
    const plainFile = path.join(userData, `${STORE_NAME}.json`)
    const plainFileAlt = path.join(userData, `odoo-config-plain.json`)

    // Remove encrypted file if it exists
    if (fs.existsSync(encFile)) {
      try {
        fs.unlinkSync(encFile)
      } catch (err) {
        console.warn('Failed to remove encrypted file', err)
      }
    }

    // Remove plain file if it exists
    if (fs.existsSync(plainFile)) {
      try {
        fs.unlinkSync(plainFile)
      } catch (err) {
        console.warn('Failed to remove plain file', err)
      }
    }
    if (fs.existsSync(plainFileAlt)) {
      try {
        fs.unlinkSync(plainFileAlt)
      } catch (err) {
        console.warn('Failed to remove alt plain file', err)
      }
    }

    // Remove encryption key from keytar
    try {
      await keytar.deletePassword(SERVICE, ACCOUNT)
    } catch (err) {
      console.warn('Failed to delete key from keytar', err)
    }

    // Remove device UID from keytar
    try {
      await keytar.deletePassword(SERVICE, DEVICE_ACCOUNT)
    } catch (err) {
      console.warn('Failed to delete device UID from keytar', err)
    }

    return { ok: true, message: 'Store réinitialisé avec succès' }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
}

export async function setDeviceUid(uid: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await keytar.setPassword(SERVICE, DEVICE_ACCOUNT, String(uid || ''))
    return { ok: true }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
}

export async function getDeviceUid(): Promise<{ ok: boolean; uid?: string | null; message?: string }> {
  try {
    const v = await keytar.getPassword(SERVICE, DEVICE_ACCOUNT)
    return { ok: true, uid: v || null }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
}

export async function changeEncryptionKey(newKey: string): Promise<{ ok: boolean; message?: string }> {
  try {
    if (!newKey || newKey.trim() === '') {
      return { ok: false, message: 'La clé ne peut pas être vide' }
    }

    // Ensure new key is 32 bytes (64 hex characters)
    let keyToUse: string
    if (newKey.length === 64 && /^[0-9a-fA-F]+$/.test(newKey)) {
      // Already a valid hex key
      keyToUse = newKey
    } else {
      // Generate a key from the user input using scrypt
      keyToUse = crypto.scryptSync(newKey, 'salt', 32).toString('hex')
    }

    const oldKey = await keytar.getPassword(SERVICE, ACCOUNT)
    if (!oldKey) {
      // No old key, just set the new one
      await keytar.setPassword(SERVICE, ACCOUNT, keyToUse)
      return { ok: true }
    }

    const userData = app.getPath('userData')
    const encFile = path.join(userData, `${STORE_NAME}.json`)

    // Read encrypted data with old key
    let encData: any = null
    if (fs.existsSync(encFile)) {
      try {
        // Try to read the store with the old key
        // We need to catch any errors during store initialization
        let oldStore: Store
        try {
          oldStore = new Store({ name: STORE_NAME, encryptionKey: oldKey })
        } catch (storeErr: any) {
          // If store creation fails, the file might be corrupted or key is wrong
          // In this case, we'll create a new store with the new key (losing old data)
          console.warn('Failed to create store with old key, creating new store:', storeErr)
          // Remove corrupted file
          try {
            fs.unlinkSync(encFile)
          } catch (unlinkErr) {
            console.warn('Failed to remove corrupted file', unlinkErr)
          }
          // Update key and create new store
          await keytar.setPassword(SERVICE, ACCOUNT, keyToUse)
          const newStore = new Store({ name: STORE_NAME, encryptionKey: keyToUse })
          return { ok: true, message: 'Clé modifiée. Les anciennes données n\'ont pas pu être récupérées.' }
        }

        // If store was created successfully, try to read data
        try {
          encData = {}
          const storeData = oldStore.store
          for (const [k, v] of Object.entries(storeData)) {
            encData[k] = v
          }
        } catch (readErr: any) {
          // If reading fails, the key might be wrong or data corrupted
          console.warn('Failed to read store data:', readErr)
          // Remove corrupted file
          try {
            fs.unlinkSync(encFile)
          } catch (unlinkErr) {
            console.warn('Failed to remove corrupted file', unlinkErr)
          }
          // Update key and create new store
          await keytar.setPassword(SERVICE, ACCOUNT, keyToUse)
          const newStore = new Store({ name: STORE_NAME, encryptionKey: keyToUse })
          return { ok: true, message: 'Clé modifiée. Les anciennes données n\'ont pas pu être récupérées.' }
        }
      } catch (err: any) {
        // General error handling
        console.error('Error during key change:', err)
        // Try to recover by removing the file and creating a new store
        try {
          if (fs.existsSync(encFile)) {
            fs.unlinkSync(encFile)
          }
        } catch (unlinkErr) {
          console.warn('Failed to remove file', unlinkErr)
        }
        await keytar.setPassword(SERVICE, ACCOUNT, keyToUse)
        const newStore = new Store({ name: STORE_NAME, encryptionKey: keyToUse })
        return { ok: true, message: 'Clé modifiée. Les anciennes données n\'ont pas pu être récupérées.' }
      }
    }

    // Remove the old encrypted file
    if (fs.existsSync(encFile)) {
      try {
        fs.unlinkSync(encFile)
      } catch (err) {
        console.warn('Failed to remove old encrypted file', err)
      }
    }

    // Create new encrypted store with new key
    const newStore = new Store({ name: STORE_NAME, encryptionKey: keyToUse })
    if (encData) {
      Object.entries(encData).forEach(([k, v]) => {
        try {
          newStore.set(k, v)
        } catch (err) {
          console.warn(`Failed to set key ${k}`, err)
        }
      })
    }

    // Update key in keytar
    await keytar.setPassword(SERVICE, ACCOUNT, keyToUse)

    return { ok: true }
  } catch (err: any) {
    return { ok: false, message: err?.message || String(err) }
  }
}
