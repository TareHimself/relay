import { type EditorView, ViewPlugin } from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'

function wrapOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  if (target.closest('[data-cell-from][contenteditable]')) return null
  return target.closest<HTMLElement>('[data-tablev2-from]')
}

function keepInsertersWhileInside(target: EventTarget | null): void {
  const wrap = wrapOf(target)
  if (!wrap) return
  for (const button of wrap.querySelectorAll<HTMLElement>(':scope > .cm-table-inserter')) {
    if (button.style.display === 'none' && button.dataset.pos) button.style.display = 'flex'
  }
}

function placeInScrolledTable(wrap: HTMLElement): void {
  const row = wrap.querySelector<HTMLElement>(':scope > .cm-table-inserter--row')
  const column = wrap.querySelector<HTMLElement>(':scope > .cm-table-inserter--column')
  const cell = wrap.querySelector(`[data-cell-from="${column?.dataset.pos}"]`)
  if (!row || !column || !cell) return
  const gutter = Number.parseFloat(getComputedStyle(wrap).paddingLeft)
  const cellRight = cell.getBoundingClientRect().right - wrap.getBoundingClientRect().left
  row.style.left = `${wrap.scrollLeft + (gutter - row.offsetWidth) / 2}px`
  const columnLeft = Math.min(
    cellRight - column.offsetWidth / 2,
    wrap.clientWidth - column.offsetWidth,
  )
  column.style.left = `${wrap.scrollLeft + columnLeft}px`
}

export const tableInserters: MarkdownExtension = {
  name: 'relay-table-inserters',
  version: '1.0.0',
  extensions: [
    ViewPlugin.define((view: EditorView) => {
      const onMouseMove = (event: MouseEvent) =>
        queueMicrotask(() => {
          keepInsertersWhileInside(event.target)
          const wrap = wrapOf(event.target)
          if (wrap) placeInScrolledTable(wrap)
        })
      const onScroll = (event: Event) => {
        const wrap = wrapOf(event.target)
        if (wrap) placeInScrolledTable(wrap)
      }
      view.dom.addEventListener('mousemove', onMouseMove)
      view.dom.addEventListener('scroll', onScroll, true)
      return {
        destroy() {
          view.dom.removeEventListener('mousemove', onMouseMove)
          view.dom.removeEventListener('scroll', onScroll, true)
        },
      }
    }),
  ],
}
