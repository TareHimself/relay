import {
  type ChangeDesc,
  EditorSelection,
  EditorState,
  Transaction,
  type TransactionSpec,
} from '@codemirror/state'
import {
  type Edit,
  innermost,
  isBlank,
  type Page,
  takesLanguage,
  textStart,
  visibleEdits,
} from './markdownBlockEdits'
import type { TextRange } from '@shared/anchors'
import { type MarkdownBlock, markdownBlocks } from './markdownBlockSyntax'

const GUARDED = ['delete', 'input', 'move'] as const

export const pageOf = (state: EditorState): Page => ({
  doc: state.doc,
  blocks: markdownBlocks(state),
})

function editsOf({ changes, newDoc, newSelection }: Transaction): Edit[] {
  const edits: Edit[] = []
  const { head } = newSelection.main
  changes.iterChangedRanges((from, to, fromB, toB) => {
    const holdsCaret = fromB < toB && head >= fromB && head <= toB
    edits.push({
      from,
      to,
      insert: newDoc.sliceString(fromB, toB),
      caretInInsert: holdsCaret ? head - fromB : null,
    })
  })
  return edits
}

function dedent(page: Page, edit: Edit): Edit {
  const from = textStart(page, edit.from)
  const spaces = /^[ \t]*/.exec(page.doc.sliceString(from, page.doc.lineAt(from).to))![0].length
  return { ...edit, from, to: from + Math.min(spaces, edit.to - edit.from) }
}

function withoutHiddenIndent(page: Page, transaction: Transaction, edit: Edit): Edit {
  const { main } = transaction.startState.selection
  const line = page.doc.lineAt(edit.from)
  const start = textStart(page, edit.from)
  const removesIndent = edit.from < Math.min(start, edit.to)
  if (!removesIndent) return edit
  if (transaction.isUserEvent('delete.dedent')) return dedent(page, edit)
  if (!main.empty || main.head !== edit.to || edit.to > line.to) return edit
  if (transaction.isUserEvent('delete'))
    return main.head === start ? { ...edit, from: line.from - 1, insert: '' } : edit
  const leavesContainer = transaction.isUserEvent('input') && !edit.insert.includes('\n')
  if (!leavesContainer) return edit
  return main.head > start
    ? { from: start, to: main.head, insert: '', caretInInsert: null }
    : { from: main.head, to: main.head, insert: '\n', caretInInsert: 1 }
}

function besideBlock(page: Page, edits: readonly Edit[]): TransactionSpec {
  const removes = (newline: number) => edits.some(({ from, to }) => newline >= from && newline < to)
  const touches = ({ opening, closing }: MarkdownBlock) =>
    [opening.from - 1, opening.to, closing && closing.from - 1, closing?.to].some(
      (newline) => typeof newline === 'number' && removes(newline),
    )
  const block = innermost(page.blocks, touches)
  if (!block) return {}
  const { from, opening, closing, content } = block
  if (closing && isBlank(page.doc, block))
    return { changes: { from, to: closing.to }, selection: EditorSelection.cursor(from) }
  if (!content) return {}
  if (closing && removes(closing.to)) return { selection: EditorSelection.cursor(content.to) }
  if (!removes(opening.from - 1)) return {}
  return { selection: EditorSelection.cursor(textStart(page, content.from)) }
}

function visibleCaret(page: Page, changes: ChangeDesc, caret: number): number {
  const isOn = ({ from, to }: TextRange) => {
    const start = changes.mapPos(from, 1)
    const end = changes.mapPos(to, -1)
    return start < end && caret >= start && caret <= end
  }
  const block = innermost(
    page.blocks.filter((each) => !takesLanguage(page.doc, each)),
    ({ opening, closing }) => isOn(opening) || (closing !== null && isOn(closing)),
  )
  if (!block?.content) return caret
  const { opening, content } = block
  const inside = isOn(opening)
    ? changes.mapPos(textStart(page, content.from), -1)
    : changes.mapPos(content.to, 1)
  return inside === caret ? caret : visibleCaret(page, changes, inside)
}

