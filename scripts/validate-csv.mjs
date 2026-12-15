import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const result = spawnSync(
  process.execPath,
  ['--experimental-strip-types', join(root, 'scripts/check-dataset.ts')],
  { cwd: root, stdio: 'inherit' },
)
process.exit(result.status === null ? 1 : result.status)
