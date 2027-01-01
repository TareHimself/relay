import { syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'

const finished = Decoration.mark({ class: 'relay-task-done' })
const MARKER_LENGTH = '[x]'.length

interface TextRange {
  from: number
  to: number
}

export function finishedTaskText(state: EditorState, within: TextRange): TextRange[] {
  const ranges: TextRange[] = []
  syntaxTree(state).iterate({
    ...within,
    enter: (node) => {
      if (node.name !== 'Task') return
      const textFrom = node.from + MARKER_LENGTH
      if (state.sliceDoc(node.from, textFrom).toLowerCase() !== '[x]') return
      for (let start = textFrom; start < node.to; start = state.doc.lineAt(start).to + 1) {
        const to = Math.min(state.doc.lineAt(start).to, node.to)
        const skipped = state.sliceDoc(start, to).search(start === textFrom ? /\S/ : /[^\s>]/)
        if (skipped >= 0) ranges.push({ from: start + skipped, to })
      }
    },
  })
  return ranges
}

function build(view: EditorView): DecorationSet {
  const marks: Range<Decoration>[] = view.visibleRanges.flatMap((visible) =>
    finishedTaskText(view.state, visible).map(({ from, to }) => finished.range(from, to)),
  )
  return Decoration.set(marks, true)
}

const plugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = build(view)
    }

    update(update: ViewUpdate) {
      const parsed = syntaxTree(update.startState) !== syntaxTree(update.state)
      if (update.docChanged || update.viewportChanged || parsed)
        this.decorations = build(update.view)
    }
  },
  { decorations: (value) => value.decorations },
)

export const finishedTasks: MarkdownExtension = {
  name: 'finished-tasks',
  version: '1.0.0',
  extensions: [plugin],
}
