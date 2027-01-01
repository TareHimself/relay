import { EditorSelection, EditorState, Prec, type Transaction } from '@codemirror/state'
import { type EditorView, keymap } from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'
import type { TextRange } from '@shared/anchors'
import { markdownBlockClipboard } from './markdownBlockClipboard'
import { parsedTree } from './fences'
import { containerPrefix, innermost, isBlank, textStart } from './markdownBlockEdits'
import { markdownBlockGuard, pageOf } from './markdownBlockGuard'
import { type MarkdownBlock, markdownBlocks } from './markdownBlockSyntax'

const BARE_FENCE = /^[>\s]*(`{3,}|~{3,})\s*$/

function caretTarget(transaction: Transaction, head: number): number | null {
  const { startState: state } = transaction
  const line = state.doc.lineAt(head)
  const block = markdownBlocks(state).find(
    ({ opening, closing }) => line.from === opening.from || line.from === closing?.from,
  )
  if (!block?.content) return null
  const { opening, closing, content } = block
  const byPointer = transaction.isUserEvent('select.pointer')
  const goesBack = !byPointer && head < state.selection.main.head
  if (line.from === opening.from) {
    if (isBlank(state.doc, block)) return null
    return goesBack && opening.from > 0 ? opening.from - 1 : textStart(pageOf(state), content.from)
  }
  const hasLineBelow = line.to < state.doc.length
  return closing && !byPointer && !goesBack && hasLineBelow ? closing.to + 1 : content.to
}

const skipFenceLines = () =>
  EditorState.transactionFilter.of((transaction) => {
    const { docChanged, selection } = transaction
    if (docChanged || !selection || selection.ranges.length > 1 || !selection.main.empty)
      return transaction
    const target = caretTarget(transaction, selection.main.head)
    if (target === null || target === selection.main.head) return transaction
    return [transaction, { selection: EditorSelection.cursor(target), sequential: true }]
  })

/** The changed places in the new text, or none if the edit also changes the block's own fences. */
function changesInside({ changes }: Transaction, block: MarkdownBlock): TextRange[] {
  const inner = block.content ?? { from: block.opening.to, to: block.opening.to }
  const inside: TextRange[] = []
  let cutsFence = false
  changes.iterChangedRanges((from, to, newFrom, newTo) => {
    if (from >= inner.from && to <= inner.to) inside.push({ from: newFrom, to: newTo })
    else if (from < block.to && to > block.from) cutsFence = true
  })
  return cutsFence ? [] : inside
}

function longestFence({ newDoc }: Transaction, ranges: readonly TextRange[], char: string): number {
  let longest = 0
  for (const { from, to } of ranges)
    for (let pos = from; pos <= to; pos = newDoc.lineAt(pos).to + 1) {
      const marker = BARE_FENCE.exec(newDoc.lineAt(pos).text)?.[1]
      if (marker?.startsWith(char)) longest = Math.max(longest, marker.length)
    }
  return longest
}

const LENGTHENING_EVENTS = ['input', 'delete', 'move']

const lengthenFences = EditorState.transactionFilter.of((transaction) => {
  const isEdit = LENGTHENING_EVENTS.some((event) => transaction.isUserEvent(event))
  if (!transaction.docChanged || !isEdit) return transaction
  const { startState: state } = transaction
  const innerToOuter = markdownBlocks(state)
    .filter((block) => block.closing)
    .map((block) => ({ block, ranges: changesInside(transaction, block) }))
    .filter(({ ranges }) => ranges.length > 0)
    .reverse()
  const changes: { from: number; insert: string }[] = []
  const longestInside = { '`': 0, '~': 0 }
  for (const { block, ranges } of innerToOuter) {
    const [opening] = block.fences
    const fence = state.sliceDoc(opening!.from, opening!.to)
    const char = fence.startsWith('~') ? '~' : '`'
    const longest = Math.max(longestInside[char], longestFence(transaction, ranges, char))
    const length = Math.max(fence.length, longest + 1)
    longestInside[char] = length
    const insert = char.repeat(length - fence.length)
    if (insert) changes.push(...block.fences.map(({ to }) => ({ from: to, insert })))
  }
  return changes.length > 0 ? [transaction, { changes }] : transaction
})

function enterContent({ state, dispatch }: EditorView): boolean {
  const { main } = state.selection
  const block = markdownBlocks(state).find(({ opening }) => opening.to === main.head)
  if (!main.empty || !block?.content || !isBlank(state.doc, block)) return false
  const firstLine = state.doc.lineAt(block.content.from)
  dispatch(state.update({ selection: EditorSelection.cursor(firstLine.to), scrollIntoView: true }))
  return true
}

const OWN_ENTER = new Set(['ListItem', 'Blockquote', 'FencedCode', 'Table'])

function isPlainText(state: EditorState, block: MarkdownBlock): boolean {
  let node = parsedTree(state).resolveInner(state.selection.main.head, -1)
  while (node.parent && node.from > block.from) {
    if (OWN_ENTER.has(node.name)) return false
    node = node.parent
  }
  return true
}

/** CodeMirror would continue the list or quote around the block instead. */
function plainNewLine({ state, dispatch }: EditorView): boolean {
  const { head, empty } = state.selection.main
  const block = innermost(
    markdownBlocks(state),
    ({ content }) => content !== null && head >= content.from && head <= content.to,
  )
  if (!empty || !block || !containerPrefix(block) || !isPlainText(state, block)) return false
  dispatch(state.update(state.replaceSelection('\n'), { userEvent: 'input', scrollIntoView: true }))
  return true
}

export const markdownBlockCaret: MarkdownExtension = {
  name: 'relay-markdown-block-caret',
  version: '1.0.0',
  extensions: [
    Prec.lowest(skipFenceLines()),
    Prec.highest(skipFenceLines()),
    lengthenFences,
    markdownBlockGuard,
    markdownBlockClipboard,
    Prec.highest(
      keymap.of([
        { key: 'Enter', run: enterContent },
        { key: 'Enter', run: plainNewLine },
      ]),
    ),
  ],
}
