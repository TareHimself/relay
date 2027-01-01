import { expect, test, type Locator, type Page } from '@playwright/test'
import { textBelowContrast } from './contrast'
import { addThread, ORIGIN, openDoc, seed } from './helpers'

const PHONE = { width: 390, height: 844 }
const BODY = [
  'A page with **bold**, `inline code` and a [link](https://example.com).',
  '## Section',
  '- [x] finished',
  '- [ ] open',
  '',
  '```ts',
  'const same = (a: string) => a !== "b" // compare',
  '```',
  '',
  '| Name | Use |',
  '|---|---|',
  '| one | first |',
  '',
  '> A quote',
  '',
  'The end.',
].join('\n')

async function openSample(page: Page) {
  const { project, pages } = await seed(page, [{ title: 'Design', body: BODY }])
  await openDoc(page, project.id, pages[0]!.id)
  await expect(page.locator('.cm-fenced-code').first()).toBeVisible()
  return { project, doc: pages[0]! }
}

const styleOf = (locator: Locator, property: string) =>
  locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property)

const backgroundAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([left, top]) => {
      let element = document.elementFromPoint(left!, top!)
      while (element && getComputedStyle(element).backgroundColor === 'rgba(0, 0, 0, 0)')
        element = element.parentElement
      return element ? getComputedStyle(element).backgroundColor : 'none'
    },
    [x, y],
  )

async function mainColours(page: Page) {
  const text = page.locator('.cm-line').first()
  const box = (await text.boundingBox())!
  return {
    page: await backgroundAt(page, box.x + 2, box.y + 2),
    surround: await backgroundAt(page, 1270, 850),
    sidebar: await backgroundAt(page, 4, 600),
    text: await styleOf(text, 'color'),
  }
}

test('light mode has the colours of the mockup', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openSample(page)
  expect(await mainColours(page)).toEqual({
    page: 'rgb(255, 255, 255)',
    surround: 'rgb(243, 244, 242)',
    sidebar: 'rgb(236, 238, 235)',
    text: 'rgb(28, 31, 29)',
  })
})

test('dark mode has the dark colours', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await openSample(page)
  expect(await mainColours(page)).toEqual({
    page: 'rgb(24, 27, 25)',
    surround: 'rgb(16, 18, 17)',
    sidebar: 'rgb(20, 23, 21)',
    text: 'rgb(228, 232, 229)',
  })
})

test('text has enough contrast on every screen', async ({ page }) => {
  const { project, pages } = await seed(page, [{ title: 'Contrast', body: BODY }])
  await addThread(page, pages[0]!.id, 'finished', 'Is this done? @claude')
  const expectReadable = async (screen: string) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await expect
        .poll(() => textBelowContrast(page, 4.5), { message: `${screen}, ${colorScheme}` })
        .toEqual([])
    }
  }

  await openDoc(page, project.id, pages[0]!.id)
  await expect(page.locator('.relay-comment')).toBeVisible()
  await expectReadable('doc')
  await page.locator('.relay-comment').click()
  await expect(page.locator('.relay-comment--active')).toBeVisible()
  await expectReadable('doc with a clicked comment')

  await page.goto(`/projects/${project.id}`)
  await expect(page.getByText('Contrast').first()).toBeVisible()
  await expectReadable('home')
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Search docs and comments…').fill('finished')
  await expect(page.locator('.mantine-Spotlight-action').first()).toBeVisible()
  await expectReadable('search')

  await page.goto('/settings')
  await expect(page.getByLabel('Display name')).toBeVisible()
  await expectReadable('settings')
  await page.context().clearCookies()
  await page.goto('/')
  await expect(page.getByText('Sign in to continue')).toBeVisible()
  await expectReadable('login')
})

test('pages use Inter and code uses JetBrains Mono', async ({ page }) => {
  await openSample(page)
  expect(await styleOf(page.locator('.cm-line').first(), 'font-family')).toMatch(
    /^"Inter Variable"/,
  )
  expect(await styleOf(page.locator('.cm-fenced-code').first(), 'font-family')).toMatch(
    /^"JetBrains Mono Variable"/,
  )
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family)
  })
  expect(loaded.join()).toContain('Inter Variable')
  expect(loaded.join()).toContain('JetBrains Mono Variable')
})

