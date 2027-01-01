import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Step {
  run: string
}

type Command = string | Step | (string | Step)[]

const ROOT = join(import.meta.dirname, '..')
const { commands } = JSON.parse(readFileSync(join(ROOT, '.charter/config.json'), 'utf8')) as {
  commands: Record<'lint' | 'unused' | 'size' | 'story', string> & Record<string, Command>
}

function run(command: string, cwd: string) {
  const { status, stdout, stderr } = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, pnpm_config_verify_deps_before_run: 'false' },
  })
  return { failed: status !== 0, output: stdout + stderr }
}

const longFunction = (name: string, lines: number) =>
  [`export function ${name}() {`, ...Array<string>(lines).fill('  console.log(1)'), '}', ''].join(
    '\n',
  )

describe('a planted mistake', () => {
  let copy: string
  const plant = (file: string, text: string) => appendFileSync(join(copy, file), text)

  beforeEach(() => {
    copy = mkdtempSync(join(tmpdir(), 'relay-checks-'))
    const files = spawnSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    for (const file of files.stdout.split('\0').filter((path) => path !== '')) {
      if (existsSync(join(ROOT, file))) cpSync(join(ROOT, file), join(copy, file))
    }
    for (const folder of ['node_modules', 'web/node_modules']) {
      symlinkSync(join(ROOT, folder), join(copy, folder), 'junction')
    }
  })

  afterEach(() => rmSync(copy, { recursive: true, force: true }))

  it('lint fails for a function longer than 100 lines', () => {
    plant('src/core/planted.ts', longFunction('tooLong', 100))
    const { failed, output } = run(commands.lint, copy)
    expect(output).toContain('tooLong')
    expect(output).toContain('Maximum allowed is 100')
    expect(failed).toBe(true)
  })

  it('lint fails when a listed old function grows', () => {
    const cli = join(copy, 'src/cli.ts')
    const source = readFileSync(cli, 'utf8')
    const grown = source.replace(
      /(function runCli\([^]*?\{\n)/,
      `$1${'  console.log(1)\n'.repeat(3)}`,
    )
    expect(grown).not.toBe(source)
    writeFileSync(cli, grown)
    const { failed, output } = run(commands.lint, copy)
    expect(output).toContain('runCli')
    expect(output).toContain('Maximum allowed is 135')
    expect(failed).toBe(true)
  })

  it('lint fails when src/core imports from src/http', () => {
    plant(
      'src/core/planted.ts',
      "import { createApp } from '../http/app'\nconsole.log(createApp)\n",
    )
    const { failed, output } = run(commands.lint, copy)
    expect(output).toContain('src/core may not import src/http')
    expect(failed).toBe(true)
  })

  it('lint fails when web/src/lib imports from web/src/editor', () => {
    plant(
      'web/src/lib/planted.ts',
      "import { linkClicks } from '../editor/linkClicks'\nconsole.log(linkClicks)\n",
    )
    const { failed, output } = run(commands.lint, copy)
    expect(output).toContain('web/src/lib may not import web/src/editor')
    expect(failed).toBe(true)
  })

  it('lint allows imports within a folder and from tests, and refuses others at any depth', () => {
    plant('web/src/components/theme.ts', 'export const theme = 1\n')
    plant(
      'web/src/components/doc/allowed.ts',
      "import { theme } from '../theme'\nconsole.log(theme)\n",
    )
    plant('e2e/allowed.ts', "import * as pages from '../src/shared/pages'\nconsole.log(pages)\n")
    expect(run(commands.lint, copy)).toMatchObject({ failed: false })

    plant(
      'web/src/components/doc/refused.ts',
      "import * as main from '../../main'\nconsole.log(main)\n",
    )
    plant(
      'web/src/stores/refused.ts',
      "import * as pages from '@shared/pages'\nconsole.log(pages)\n",
    )
    const { output } = run(commands.lint, copy)
    expect(output).toContain('web/src/components may not import web/src,')
    expect(output).toContain('web/src/stores may not import src/shared')
  })

  it('lint fails on a warning', () => {
    plant(
      'src/core/planted.ts',
      'const size = 1\nexport const double = (size: number) => size * 2\nconsole.log(size)\n',
    )
    const { failed, output } = run(commands.lint, copy)
    expect(output).toContain('no-shadow')
    expect(output).toMatch(/warning/i)
    expect(failed).toBe(true)
  })

  it('the unused check fails when an export is used nowhere', () => {
    plant('src/core/threads.ts', 'export const plantedAndUnused = 1\n')
    const { failed, output } = run(commands.unused, copy)
    expect(output).toContain('plantedAndUnused')
    expect(failed).toBe(true)
  })

  it('the copies check fails when a block of code is copied', () => {
    cpSync(join(copy, 'src/core/sections.ts'), join(copy, 'src/core/planted.ts'))
    const { failed, output } = run(commands.size, copy)
    expect(output).toContain('planted.ts')
    expect(failed).toBe(true)
  })
})

describe('the single-test command', () => {
  const story = (file: string, name: string) =>
    run(commands.story.replace('{file}', file).replace('{name}', name), ROOT)

  it('fails when no unit test has the given name', () => {
    const { failed, output } = story('web/src/lib/timeAgo.test.ts', 'no such test')
    expect(output).toContain('No test in web/src/lib/timeAgo.test.ts is named "no such test"')
    expect(failed).toBe(true)
  })

  it('fails when no browser test has the given name', () => {
    const { failed, output } = story('e2e/render.spec.ts', 'no such test')
    expect(output).toContain('No tests found')
    expect(failed).toBe(true)
  })
})

it('the GitHub workflow runs every command that the Charter settings name', () => {
  const workflow = parse(readFileSync(join(ROOT, '.github/workflows/checks.yml'), 'utf8')) as {
    jobs: { checks: { steps: Partial<Step>[] } }
  }
  const steps = workflow.jobs.checks.steps.flatMap(({ run: line }) => line ?? [])
  const { story, ...others } = commands
  const wanted = Object.values(others)
    .flat()
    .map((command) => (typeof command === 'string' ? command : command.run))
  expect(wanted).not.toEqual([])
  expect(steps).toEqual(expect.arrayContaining(wanted))
  expect(steps.some((step) => step.startsWith(story.split('{')[0] ?? story))).toBe(true)
})
