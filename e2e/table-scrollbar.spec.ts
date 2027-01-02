import { expect, test } from '@playwright/test'
import { openDoc, seed } from './helpers'

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test('pointing at a table that fits shows no scrollbar', async ({ page }) => {
  const table = '| Page | What |\n|---|---|\n| `a.md` | one |\n| `b.md` | two |'
  const body = `${table}\n\n- ( ) Option\n\n  ${table.replaceAll('\n', '\n  ')}\n\nText after.`
  const { project, pages } = await seed(page, [{ title: 'Table', body }])
  await openDoc(page, project.id, pages[0]!.id)
  const wraps = page.locator('.cm-table-wrap')
  await expect(wraps).toHaveCount(2)
  for (const width of [1280, 1281, 1600]) {
    await page.setViewportSize({ width, height: 900 })
    for (const zoom of ['1', '1.1', '1.25']) {
      await page.evaluate((value) => (document.documentElement.style.zoom = value), zoom)
      for (const wrap of await wraps.all()) {
        await page.mouse.move(0, 0)
        const size = () =>
          wrap.evaluate((element: HTMLElement) => ({
            height: element.offsetHeight,
            scrollbar: element.offsetHeight - element.clientHeight,
          }))
        const before = await size()
        expect(before.scrollbar).toBe(0)
        for (const cell of await wrap.locator('th, td').all()) {
          await cell.hover()
          expect(await size(), `${width}px wide, zoom ${zoom}`).toEqual(before)
        }
        await wrap.locator('.cm-table-inserter--column').hover()
        expect(await size(), `+ button, ${width}px wide, zoom ${zoom}`).toEqual(before)
      }
    }
  }
})