test('nothing is loaded from another site', async ({ page }) => {
  const requested: URL[] = []
  page.on('request', (request) => requested.push(new URL(request.url())))
  await openSample(page)
  await page.evaluate(() => document.fonts.ready)
  await page.goto('/settings')
  await expect(page.getByLabel('Display name')).toBeVisible()
  const remote = requested.filter(
    ({ protocol, origin }) => /^http/.test(protocol) && origin !== ORIGIN,
  )
  expect(remote.map(String)).toEqual([])
  expect(requested.some(({ pathname }) => pathname.endsWith('.woff2'))).toBe(true)
})

test('page text is 17px with a line height of 1.7', async ({ page }) => {
  await openSample(page)
  const text = page.locator('.cm-line').first()
  expect(await styleOf(text, 'font-size')).toBe('17px')
  expect(Number.parseFloat(await styleOf(text, 'line-height'))).toBeCloseTo(17 * 1.7, 1)
})

test('text follows the text size set in the browser', async ({ page }) => {
  await openSample(page)
  await page.addStyleTag({ content: 'html { font-size: 20px }' })
  await expect(page.locator('.cm-line').first()).toHaveCSS('font-size', '21.25px')
  await expect(page.getByRole('heading', { name: 'Design', exact: true })).toHaveCSS(
    'font-size',
    '50px',
  )
})

test('small headings and footnotes keep their own sizes', async ({ page }) => {
  const body = 'Text[^1]\n\n#### Fourth\n\n[^1]: A note'
  const { project, pages } = await seed(page, [{ title: 'Sizes', body }])
  await openDoc(page, project.id, pages[0]!.id)
  await expect(page.locator('.cm-heading--4')).toHaveCSS('font-size', '18.4px')
  await expect(page.locator('.cm-footnote-def').first()).toHaveCSS('font-size', '14.875px')
})

test('the page title is smaller on a phone', async ({ page }) => {
  await openSample(page)
  const title = page.getByRole('heading', { name: 'Design', exact: true })
  await expect(title).toHaveCSS('font-size', '40px')
  await page.setViewportSize(PHONE)
  await expect(title).toHaveCSS('font-size', '30px')
})

test('code does not join signs', async ({ page }) => {
  await openSample(page)
  for (const code of ['.cm-fenced-code', '.cm-inline-code'])
    await expect(page.locator(code).first()).toHaveCSS('font-variant-ligatures', 'none')
})

test('text fields have 16px text on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE)
  const { project, doc } = await openSample(page)
  await page.getByRole('button', { name: 'Add a page comment…' }).click()
  await expect(page.locator('textarea:focus')).toHaveCSS('font-size', '16px')
  await page.goto('/settings')
  const fields = page.locator('input:not([type=checkbox], [type=radio], [type=hidden]), textarea')
  await expect(page.getByLabel('Display name')).toHaveCSS('font-size', '16px')
  const sizes = await fields.evaluateAll((all) =>
    all.map((each) => getComputedStyle(each).fontSize),
  )
  expect(new Set(sizes)).toEqual(new Set(['16px']))
  await page.goto(`/projects/${project.id}/docs/${doc.id}`)
  await expect(page.getByPlaceholder('Add tags')).toHaveCSS('font-size', '16px')
})

test('the font licenses are served', async ({ page }) => {
  const response = await page.request.get('/font-licenses.txt')
  expect(response.headers()['content-type']).toContain('text/plain')
  const text = await response.text()
  expect(text).toContain('The Inter Project Authors')
  expect(text).toContain('The JetBrains Mono Project Authors')
  expect(text).toContain('SIL OPEN FONT LICENSE Version 1.1')
})

const MARK = 'rgba(255, 215, 58, 0.3)'
const CLICKED_MARK = 'rgba(255, 207, 33, 0.6)'

async function openWithComments(page: Page) {
  const { project, pages } = await seed(page, [
    { title: 'Marks', body: 'First words.\n\nOther text.' },
  ])
  await addThread(page, pages[0]!.id, 'First words', 'One')
  await addThread(page, pages[0]!.id, 'Other text', 'Two')
  await openDoc(page, project.id, pages[0]!.id)
  const marks = page.locator('.relay-comment')
  await expect(marks).toHaveCount(2)
  return marks
}

