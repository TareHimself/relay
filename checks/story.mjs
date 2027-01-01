import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const VITEST = 'node_modules/vitest/vitest.mjs'
const PLAYWRIGHT = 'node_modules/@playwright/test/cli.js'

function run(...args) {
  const { status, error } = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (error) throw error
  return status === 0
}

function runUnitTest(file, pattern) {
  const folder = mkdtempSync(join(tmpdir(), 'relay-story-'))
  const report = join(folder, 'report.json')
  try {
    const passed = run(
      VITEST,
      'run',
      file,
      '-t',
      pattern,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${report}`,
    )
    if (!passed) return false
    if (JSON.parse(readFileSync(report, 'utf8')).numPassedTests > 0) return true
    console.error(`No test in ${file} is named "${name}"`)
    return false
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

function runBrowserTest(file, pattern) {
  return (
    run(PLAYWRIGHT, 'test', file, '--grep', pattern, '--list') &&
    run('e2e/prepare.mjs') &&
    run(PLAYWRIGHT, 'test', file, '--grep', pattern)
  )
}

const [file, name] = process.argv.slice(2)
if (!file || !name) {
  console.error('Usage: node checks/story.mjs <test file> "<test name>"')
  process.exit(2)
}

const pattern = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const runTest = file.startsWith('e2e/') ? runBrowserTest : runUnitTest
if (!runTest(file, pattern)) process.exitCode = 1
