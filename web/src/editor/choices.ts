import { syntaxTree } from '@codemirror/language'
import type { EditorState, Line, TransactionSpec } from '@codemirror/state'
import type { TextRange } from '@shared/anchors'
import { indentsBelow, type SyntaxNode } from './fences'

const MARK = /^\(([ xX])\)[ \t]/
const MARK_LENGTH = '(x) '.length
const RECOMMENDED = /[ \t]\[recommended\][ \t]*$/i

export interface Option {
  title: Line
  lastLine: Line
  mark: TextRange
  picked: boolean
  recommended: TextRange | null
  bulletIndent: TextRange
  indents: TextRange[]
}

function optionOf(state: EditorState, item: SyntaxNode): Option | null {
  const firstBlock = item.getChild('ListMark')?.nextSibling
  if (firstBlock?.name !== 'Paragraph') return null
  const start = firstBlock.from
  const mark = { from: start, to: start + MARK_LENGTH }
  const letter = MARK.exec(state.sliceDoc(mark.from, mark.to))?.[1]
  if (!letter) return null
  const title = state.doc.lineAt(start)
  const lastLine = state.doc.lineAt(item.to)
  const label = RECOMMENDED.exec(title.text)
  return {
    title,
    lastLine,
    mark,
    picked: letter !== ' ',
    recommended: label && { from: title.from + label.index, to: title.to },
    bulletIndent: { from: title.from, to: title.from + /^[ \t]*/.exec(title.text)![0].length },
    indents: indentsBelow(state, start, item.to),
  }
}

export function questions(state: EditorState): Option[][] {
  const found: Option[][] = []
  syntaxTree(state).iterate({
    enter({ name, node }) {
      if (name !== 'BulletList') return
      const options = node
        .getChildren('ListItem')
        .map((item) => optionOf(state, item))
        .filter((option) => option !== null)
      if (options.length > 0) found.push(options)
    },
  })
  return found
}

export function pick(question: readonly Option[], option: Option): TransactionSpec {
  const pickedAlone = option.picked && question.filter(({ picked }) => picked).length === 1
  const changes = question
    .map((each) => ({ each, picks: each === option && !pickedAlone }))
    .filter(({ each, picks }) => each.picked !== picks)
    .map(({ each, picks }) => ({
      from: each.mark.from + 1,
      to: each.mark.from + 2,
      insert: picks ? 'x' : ' ',
    }))
  return { changes, userEvent: 'input.pick' }
}
