import { expect, test, type Page } from '@playwright/test'
import { textBelowContrast } from './contrast'
import { openDoc, seed } from './helpers'

const ADDED = { light: 'rgba(30, 160, 80, 0.16)', dark: 'rgba(60, 190, 110, 0.2)' }
const REMOVED = { light: 'rgba(220, 50, 40, 0.13)', dark: 'rgba(240, 90, 80, 0.2)' }
const MODES = ['light', 'dark'] as const

const fenced = (language: string, ...lines: string[]) =>
  ['```' + language, ...lines, '```'].join('\n')
const SAMPLE = fenced(
  'diff',
  'diff --git a/app.ts b/app.ts',
  '--- a/app.ts',
  '+++ b/app.ts',
  '@@ -1,3 +1,3 @@',
  ' same line',
  '-old line',
  '--- an SQL comment',
  '+new line',
)

async function openBody(page: Page, body: string) {
  const { project, pages } = await seed(page, [{ title: 'Changes', body }])
  await openDoc(page, project.id, pages[0]!.id)
  await expect(page.locator('.cm-fenced-code').first()).toBeVisible()
}

const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text })

test('added lines are green', async ({ page }) => {
  await openBody(page, SAMPLE)
  for (const colorScheme of MODES) {
    await page.emulateMedia({ colorScheme })
    await expect(line(page, '+new line')).toHaveCSS('background-color', ADDED[colorScheme])
  }
})

test('removed lines are red', async ({ page }) => {
  await openBody(page, SAMPLE)
  for (const colorScheme of MODES) {
    await page.emulateMedia({ colorScheme })
    await expect(line(page, '-old line')).toHaveCSS('background-color', REMOVED[colorScheme])
  }
})

test('positions are blue and file lines are grey and bold', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openBody(page, SAMPLE)
  const plain = await line(page, 'same line').evaluate((each) => getComputedStyle(each).background)
  await expect(line(page, '@@ -1,3')).toHaveCSS('color', 'rgb(36, 87, 184)')
  for (const text of ['diff --git', '--- a/app.ts', '+++ b/app.ts']) {
    await expect(line(page, text)).toHaveCSS('color', 'rgb(85, 93, 88)')
    await expect(line(page, text)).toHaveCSS('font-weight', '600')
    await expect(line(page, text)).toHaveCSS('background', plain)
  }
})

test('a removed line that starts with two dashes is red', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openBody(page, SAMPLE)
  await expect(line(page, '--- an SQL comment')).toHaveCSS('background-color', REMOVED.light)
})

test('a diff in a list item has the same colours', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const indented = (indent: string) =>
    ['```patch', '+new line', '-old line', '```'].map((each) => indent + each).join('\n')
  for (const body of [
    `- item\n${indented('  ')}`,
    `- item\n${indented('\t')}`,
    `- item\n${indented('    ')}`,
    `- ${indented('  ').trimStart()}`,
  ]) {
    await openBody(page, body)
    await expect(line(page, '+new line')).toHaveCSS('background-color', ADDED.light)
    await expect(line(page, '-old line')).toHaveCSS('background-color', REMOVED.light)
  }
})

test('a diff in a quote has the same colours', async ({ page }) => {
  await openBody(page, '> ```diff\n> +new line\n> -old line\n> ```')
  for (const colorScheme of MODES) {
    await page.emulateMedia({ colorScheme })
    await expect(line(page, '+new line')).toHaveCSS('background-color', ADDED[colorScheme])
    await expect(line(page, '-old line')).toHaveCSS('background-color', REMOVED[colorScheme])
    await expect.poll(() => textBelowContrast(page, 4.5), { message: colorScheme }).toEqual([])
  }
})

test('other languages keep their look', async ({ page }) => {
  await openBody(page, fenced('ts', 'plain()', '+one', '-two', '@@ three'))
  const backgroundOf = (text: string) =>
    line(page, text).evaluate((each) => getComputedStyle(each).backgroundColor)
  const plain = await backgroundOf('plain()')
  for (const text of ['+one', '-two', '@@ three']) expect(await backgroundOf(text)).toBe(plain)
  await expect(page.locator('[class*="relay-diff-"]')).toHaveCount(0)
})

test('typing + at the start of a line turns it green', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openBody(page, fenced('diff', 'some line', ' other'))
  await line(page, 'some line').click()
  await page.keyboard.press('Home')
  await page.keyboard.type('+')
  await expect(line(page, '+some line')).toHaveCSS('background-color', ADDED.light)
  await page.keyboard.press('Backspace')
  await expect(line(page, 'some line')).not.toHaveCSS('background-color', ADDED.light)
})

test('text in a diff has enough contrast', async ({ page }) => {
  await openBody(page, SAMPLE)
  for (const colorScheme of MODES) {
    await page.emulateMedia({ colorScheme })
    await expect.poll(() => textBelowContrast(page, 4.5), { message: colorScheme }).toEqual([])
  }
})

test('selected text can be seen in a diff', async ({ page }) => {
  await openBody(page, SAMPLE)
  const lines = [line(page, '+new line'), line(page, '-old line')]
  const plain = await Promise.all(lines.map((each) => each.screenshot()))
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+a')
  await expect(page.locator('.cm-selectionBackground').first()).toBeAttached()
  for (const [index, each] of lines.entries())
    expect((await each.screenshot()).equals(plain[index]!)).toBe(false)
})
