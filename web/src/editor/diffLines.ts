import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { Decoration, type DecorationSet, type EditorView, ViewPlugin } from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'
import { type CodeBlock, codeBlocks } from './fences'

export type DiffLineKind = 'added' | 'removed' | 'hunk' | 'header' | 'context'

const DIFF_LANGUAGES = new Set(['diff', 'patch'])
const GIT_HEADER =
  /^(diff --(git|cc|combined) |index [\da-f,]+\.\.|GIT binary patch$|(new|deleted) file mode |(old|new) mode |(dis)?similarity index |(rename|copy) (from|to) |Binary files )/

export function diffLineKinds(lines: readonly string[]): DiffLineKind[] {
  const startsFileNames = (index: number) =>
    !!lines[index]?.startsWith('--- ') && !!lines[index + 1]?.startsWith('+++ ')
  return lines.map((line, index) => {
    if (startsFileNames(index) || startsFileNames(index - 1) || GIT_HEADER.test(line))
      return 'header'
    if (line.startsWith('@@')) return 'hunk'
    if (line.startsWith('+')) return 'added'
    if (line.startsWith('-')) return 'removed'
    return 'context'
  })
}

function diffLinesIn({ lines }: CodeBlock) {
  const kinds = diffLineKinds(lines.map(({ text }) => text))
  return lines.map(({ number }, index) => ({ number, kind: kinds[index] ?? 'context' }))
}

function diffDecorations(state: EditorState): DecorationSet {
  const changed = codeBlocks(state)
    .filter(({ language }) => DIFF_LANGUAGES.has(language))
    .flatMap(diffLinesIn)
    .filter(({ kind }) => kind !== 'context')
  return Decoration.set(
    changed.map(({ kind, number }) =>
      Decoration.line({ class: `relay-diff-${kind}` }).range(state.doc.line(number).from),
    ),
  )
}

export const diffLines: MarkdownExtension = {
  name: 'relay-diff-lines',
  version: '1.0.0',
  extensions: [
    ViewPlugin.define(
      (view: EditorView) => ({
        decorations: diffDecorations(view.state),
        update({ docChanged, startState, state }) {
          if (docChanged || syntaxTree(startState) !== syntaxTree(state))
            this.decorations = diffDecorations(state)
        },
      }),
      { decorations: (plugin) => plugin.decorations },
    ),
  ],
}
