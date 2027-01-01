import { expect, test, type Page } from '@playwright/test'
import { textBelowContrast } from './contrast'
import { addThread, mcpClient, mintScopedToken, openBody, seed } from './helpers'

const README = `# Mask tool

Marks which pixels are **text**.

| Input | Output |
|---|---|
| page | mask |

- fast
- [x] tested

\`\`\`ts
const mask = load()
\`\`\`

## Install

Copy the file.`
const BLOCK = `\`\`\`\`markdown\n${README}\n\`\`\`\``
const PAGE = `## Before\n\nIntro.\n\n${BLOCK}\n\nAfter the block.\n\n## Last`

const frame = (page: Page) => page.locator('.relay-md-frame')
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text })

const boxOfText = (page: Page, text: string) =>
  line(page, text)
    .last()
    .evaluate((element) => {
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, (node) =>
        node.textContent!.trim() && !node.parentElement!.closest('button, .cm-bullet-widget')
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP,
      )
      const range = document.createRange()
      range.selectNodeContents(texts.nextNode()!)
      const { x, y, height } = range.getBoundingClientRect()
      return { x, y, height }
    })

test('a block marked markdown or md is a drawn document in a frame', async ({ page }) => {
  for (const body of [PAGE, PAGE.replace('````markdown', '````md')]) {
    await openBody(page, body)
    await expect(frame(page)).toHaveCount(1)
    await expect(frame(page).locator('.cm-heading--1')).toHaveText('Mask tool')
    await expect(frame(page).locator('.cm-table-widget')).toContainText('mask')
    await expect(frame(page).locator('.cm-bullet-widget')).toHaveCount(1)
    await expect(frame(page).getByRole('checkbox')).toBeChecked()
    await expect(frame(page).locator('.cm-fenced-code', { hasText: 'load()' })).toBeVisible()
    await expect(frame(page)).not.toContainText('Intro.')
    await expect(frame(page)).not.toContainText('After the block.')
    await expect(frame(page)).not.toContainText('````')
  }
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await expect(frame(page)).toHaveCSS('position', 'relative')
    await expect.poll(() => textBelowContrast(page, 4.5), { message: colorScheme }).toEqual([])
  }
})

test('blocks and choices fit inside each other', async ({ page }) => {
  await openBody(page, '- ( ) One\n\n  ```md\n  - ( ) Inner\n  ```\n\n  Last line.\n- ( ) Two')
  const option = page.locator('.relay-choice', { hasText: 'Last line.' })
  await expect(option).toContainText('One')
  await expect(option.locator('.relay-md-frame .relay-choice')).toContainText('Inner')
  await expect(page.locator('.relay-choice')).toHaveCount(3)
})

test('headings in a Markdown block are not in the outline', async ({ page }) => {
  const { id } = await openBody(page, PAGE)
  await expect(page.getByRole('button', { name: 'Before', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Last', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Install', exact: true })).toHaveCount(0)

  const agent = mcpClient(page, await mintScopedToken(page, { name: 'outline', scope: 'read' }))
  const { data } = await agent.call('read_page', { id })
  expect(data.outline.map((heading: { text: string }) => heading.text)).toEqual(['Before', 'Last'])
})

test('the copy button of a Markdown block copies its source', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openBody(page, PAGE)
  await frame(page).locator('.relay-md-open .relay-copy').click()
  const copied = () => page.evaluate(() => navigator.clipboard.readText())
  await expect.poll(async () => (await copied()).replaceAll('\r\n', '\n')).toBe(README)
})

test('a comment in a Markdown block is marked on its words', async ({ page }) => {
  const { id } = await openBody(page, PAGE)
  await addThread(page, id, 'which pixels', 'All of them?')
  await page.reload()
  await expect(frame(page).locator('.relay-comment')).toHaveText('which pixels')
})

test('a Markdown block typed by hand gets a frame', async ({ page }) => {
  const { saved } = await openBody(page, 'Start\n\nEnd')
  await line(page, 'Start').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('```markdown\n# Title\nSome text\n```ts\nconst a = 1')
  await expect(frame(page).locator('.cm-heading--1')).toHaveText('Title')
  await expect(frame(page).locator('.cm-fenced-code', { hasText: 'const a' })).toBeVisible()
  await expect(frame(page)).not.toContainText('End')
  await expect
    .poll(saved)
    .toBe('Start\n````markdown\n# Title\nSome text\n```ts\nconst a = 1\n```\n````\n\nEnd')
})

