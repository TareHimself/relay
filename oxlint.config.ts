import { readFileSync } from 'node:fs'
import { defineConfig, type OxlintOverride } from 'oxlint'

interface Folder {
  path: string
  names?: string[]
  mayImport: string[]
}

interface Limits {
  complexity: number
  'max-depth': number
  'max-lines': number
  'max-lines-per-function': number
  'max-params': number
}

const LIMITS: Limits = {
  complexity: 20,
  'max-depth': 4,
  'max-lines': 400,
  'max-lines-per-function': 100,
  'max-params': 4,
}

const DEEPEST_SUBFOLDER = 5

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T

const { folders, testPaths } = readJson<{ folders: Folder[]; testPaths: string[] }>(
  './.charter/config.json',
)
const oversized = readJson<Record<string, Partial<Limits>>>('./oxlint.oversized.json')

const limitRules = (limits: Partial<Limits>) =>
  Object.fromEntries(
    Object.entries(limits).map(([rule, max]): [string, ['error', object]] => [
      rule,
      [
        'error',
        rule === 'max-lines-per-function'
          ? { max, skipBlankLines: true, skipComments: true }
          : { max },
      ],
    ]),
  )

const contains = (folder: string, path: string) => path.startsWith(`${folder}/`)
const holdsOtherFolders = (path: string) => folders.some((other) => contains(path, other.path))

function pathBetween(from: string, to: string, depth: number): string {
  if (contains(from, to)) return `\\./${to.slice(from.length + 1)}/`
  const source = from.split('/')
  const target = to.split('/')
  const firstDifference = target.findIndex((part, index) => part !== source[index])
  const shared = firstDifference === -1 ? target.length : firstDifference
  const ownParts = target.slice(shared).map((part) => `${part}/`)
  return `(?:\\.\\./){${source.length - shared + depth}}${ownParts.join('')}`
}

function importsOf(from: string, to: Folder, depth: number): string {
  const directlyInside = holdsOtherFolders(to.path) ? '[^/]+$' : ''
  const relative = `^${pathBetween(from, to.path, depth)}${directlyInside}`
  return [relative, ...(to.names ?? []).map((name) => `^${name}/`)].join('|')
}

const importRule = (folder: Folder, depth: number): OxlintOverride => ({
  files: [`${folder.path}/${'*/'.repeat(depth)}*.{ts,tsx}`],
  excludeFiles: testPaths.map((path) => (path.includes('*') ? path : `${path}/**`)),
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: folders
          .filter(({ path }) => path !== folder.path && !folder.mayImport.includes(path))
          .map((other) => ({
            regex: importsOf(folder.path, other, depth),
            message: `${folder.path} may not import ${other.path}, see .charter/config.json`,
          })),
      },
    ],
  },
})

const importRules = folders.flatMap((folder) =>
  Array.from({ length: holdsOtherFolders(folder.path) ? 1 : DEEPEST_SUBFOLDER + 1 }, (_, depth) =>
    importRule(folder, depth),
  ),
)

export default defineConfig({
  plugins: ['typescript', 'react', 'oxc', 'import'],
  categories: { correctness: 'error', suspicious: 'warn' },
  env: { browser: true, node: true, es2022: true },
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react-hooks/exhaustive-deps': 'warn',
    'react-hooks/rules-of-hooks': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/consistent-type-imports': 'error',
    'no-console': 'off',
    'import/no-unassigned-import': 'off',
    'react/exhaustive-effect-dependencies': 'off',
    'react/memo-dependencies': 'off',
    'react/preserve-manual-memoization': 'off',
    'react/set-state-in-effect': 'warn',
    'no-unmodified-loop-condition': 'off',
    ...limitRules(LIMITS),
  },
  ignorePatterns: ['dist', 'web/dist', 'data', 'drizzle', 'node_modules', 'web/node_modules'],
  overrides: [
    {
      files: ['**/*.test.ts', 'src/test-support.ts'],
      rules: { 'typescript/no-explicit-any': 'off' },
    },
    ...importRules,
    ...Object.entries(oversized).map(([file, limits]) => ({
      files: [file],
      rules: limitRules(limits),
    })),
  ],
})
