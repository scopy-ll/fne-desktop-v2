import { ERPClient, ERPConfig, Connector } from './types'
import { OdooClient } from './clients/odoo-client'
import { SageClient } from './clients/sage-client'
import { SapClient } from './clients/sap-client'
import { SipefSysClient } from './clients/sipef-sys-client'
import { app } from 'electron'
import * as path from 'path'
import * as fs from 'fs'

function getConnectorsDir(): string {
  // Déterminer si on est en dev ou prod
  // En dev, __dirname pointe vers main/erp/
  // En prod/build, __dirname pointe vers app/ (où est background.js)
  const projectRoot = process.cwd()
  const isDev = !__dirname.includes('app') && fs.existsSync(path.join(projectRoot, 'main', 'erp', 'connectors'))

  console.log(`[getConnectorsDir] __dirname: ${__dirname}`)
  console.log(`[getConnectorsDir] projectRoot: ${projectRoot}`)
  console.log(`[getConnectorsDir] isDev: ${isDev}`)

  // Essayer tous les chemins possibles, peu importe le mode
  const resources = (process as any).resourcesPath
  const possiblePaths = [
    // Chemins dans app/ (production/build)
    path.join(__dirname, 'erp', 'connectors'),            // app/erp/connectors
    path.join(__dirname, 'main', 'erp', 'connectors'),   // app/main/erp/connectors
    path.join(__dirname, 'connectors'),                  // app/connectors

    // Chemins via resourcesPath (packagé)
    resources ? path.join(resources, 'app', 'erp', 'connectors') : '',
    resources ? path.join(path.dirname(resources || ''), 'app', 'erp', 'connectors') : '',
    resources ? path.join(resources, 'erp', 'connectors') : '',         // extraResources: erp/connectors
    resources ? path.join(path.dirname(resources || ''), 'erp', 'connectors') : '',

    // Chemins source (développement)
    path.join(projectRoot, 'main', 'erp', 'connectors'),  // projet/main/erp/connectors

    // Si app est disponible
  ]

  // Si app est disponible, essayer aussi avec app.getAppPath()
  try {
    if (app && app.isReady && app.isReady()) {
      const appPath = app.getAppPath()
      let base = appPath
      if (path.basename(appPath).endsWith('.asar')) {
        base = path.dirname(appPath)
      }
      const resources = (process as any).resourcesPath || base
      possiblePaths.unshift(
        path.join(resources, 'app', 'erp', 'connectors'),
        path.join(base, 'app', 'erp', 'connectors'),
        path.join(resources, 'erp', 'connectors'),
        path.join(base, 'erp', 'connectors'),
        path.join(appPath, 'erp', 'connectors'),
        path.join(appPath, 'main', 'erp', 'connectors')
      )
    }
  } catch (e) {
    console.warn(`[getConnectorsDir] app not ready:`, e)
  }

  // Chercher le premier chemin qui existe
  console.log(`[getConnectorsDir] Trying paths:`, possiblePaths)
  for (const possiblePath of possiblePaths.filter(Boolean)) {
    if (fs.existsSync(possiblePath)) {
      console.log(`[getConnectorsDir] ✓ Found connectors directory at: ${possiblePath}`)
      return possiblePath
    } else {
      console.log(`[getConnectorsDir] ✗ Path does not exist: ${possiblePath}`)
    }
  }

  // Si aucun chemin n'existe, retourner le premier et laisser l'erreur se produire
  console.error(`[getConnectorsDir] ✗ Connectors directory not found. Tried paths:`, possiblePaths)
  return possiblePaths[0]
}

export class ERPClientFactory {
  private static connectorsCache: Map<string, Connector> = new Map()