test('a click on a line puts the caret on that line', async ({ page }) => {
  test.slow()
  const choices =
    '- ( ) One\n\n  First text.\n\n  ```ts\n  code()\n  ```\n\n- (x) Two\n\n  Other text.'
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 2400 })
    await openBody(page, `${choices}\n\n${PAGE}`)
    for (const text of [
      ...['One', 'First text.', 'code()', 'Two', 'Other text.', 'Intro.', 'Mask tool'],
      ...['Marks which', 'fast', 'load()', 'Install', 'Copy the file.', 'After the', 'Last'],
    ]) {
      const box = await boxOfText(page, text)
      await page.mouse.click(box.x + 3, box.y + box.height / 2)
      const caret = page.locator('.cm-cursor, .cm-cursor-primary').first()
      await expect
        .poll(async () => {
          const at = await caret.boundingBox()
          return at ? Math.abs(at.y + at.height / 2 - (box.y + box.height / 2)) : null
        }, `${text} at ${width}`)
        .toBeLessThan(10)
    }
  }
})

test('a block marked text shows Markdown source', async ({ page }) => {
  await openBody(page, PAGE.replace('````markdown', '````text'))
  await expect(frame(page)).toHaveCount(0)
  await expect(line(page, '# Mask tool')).toHaveClass(/cm-fenced-code/)
})

test('a click on the language changes a Markdown block to text', async ({ page }) => {
  const { saved } = await openBody(page, PAGE)
  await frame(page).getByText('markdown', { exact: true }).click()
  await expect(frame(page)).toHaveCount(0)
  await expect.poll(saved).toBe(PAGE.replace('````markdown', '````text'))
})

test('the arrow keys and Backspace leave the fences of a block alone', async ({ page }) => {
  const body = 'Above\n\n```md\nfirst\n\nlast\n```\n\nBelow'
  const { saved } = await openBody(page, body)
  await line(page, 'first').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('1')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.type('2')
  await expect.poll(saved).toBe(body.replace('first', '1first').replace('\n\n`', '\n2\n`'))
  await line(page, 'last').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Delete')
  await page.keyboard.type('3')
  await expect.poll(saved).toContain('\nlast3\n```\n')
})

test('typing in a Markdown block in a list stays in the block', async ({ page }) => {
  const body = '- item\n\n  ```md\n  one\n\n  two\n  ```\n\nBelow'
  const { saved } = await openBody(page, body)
  await line(page, 'two').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('x')
  await expect.poll(saved).toBe(body.replace('\n\n  two', '\n  xtwo'))
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('y')
  await expect.poll(saved).toMatch(/\n {2}one\n[ \n]*\n {2}yxtwo\n {2}```\n\nBelow$/)
  await expect(frame(page)).toContainText('yxtwo')
  await expect(frame(page)).not.toContainText('Below')
})

test('copy and paste in a block in a list keeps the text the same', async ({ page }) => {
  const body = '- item\n\n  ```md\n  one\n  two\n  ```\n\nBelow'
  const { saved } = await openBody(page, body)
  for (const copies of [1, 2]) {
    await line(page, 'one').first().click()
    await page.keyboard.press('Home')
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+End')
    await page.keyboard.press('ControlOrMeta+c')
    await line(page, 'two').last().click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+v')
    const added = '\n  one\n  two'.repeat(copies)
    await expect.poll(saved).toBe(body.replace('\n  ```\n', `${added}\n  \`\`\`\n`))
  }
})

test('copy and paste in a quoted block keeps empty lines empty', async ({ page }) => {
  const body = '> ```md\n> one\n>\n> two\n> ```\n\nBelow'
  const { saved } = await openBody(page, body)
  await line(page, 'one').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+End')
  await page.keyboard.press('ControlOrMeta+c')
  await line(page, 'two').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ControlOrMeta+v')
  await expect.poll(saved).toMatch(/^> ```md\n> one\n>\n> twoone\n> ?\n> two\n> ```\n\nBelow$/)
})

test('agents learn how to write a Markdown block', async ({ page }) => {
  await seed(page, [])
  const agent = mcpClient(page, await mintScopedToken(page, { name: 'blocks', scope: 'read' }))
  const { data } = await agent.call('markdown_support')
  const entry = data.supported.find(
    (item: { feature: string }) => item.feature === 'Markdown blocks',
  )
  for (const part of ['markdown or md', '````markdown', 'language text'])
    expect(entry.syntax).toContain(part)
})
