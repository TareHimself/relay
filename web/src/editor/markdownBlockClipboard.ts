import type { EditorState, Extension } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import { containerPrefix, innermost, withoutIndent } from './markdownBlockEdits'
import { markdownBlocks } from './markdownBlockSyntax'

interface CopiedLines {
  indent: string
  startsWithIndent: boolean
}

function copiedLines(state: EditorState): CopiedLines {
  const { from, to, empty } = state.selection.main
  const block = innermost(
    markdownBlocks(state),
    ({ content }) => content !== null && from >= content.from && to <= content.to,
  )
  return {
    indent: block ? containerPrefix(block) : '',
    startsWithIndent: empty || from === state.doc.lineAt(from).from,
  }
}

const withoutIndents = (text: string, { indent, startsWithIndent }: CopiedLines) =>
  text
    .split('\n')
    .map((line, index) =>
      index > 0 || startsWithIndent ? (withoutIndent(line, indent) ?? line) : line,
    )
    .join('\n')

const packageCopySkipsTheOutputFilter = ViewPlugin.define((view) => {
  let copied: CopiedLines | null = null
  const beforePackage = () => {
    copied = view.state.selection.main.empty ? null : copiedLines(view.state)
  }
  const afterPackage = ({ clipboardData }: ClipboardEvent) => {
    if (!copied?.indent || !clipboardData) return
    const text = clipboardData.getData('text/plain')
    clipboardData.setData('text/plain', withoutIndents(text, copied))
  }
  const events = ['copy', 'cut'] as const
  for (const event of events) {
    view.dom.addEventListener(event, beforePackage, true)
    view.dom.addEventListener(event, afterPackage)
  }
  return {
    destroy() {
      for (const event of events) {
        view.dom.removeEventListener(event, beforePackage, true)
        view.dom.removeEventListener(event, afterPackage)
      }
    },
  }
})

export const markdownBlockClipboard: Extension = [
  EditorView.clipboardOutputFilter.of((text, state) => withoutIndents(text, copiedLines(state))),
  packageCopySkipsTheOutputFilter,
]