  static async loadConnector(connectorId: string): Promise<Connector> {
    // Vérifier le cache
    if (this.connectorsCache.has(connectorId)) {
      return this.connectorsCache.get(connectorId)!
    }

    // Charger depuis le fichier
    const connectorsDir = getConnectorsDir()

    // Essayer plusieurs variantes de noms de fichiers
    // 1. connectorId exact (ex: odoo-14-default.json)
    // 2. Sans le suffixe "-default" (ex: odoo-14.json)
    // 3. Chercher dans tous les fichiers JSON et trouver celui qui correspond au connectorId
    const possibleFileNames = [
      `${connectorId}.json`,
      connectorId.replace(/-default$/, '.json'), // Enlever -default à la fin
    ]

    let connectorPath: string | null = null

    // D'abord, essayer les noms de fichiers possibles
    for (const fileName of possibleFileNames) {
      const testPath = path.join(connectorsDir, fileName)
      if (fs.existsSync(testPath)) {
        connectorPath = testPath
        break
      }
    }

    // Si aucun fichier trouvé avec les noms possibles, chercher dans tous les fichiers JSON
    if (!connectorPath) {
      try {
        const files = fs.readdirSync(connectorsDir)
        const jsonFiles = files.filter(f => f.endsWith('.json'))

        for (const file of jsonFiles) {
          const filePath = path.join(connectorsDir, file)
          try {
            const connectorData = fs.readFileSync(filePath, 'utf-8')
            const connector: Connector = JSON.parse(connectorData)
            if (connector.connectorId === connectorId) {
              connectorPath = filePath
              break
            }
          } catch (err) {
            // Ignorer les erreurs de parsing, continuer avec le fichier suivant
            continue
          }
        }
      } catch (err) {
        console.error('Failed to search connectors directory:', err)
      }
    }

    if (!connectorPath) {
      console.error(`Connector file not found for connectorId: ${connectorId}`)
      console.error(`Searched in: ${connectorsDir}`)
      console.error(`Tried file names: ${possibleFileNames.join(', ')}`)
      throw new Error(`Connector file not found: ${connectorId}`)
    }

    try {
      const connectorData = fs.readFileSync(connectorPath, 'utf-8')
      const connector: Connector = JSON.parse(connectorData)

      // Vérifier que le connectorId correspond
      if (connector.connectorId !== connectorId) {
        console.warn(`Connector ID mismatch: expected ${connectorId}, found ${connector.connectorId} in ${connectorPath}`)
      }

      // Mettre en cache
      this.connectorsCache.set(connectorId, connector)

      return connector
    } catch (err: any) {
      console.error(`Failed to load connector ${connectorId} from ${connectorPath}:`, err)
      throw new Error(`Failed to load connector ${connectorId}: ${err.message}`)
    }
  }

  static async getAvailableConnectors(): Promise<Connector[]> {
    const connectors: Connector[] = []

    try {
      const connectorsDir = getConnectorsDir()
      console.log('Loading connectors from:', connectorsDir)

      if (!fs.existsSync(connectorsDir)) {
        console.error(`Connectors directory not found: ${connectorsDir}`)
        return connectors
      }

      const files = fs.readdirSync(connectorsDir)
      const jsonFiles = files.filter(f => f.endsWith('.json'))
      console.log(`Found ${jsonFiles.length} connector files:`, jsonFiles)

      for (const file of jsonFiles) {
        try {
          const connectorPath = path.join(connectorsDir, file)
          const connectorData = fs.readFileSync(connectorPath, 'utf-8')
          const connector: Connector = JSON.parse(connectorData)
          connectors.push(connector)
          console.log(`Loaded connector: ${connector.connectorId} (${connector.erpType} ${connector.erpVersion})`)
        } catch (err) {
          console.error(`Failed to load connector from ${file}:`, err)
        }
      }
    } catch (err) {
      console.error('Failed to read connectors directory:', err)
    }

    console.log(`Total connectors loaded: ${connectors.length}`)
    return connectors
  }

  static async createClient(config: ERPConfig): Promise<ERPClient> {
    const connector = await this.loadConnector(config.connectorId)

    switch (connector.erpType) {
      case 'odoo':
        return new OdooClient(connector, config.connection)

      case 'sage-100':
        // Dynamic import to avoid webpack bundling odbc module
        try {
          return new SageClient(connector, config.connection)
        } catch (err: any) {
          throw new Error(`Failed to load Sage 100 client: ${err.message}`)
        }
      case 'sap':
        return new SapClient(connector, config.connection)
      case 'sipef-sys':
        return new SipefSysClient(connector, config.connection)

      default:
        throw new Error(`Unsupported ERP type: ${connector.erpType}`)
    }
  }

  static clearCache(): void {
    this.connectorsCache.clear()
  }
}
