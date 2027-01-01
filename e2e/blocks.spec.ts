import { expect, test, type Page } from '@playwright/test'
import { openDoc, seed } from './helpers'

const PHONE = { width: 390, height: 844 }
const SMALL_TABLE = '| When | After |\n|---|---|\n| one | two |\n| three | four |'
const WIDE_TABLE = [
  '| Responsibility | Administrator | Documentation | Implementation |',
  '|---|---|---|---|',
  '| Synchronisation | Collaborators | Explanations | Configuration |',
].join('\n')

async function openBody(page: Page, body: string) {
  const { project, pages } = await seed(page, [{ title: 'Blocks', body }])
  await openDoc(page, project.id, pages[0]!.id)
}

const openTable = async (page: Page, table: string) => {
  await openBody(page, `Text before.\n\n${table}\n\nText after.`)
  await page.locator('.cm-table-widget').waitFor()
}

test('a table starts and ends where the text does', async ({ page }) => {
  await openTable(page, SMALL_TABLE)
  for (const size of [{ width: 1280, height: 900 }, PHONE]) {
    await page.setViewportSize(size)
    await expect(async () => {
      const edges = await page.evaluate(() => {
        const line = document.querySelector('.cm-line')!
        const { paddingLeft, paddingRight } = getComputedStyle(line)
        const text = line.getBoundingClientRect()
        const table = document.querySelector('.cm-table-widget')!.getBoundingClientRect()
        return {
          left: table.left - text.left - Number.parseFloat(paddingLeft),
          right: text.right - Number.parseFloat(paddingRight) - table.right,
        }
      })
      expect(Math.abs(edges.left)).toBeLessThan(1)
      expect(Math.abs(edges.right)).toBeLessThan(5)
    }).toPass()
  }
})

test('a table has inner lines and no box', async ({ page }) => {
  await openTable(page, SMALL_TABLE)
  const borders = await page.locator('.cm-table-widget').evaluate((table) => {
    const widths = (element: Element) => {
      const style = getComputedStyle(element)
      return [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ].join(' ')
    }
    return {
      table: widths(table),
      rows: [...table.querySelectorAll('tr')].map((row) => [...row.children].map(widths)),
    }
  })
  expect(borders).toEqual({
    table: '0px 0px 0px 0px',
    rows: [
      ['0px 1px 1px 0px', '0px 0px 1px 0px'],
      ['0px 1px 1px 0px', '0px 0px 1px 0px'],
      ['0px 1px 0px 0px', '0px 0px 0px 0px'],
    ],
  })
})

test('words in a narrow table stay whole', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openTable(page, WIDE_TABLE)
  const linesPerWord = await page.locator('.cm-table-widget').evaluate((table) => {
    const walker = document.createTreeWalker(table, NodeFilter.SHOW_TEXT)
    const lines: number[] = []
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent?.trim()) continue
      const word = document.createRange()
      word.selectNodeContents(walker.currentNode)
      lines.push(new Set([...word.getClientRects()].map((rect) => Math.round(rect.top))).size)
    }
    return lines
  })
  expect(linesPerWord).toEqual(Array.from({ length: 8 }, () => 1))
})

test('a wide table scrolls by itself on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openTable(page, WIDE_TABLE)
  const scrolled = await page.evaluate(() => {
    const wrap = document.querySelector('.cm-table-wrap')!
    wrap.scrollLeft = 50
    const scroller = document.querySelector('.cm-scroller')!
    return {
      table: wrap.scrollLeft,
      editor: scroller.scrollWidth - scroller.clientWidth,
      page: document.documentElement.scrollWidth,
    }
  })
  expect(scrolled).toEqual({ table: 50, editor: 0, page: PHONE.width })
})

test('the + buttons add a row and a column', async ({ page }) => {
  await openTable(page, SMALL_TABLE)
  const table = page.locator('.cm-table-widget')
  const edge = (await table.boundingBox())!
  const row = page.locator('.cm-table-inserter--row')
  const column = page.locator('.cm-table-inserter--column')

  await table.locator('td').first().hover()
  const rowBox = (await row.boundingBox())!
  const columnBox = (await column.boundingBox())!
  expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(edge.x)
  expect(columnBox.y + columnBox.height).toBeLessThanOrEqual(edge.y + 1)

  await row.click()
  await expect(table.locator('tr')).toHaveCount(4)
  await table.locator('td').first().hover()
  await column.click()
  await expect(table.locator('th')).toHaveCount(3)
})

test('the + buttons are whole and in place in a scrolled table on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openTable(page, WIDE_TABLE)
  const wrap = page.locator('.cm-table-wrap')
  const cell = page.locator('.cm-table-widget td').nth(1)
  const row = page.locator('.cm-table-inserter--row')
  const column = page.locator('.cm-table-inserter--column')
  for (const scrollLeft of [0, 120]) {
    await wrap.evaluate((element, left) => element.scrollTo({ left }), scrollLeft)
    await cell.hover()
    await expect(async () => {
      const [wrapBox, rowBox, columnBox, cellBox] = (
        await Promise.all([wrap, row, column, cell].map((each) => each.boundingBox()))
      ).map((box) => box!)
      expect(rowBox!.x).toBeGreaterThanOrEqual(wrapBox!.x)
      expect(rowBox!.x).toBeLessThan(wrapBox!.x + 5)
      const middle = columnBox!.x + columnBox!.width / 2
      expect(Math.abs(middle - cellBox!.x - cellBox!.width)).toBeLessThan(1.5)
    }).toPass({ timeout: 3000 })
  }
})

test('the + button of the last column is whole', async ({ page }) => {
  await openTable(page, SMALL_TABLE)
  await page.locator('.cm-table-widget td').nth(1).hover()
  const wrap = (await page.locator('.cm-table-wrap').boundingBox())!
  const button = (await page.locator('.cm-table-inserter--column').boundingBox())!
  expect(button.x + button.width).toBeLessThanOrEqual(wrap.x + wrap.width)
})

const finished = (page: Page) => page.locator('.relay-task-done')

test('a checked item is crossed out on all of its lines', async ({ page }) => {
  await openBody(page, '- [x] first line\n  second line\n- [ ] open')
  await expect(finished(page)).toHaveText(['first line', 'second line'])
  for (const line of await finished(page).all())
    await expect(line).toHaveCSS('text-decoration-line', 'line-through')
})

test('ticking and unticking changes the line at once', async ({ page }) => {
  await openBody(page, '- [ ] buy milk')
  const box = page.locator('.cm-task-checkbox')
  await expect(finished(page)).toHaveCount(0)
  await box.click()
  await expect(finished(page)).toHaveText(['buy milk'])
  await box.click()
  await expect(finished(page)).toHaveCount(0)
})

test('an open item under a checked one is not crossed out', async ({ page }) => {
  await openBody(page, '- [x] parent\n  - [ ] child\n  - note')
  await expect(finished(page)).toHaveText(['parent'])
  await expect(page.locator('.cm-line', { hasText: 'child' })).toHaveCSS(
    'text-decoration-line',
    'none',
  )
})
