import {
  EditorSelection,
  type EditorState,
  Prec,
  type Range,
  type TransactionSpec,
} from '@codemirror/state'
import { BlockWrapper, Decoration, type DecorationSet, EditorView } from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'
import { markdownBlocks, pageMarkdown } from './markdownBlockSyntax'
import { syntaxTreeField } from './syntaxTreeField'

const frame = BlockWrapper.create({ tagName: 'div', attributes: { class: 'relay-md-frame' } })
const openingLine = Decoration.line({ class: 'relay-md-open' })
const closingLine = Decoration.line({ class: 'relay-md-close' })
const hidden = Decoration.replace({})
const languageTag = Decoration.mark({
  class: 'relay-md-language',
  attributes: { title: 'Click to show the Markdown source. This sets the language to text' },
})

export function frameWrappers(state: EditorState): Range<BlockWrapper>[] {
  return markdownBlocks(state).map(({ opening, to }) =>
    frame.range(opening.from, state.doc.lineAt(to).to),
  )
}

interface Frames {
  lines: DecorationSet
  indents: DecorationSet
}

function build(state: EditorState): Frames {
  const lines: Range<Decoration>[] = []
  const spaces: Range<Decoration>[] = []
  for (const { opening, closing, language, indents } of markdownBlocks(state)) {
    lines.push(openingLine.range(opening.from), languageTag.range(language.from, language.to))
    for (const indent of indents)
      if (indent.from < indent.to) spaces.push(hidden.range(indent.from, indent.to))
    if (closing) lines.push(closingLine.range(closing.from))
  }
  return {
    lines: Decoration.set(lines, true),
    indents: Decoration.set(spaces, true),
  }
}

const frames = syntaxTreeField(build, (field) => [
  EditorView.decorations.from(field, ({ lines }) => lines),
  EditorView.decorations.from(field, ({ indents }) => indents),
  EditorView.atomicRanges.of((view) => view.state.field(field).indents),
])

function showSource(state: EditorState, pos: number): TransactionSpec | null {
  const block = markdownBlocks(state).find(
    ({ language }) => language.from <= pos && pos <= language.to,
  )
  if (!block) return null
  const changes = state.changes({ ...block.language, insert: 'text' })
  const contentFrom = changes.mapPos(Math.min(block.opening.to + 1, state.doc.length), 1)
  return { changes, selection: EditorSelection.cursor(contentFrom), userEvent: 'language' }
}

const languageClicks = EditorView.domEventHandlers({
  mousedown(event, view) {
    const tag = (event.target as Element).closest('.relay-md-language')
    const change = tag && event.button === 0 && showSource(view.state, view.posAtDOM(tag))
    if (!change) return false
    event.preventDefault()
    view.dispatch(change)
    return true
  },
})

export const markdownBlock: MarkdownExtension = {
  name: 'relay-markdown-block',
  version: '1.0.0',
  extensions: [Prec.highest(pageMarkdown.language.extension), frames, languageClicks],
}