function apply(page: Page, state: EditorState, edits: readonly Edit[]): TransactionSpec {
  const changes = state.changes(edits)
  const { selection } = state
  if (selection.ranges.length > 1) return { changes, selection: selection.map(changes, 1) }
  const head = Math.max(selection.main.head, textStart(page, selection.main.head))
  const typed = edits.find(({ caretInInsert }) => caretInInsert !== null)
  const isElsewhere = !typed && edits.every(({ from, to }) => head < from || head > to)
  if (isElsewhere) return { changes, selection: selection.map(changes) }
  const caret = typed
    ? changes.mapPos(typed.from, -1) + typed.caretInInsert!
    : changes.mapPos(head, 1)
  return { changes, selection: EditorSelection.cursor(visibleCaret(page, changes, caret)) }
}

const isSame = (edits: readonly Edit[], others: readonly Edit[]) =>
  edits.length === others.length &&
  edits.every(({ from, to, insert }, index) => {
    const other = others[index]!
    return from === other.from && to === other.to && insert === other.insert
  })

function withVisibleCaret(page: Page, transaction: Transaction): readonly TransactionSpec[] {
  const { startState, changes, newSelection } = transaction
  const before = startState.selection.main.head
  const wasHidden = visibleCaret(page, startState.changes(), before) !== before
  const { head, empty } = newSelection.main
  const caret = visibleCaret(page, changes, head)
  if (wasHidden || !empty || caret === head) return [transaction]
  return [transaction, { selection: EditorSelection.cursor(caret), sequential: true }]
}

function staysOnItsSide({ blocks }: Page, edits: readonly Edit[]): boolean {
  const cutsFence = blocks.some(({ opening, closing }) =>
    [opening, closing].some(
      (fence) => fence && edits.some(({ from, to }) => from < fence.to && to > fence.from),
    ),
  )
  const blockAt = (pos: number) =>
    innermost(
      blocks,
      ({ opening, closing, to }) => pos >= opening.to && pos <= (closing?.from ?? to),
    )
  return !cutsFence && new Set(edits.map(({ from }) => blockAt(from))).size <= 1
}

function insideTheSameBlock(page: Page, state: EditorState, edits: readonly Edit[]) {
  const { head, empty } = state.selection.main
  const block = innermost(
    page.blocks,
    ({ content }) => content !== null && head >= content.from && head <= content.to,
  )
  const atCaret = edits.some(({ from, to }) => from <= head && head <= to)
  if (!empty || !block || !atCaret) return edits
  return edits.filter(({ from, to }) => from >= block.opening.to && to <= block.to)
}

export const markdownBlockGuard = EditorState.transactionFilter.of((transaction) => {
  const userEvent = GUARDED.find((event) => transaction.isUserEvent(event))
  if (!transaction.docChanged || !userEvent) return transaction
  const { startState: state } = transaction
  const page = pageOf(state)
  if (page.blocks.length === 0) return transaction
  const original = editsOf(transaction)
  const isDropped = transaction.isUserEvent('input.drop') || transaction.isUserEvent('move.drop')
  if (userEvent === 'move' && !isDropped) return staysOnItsSide(page, original) ? transaction : []
  const isTypedOrPasted = userEvent === 'input' && !isDropped
  const near = isTypedOrPasted ? insideTheSameBlock(page, state, original) : original
  const wanted = near.map((edit) => withoutHiddenIndent(page, transaction, edit))
  const isPasted = isDropped || transaction.isUserEvent('input.paste')
  const edits = wanted.flatMap((edit) => visibleEdits(page, edit, isPasted))
  if (isSame(original, edits)) return withVisibleCaret(page, transaction)
  const isCaretDeletion = edits.length === 0 && state.selection.main.empty
  const spec = isCaretDeletion ? besideBlock(page, wanted) : apply(page, state, edits)
  return {
    ...spec,
    userEvent: transaction.annotation(Transaction.userEvent) ?? userEvent,
    scrollIntoView: transaction.scrollIntoView,
  }
})
