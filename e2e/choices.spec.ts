import { expect, test, type Locator, type Page } from '@playwright/test'
import { textBelowContrast } from './contrast'
import { addThread, mcpClient, mintScopedToken, openBody, seed } from './helpers'

const QUESTION = `- ( ) One file [recommended]

  Easy to scan.

  | File | Holds |
  |---|---|
  | Literals.kt | keys |

  \`\`\`ts
  const name = 'x'
  \`\`\`

- (x) Anywhere

  Less churn.`

const card = (page: Page, text: string) => page.locator('.relay-choice', { hasText: text })
const radio = (within: Locator) => within.getByRole('radio')

test('bullets with round brackets are cards with a round button', async ({ page }) => {
  await openBody(page, `${QUESTION}\n\nText\n\n- plain`)
  await expect(page.locator('.relay-choice')).toHaveCount(2)
  await expect(page.getByRole('radio')).toHaveCount(2)
  await expect(radio(card(page, 'One file'))).not.toBeChecked()
  await expect(radio(card(page, 'Anywhere'))).toBeChecked()
  await expect(card(page, 'Anywhere')).not.toContainText('(x)')
  await expect(page.locator('.relay-choice', { hasText: 'plain' })).toHaveCount(0)
})

test('picking an option unpicks the others', async ({ page }) => {
  const { saved } = await openBody(page, '- (x) A\n- ( ) B\n- ( ) C')
  await radio(card(page, 'B')).click()
  await expect(radio(card(page, 'B'))).toBeChecked()
  await expect(radio(card(page, 'A'))).not.toBeChecked()
  await expect.poll(saved).toBe('- ( ) A\n- (x) B\n- ( ) C')
  await radio(card(page, 'C')).press('Space')
  await expect.poll(saved).toBe('- ( ) A\n- ( ) B\n- (x) C')
  await expect(radio(card(page, 'C'))).toBeFocused()
})

test('an undo brings the earlier pick back', async ({ page }) => {
  const { saved } = await openBody(page, '- (x) A\n- ( ) B')
  await card(page, 'A').locator('.cm-line').click()
  await radio(card(page, 'B')).click()
  await expect(radio(card(page, 'B'))).toBeChecked()
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(saved).toBe('- (x) A\n- ( ) B')
})

test('clicking the picked option again leaves nothing picked', async ({ page }) => {
  const { saved } = await openBody(page, '- (x) A\n- ( ) B')
  await radio(card(page, 'A')).click()
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect.poll(saved).toBe('- ( ) A\n- ( ) B')
})

test('a picked option stands out and is not crossed out', async ({ page }) => {
  await openBody(page, QUESTION)
  const picked = card(page, 'Anywhere')
  await expect(picked.locator('.cm-line').first()).toHaveCSS('text-decoration-line', 'none')
  await expect(page.locator('.relay-task-done')).toHaveCount(0)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const look = (option: Locator) =>
      option.evaluate((each) => {
        const { backgroundColor, borderColor, borderWidth } = getComputedStyle(each, '::before')
        return { backgroundColor, borderColor, borderWidth }
      })
    const [on, off] = [await look(picked), await look(card(page, 'One file'))]
    expect(on.backgroundColor).not.toBe(off.backgroundColor)
    expect(on.borderColor).not.toBe(off.borderColor)
    expect(on.borderWidth).toBe('2px')
    await expect.poll(() => textBelowContrast(page, 4.5), { message: colorScheme }).toEqual([])
  }
})

test('a table and code under an option are inside its card', async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await openBody(page, QUESTION)
    const option = card(page, 'One file')
    const outer = (await option.boundingBox())!
    for (const inner of ['.cm-table-widget', '.cm-fenced-code:has-text("const name")']) {
      await expect(option.locator(inner)).toBeVisible()
      const box = (await option.locator(inner).boundingBox())!
      expect(box.x).toBeGreaterThan(outer.x)
      expect(box.x + box.width).toBeLessThan(outer.x + outer.width)
      expect(box.y + box.height).toBeLessThan(outer.y + outer.height)
    }
  }
})