test('commented text is marked before anyone clicks it', async ({ page }) => {
  for (const mark of await (await openWithComments(page)).all()) {
    await expect(mark).toHaveCSS('background-color', MARK)
    await expect(mark).toHaveCSS('border-bottom', '2px solid rgb(224, 178, 0)')
  }
})

test('a clicked comment has a stronger mark', async ({ page }) => {
  const marks = await openWithComments(page)
  await marks.first().click()
  await expect(marks.first()).toHaveCSS('background-color', CLICKED_MARK)
  await expect(marks.last()).toHaveCSS('background-color', MARK)
})

test('commented text in a table is marked, and stronger when clicked', async ({ page }) => {
  const body = '| Name | Use |\n|---|---|\n| one | first |'
  const { project, pages } = await seed(page, [{ title: 'Marks', body }])
  await addThread(page, pages[0]!.id, 'Use', 'In the header')
  await addThread(page, pages[0]!.id, 'first', 'In a cell')
  await openDoc(page, project.id, pages[0]!.id)
  const marked = page.locator('.relay-comment-cell')
  await expect(marked).toHaveText(['Use', 'first'])
  const [header, cell] = [marked.first(), marked.last()]
  await expect(header).toHaveCSS('background-color', MARK)
  await expect(cell).toHaveCSS('background-color', MARK)
  await page.getByText('In the header').click()
  await expect(header).toHaveCSS('background-color', CLICKED_MARK)
  await page.getByText('In a cell').click()
  await expect(cell).toHaveCSS('background-color', CLICKED_MARK)
})

test('selected text shows through code and comment marks', async ({ page }) => {
  const body = 'Some `inline` text.\n\n```ts\nconst a = 1\n```'
  const { project, pages } = await seed(page, [{ title: 'Marks', body }])
  await addThread(page, pages[0]!.id, 'Some `inline`', 'On code')
  await openDoc(page, project.id, pages[0]!.id)
  await expect(page.locator('.relay-comment').first()).toBeVisible()
  const code = page.locator('.cm-fenced-code', { hasText: 'const a' })
  const chip = page.locator('.cm-inline-code')
  const plain = [await code.screenshot(), await chip.screenshot()]
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+a')
  await expect(page.locator('.cm-selectionBackground').first()).toBeAttached()
  for (const covered of [code, chip, page.locator('.relay-comment').first()])
    expect(await styleOf(covered, 'background-color')).toMatch(/^rgba\(.*0\.\d+\)$/)
  expect((await code.screenshot()).equals(plain[0]!)).toBe(false)
  expect((await chip.screenshot()).equals(plain[1]!)).toBe(false)
})

const SELECTION = 'rgb(195, 227, 209)'

test('a selection is visible in every place it can be', async ({ page }) => {
  const body = 'Some words here.\n\n| Name | Use |\n|---|---|\n| one | first |'
  const { project, pages } = await seed(page, [{ title: 'Marks', body }])
  await addThread(page, pages[0]!.id, 'one', 'In a cell')
  await openDoc(page, project.id, pages[0]!.id)

  const commented = page.locator('.relay-comment-cell')
  await expect(commented).toHaveText(['one'])
  await page.locator('.cm-table-widget th').first().hover()
  await page.mouse.down()
  await page.getByRole('cell', { name: 'first' }).hover()
  await page.mouse.up()
  const selectedCells = page.locator('.cm-table-cell--selected')
  await expect(selectedCells).toHaveText(['Name', 'Use', 'one', 'first'])
  for (const cell of await selectedCells.all())
    await expect(cell).toHaveCSS('background-color', SELECTION)

  await page.locator('.cm-line').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  const selection = page.locator('.cm-selectionBackground').first()
  await expect(selection).toHaveCSS('background-color', SELECTION)
  await page.getByRole('button', { name: 'Comment', exact: true }).click()
  const draft = page.locator('.relay-comment--draft')
  await expect(draft).toBeVisible()
  expect(await styleOf(draft, 'background-color')).toMatch(/^rgba\(.*0\.\d+\)$/)
  await expect(page.locator('.cm-editor').first()).not.toHaveClass(/cm-focused/)
  await expect(selection).toHaveCSS('background-color', 'rgb(201, 207, 200)')
})
