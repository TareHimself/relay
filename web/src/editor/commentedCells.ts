import { type EditorView, ViewPlugin } from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'
import { cellSource } from './cellSelectionDraft'
import { type CommentMark, DRAFT_ID, shownMarks } from './commentsExtension'

const COMMENTED = 'relay-comment-cell'
const ACTIVE = 'relay-comment-cell--active'

function cellMarks(view: EditorView, cell: HTMLElement, marks: readonly CommentMark[]) {
  const from = Number(cell.dataset.cellFrom)
  if (from > view.state.doc.length) return []
  const to = from + cellSource(view.state, from).length
  return marks.filter((mark) => mark.from < to && mark.to > from)
}

function markCells(view: EditorView): void {
  const marks = shownMarks(view.state).filter(({ id }) => id !== DRAFT_ID)
  for (const cell of view.dom.querySelectorAll<HTMLElement>('[data-cell-from]')) {
    const own = cellMarks(view, cell, marks)
    cell.classList.toggle(COMMENTED, own.length > 0)
    cell.classList.toggle(
      ACTIVE,
      own.some(({ active }) => active),
    )
  }
}

export const commentedCells: MarkdownExtension = {
  name: 'relay-commented-cells',
  version: '1.0.0',
  extensions: [
    ViewPlugin.define((view: EditorView) => {
      const schedule = () =>
        view.requestMeasure({ key: COMMENTED, read: () => null, write: () => markCells(view) })
      schedule()
      return { update: schedule }
    }),
  ],
}