test('a single option has an Agree button', async ({ page }) => {
  const { saved } = await openBody(page, '- ( ) Use the package\n\n  It is small.')
  await expect(page.getByRole('radio')).toHaveCount(0)
  await page.getByRole('button', { name: 'Agree', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Agreed' })).toBeVisible()
  await expect.poll(saved).toBe('- (x) Use the package\n\n  It is small.')
  await page.getByRole('button', { name: 'Agreed' }).click()
  await expect.poll(saved).toBe('- ( ) Use the package\n\n  It is small.')
})

test('the Agree button stays in the card when the title is long', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  for (const words of [4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    await openBody(page, `- ( ) ${'longer '.repeat(words)}`)
    const title = (await page.locator('.relay-choice-title').boundingBox())!
    const button = (await page.getByRole('button', { name: 'Agree' }).boundingBox())!
    expect(button.y, `${words} words`).toBeGreaterThan(title.y)
    expect(button.y + button.height, `${words} words`).toBeLessThanOrEqual(title.y + title.height)
  }
})

test('the + buttons of a table in a card or block are whole', async ({ page }) => {
  const table = '| a | b |\n  |---|---|\n  | 1 | 2 |'
  const bodies = {
    card: `- ( ) One\n\n  ${table}\n\n- ( ) Two`,
    'single card': `- ( ) One\n\n  ${table}`,
    block: `\`\`\`md\n${table.replaceAll('\n  ', '\n')}\n\`\`\``,
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [name, body] of Object.entries(bodies)) {
      await openBody(page, body)
      await page.locator('.cm-table-widget td').nth(1).hover()
      const wrap = (await page.locator('.cm-table-wrap').boundingBox())!
      for (const kind of ['row', 'column']) {
        const button = (await page.locator(`.cm-table-inserter--${kind}`).boundingBox())!
        const message = `${kind} in a ${name} at ${width}`
        expect(button.x, message).toBeGreaterThanOrEqual(wrap.x)
        expect(button.y, message).toBeGreaterThanOrEqual(wrap.y)
        expect(button.x + button.width, message).toBeLessThanOrEqual(wrap.x + wrap.width)
      }
    }
  }
})

test('a comment on an option stays marked after a pick', async ({ page }) => {
  const { id, saved } = await openBody(page, '- ( ) One\n- ( ) Two')
  await addThread(page, id, '- ( ) One', 'Why?')
  await radio(card(page, 'One')).click()
  await expect.poll(saved).toContain('- (x) One')
  await page.reload()
  await expect(card(page, 'One').locator('.relay-comment')).toHaveText('One')
})

test('a recommended option has a label', async ({ page }) => {
  await openBody(page, QUESTION)
  await expect(page.getByText('Recommended', { exact: true })).toHaveCount(1)
  await expect(card(page, 'One file')).toContainText('Recommended')
  await expect(page.locator('.cm-content')).not.toContainText('[recommended]')
})

test('the buttons are easy to tap on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await openBody(page, '- ( ) A\n- ( ) B\n- ( ) C\n\nor\n\n- ( ) D')
  const areas = await page.locator('.relay-choice button').evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect()
      const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      const reach = (stepX: number, stepY: number) => {
        let steps = 0
        while (
          document.elementFromPoint(middle.x + stepX * steps, middle.y + stepY * steps) === button
        )
          steps += 1
        return steps
      }
      return { width: reach(-1, 0) + reach(1, 0) - 1, height: reach(0, -1) + reach(0, 1) - 1 }
    }),
  )
  expect(areas).toHaveLength(4)
  for (const { width, height } of areas) {
    expect(width).toBeGreaterThanOrEqual(44)
    expect(height).toBeGreaterThanOrEqual(44)
  }
})

test('selected text and comments can be seen in a picked card', async ({ page }) => {
  const { id } = await openBody(page, QUESTION)
  const text = card(page, 'Anywhere').locator('.cm-line', { hasText: 'Less churn.' })
  const plain = await text.screenshot()
  await page.locator('.cm-content').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await expect(page.locator('.cm-selectionBackground').first()).toBeAttached()
  expect((await text.screenshot()).equals(plain)).toBe(false)

  await addThread(page, id, 'Less churn', 'Really?')
  await page.reload()
  const comment = card(page, 'Anywhere').locator('.relay-comment')
  await expect(comment).toHaveText('Less churn')
  await expect(comment).toHaveCSS('background-color', /rgba\(255, 215, 58/)
})

test('a selection starts at the left edge below a card', async ({ page }) => {
  await openBody(page, '- ( ) One\n\nText after the card.')
  await page.locator('.cm-content').focus()
  await page.keyboard.press('ControlOrMeta+a')
  const text = (await page.locator('.cm-line', { hasText: 'Text after' }).boundingBox())!
  const selection = page.locator('.cm-selectionBackground').last()
  await expect.poll(async () => (await selection.boundingBox())!.x - text.x).toBeLessThan(8)
})

test('agents learn how to write a choice', async ({ page }) => {
  await seed(page, [])
  const agent = mcpClient(page, await mintScopedToken(page, { name: 'choices', scope: 'read' }))
  const { data } = await agent.call('markdown_support')
  const choices = data.supported.find((item: { feature: string }) => item.feature === 'Choices')
  for (const part of ['- ( )', '- (x)', '[recommended]']) expect(choices.syntax).toContain(part)
})
