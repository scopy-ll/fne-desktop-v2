const fs = require('fs')
const path = require('path')

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true })
}

function main() {
  const root = path.join(__dirname, '..')
  const src = path.join(root, 'main', 'erp', 'connectors')
  const dst = path.join(root, 'app', 'erp', 'connectors')

  if (!fs.existsSync(src)) {
    process.stderr.write(`Source not found: ${src}\n`)
    process.exit(1)
  }

  ensureDir(path.join(root, 'app'))
  ensureDir(path.join(root, 'app', 'erp'))
  ensureDir(dst)

  const files = fs.readdirSync(src).filter(f => f.endsWith('.json'))

  for (const f of files) {
    fs.copyFileSync(path.join(src, f), path.join(dst, f))
  }

  process.stdout.write(`Copied ${files.length} connector files to ${dst}\n`)
}

main()
