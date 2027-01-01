import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import type { EditorState, Line } from '@codemirror/state'
import { NodeProp } from '@lezer/common'
import type { MarkdownConfig } from '@lezer/markdown'
import type { TextRange } from '@shared/anchors'
import { indentsBelow, parsedTree } from './fences'

const NAME = 'MarkdownBlock'
const OPENING = /^(`{3,}|~{3,})[ \t]*(md|markdown)[ \t]*$/i
const CLOSING = /^(`{3,}|~{3,})[ \t]*$/
const CODE_INDENT = 4
const TILDE = 1 << 16

const fenceValue = (marker: string) => marker.length | (marker[0] === '~' ? TILDE : 0)

function closes(value: number, marker: string): boolean {
  const found = fenceValue(marker)
  return (found & TILDE) === (value & TILDE) && found >= value
}

const neverReuseHalfABlock = NodeProp.group.add((type) =>
  type.name === NAME ? ['BlockContext'] : undefined,
)

const markdownBlockSyntax: MarkdownConfig = {
  props: [neverReuseHalfABlock],
  defineNodes: [
    {
      name: NAME,
      block: true,
      composite(context, line, value) {
        const marker = CLOSING.exec(line.text.slice(line.pos))?.[1]
        const isCode = line.indent >= line.baseIndent + CODE_INDENT
        if (isCode || !marker || !closes(value, marker)) return true
        const from = context.lineStart + line.pos
        line.addMarker(context.elt('CodeMark', from, from + marker.length))
        line.moveBase(line.text.length)
        return false
      },
    },
  ],
  parseBlock: [
    {
      name: NAME,
      before: 'FencedCode',
      parse(context, line) {
        const [text, marker, language] = OPENING.exec(line.text.slice(line.pos)) ?? []
        const isCode = line.indent >= line.baseIndent + CODE_INDENT
        if (isCode || !text || !marker || !language) return false
        const from = context.lineStart + line.pos
        const info = from + text.trimEnd().length - language.length
        context.startComposite(NAME, line.pos, fenceValue(marker))
        context.addElement(context.elt('CodeMark', from, from + marker.length))
        context.addElement(context.elt('CodeInfo', info, info + language.length))
        line.moveBase(line.text.length)
        return null
      },
    },
  ],
}

export const pageMarkdown = markdown({
  base: markdownLanguage,
  codeLanguages: languages,
  extensions: [{ remove: ['SetextHeading'] }, markdownBlockSyntax],
  addKeymap: false,
  completeHTMLTags: false,
})

export interface MarkdownBlock extends TextRange {
  opening: Line
  closing: Line | null
  fences: TextRange[]
  language: TextRange
  content: TextRange | null
  indents: TextRange[]
}

export function markdownBlocks(state: EditorState): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = []
  parsedTree(state).iterate({
    enter({ name, node }) {
      if (name !== NAME) return
      const fences = node.getChildren('CodeMark').map(({ from, to }) => ({ from, to }))
      const { from, to } = node.getChild('CodeInfo')!
      const opening = state.doc.lineAt(node.from)
      const closing = fences[1] ? state.doc.lineAt(fences[1].from) : null
      const contentTo = closing ? closing.from - 1 : node.to
      blocks.push({
        from: node.from,
        to: node.to,
        opening,
        closing,
        fences,
        language: { from, to },
        indents: indentsBelow(state, node.from, node.to),
        content: contentTo > opening.to ? { from: opening.to + 1, to: contentTo } : null,
      })
    },
  })
  return blocks
}
