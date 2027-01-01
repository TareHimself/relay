import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { TextRange } from '@shared/anchors'
import { countColumn, type EditorState, type Line } from '@codemirror/state'

export type SyntaxNode = ReturnType<typeof syntaxTree>['topNode']

const CODE = 'FencedCode'
const MARKDOWN = 'MarkdownBlock'
const MARKDOWN_TAB = 4
const FENCE_LINE = /^(\s*)(`{3,}|~{3,})/

export interface FenceInfo {
  opening: Line
  closing: Line | null
  marker: string
  to: number
}

interface CodeLine {
  number: number
  text: string
}

export interface CodeBlock {
  language: string
  lines: CodeLine[]
}

export function parsedTree(state: EditorState) {
  return ensureSyntaxTree(state, state.doc.length, 50) ?? syntaxTree(state)
}

function fenceInfo(state: EditorState, node: { from: number; to: number }): FenceInfo | null {
  const doc = state.doc
  const opening = doc.lineAt(node.from)
  const marker = FENCE_LINE.exec(opening.text)?.[2]
  if (!marker) return null
  const last = doc.lineAt(node.to)
  const closesWith = new RegExp(String.raw`^\s*${marker[0]}{${marker.length},}\s*$`)
  const closing = last.number > opening.number && closesWith.test(last.text) ? last : null
  return { opening, closing, marker, to: node.to }
}

export function fencedCodeAt(state: EditorState, pos: number): FenceInfo | null {
  const innerToOuter: FenceInfo[] = []
  for (let node = parsedTree(state).resolveInner(pos, -1); node.parent; node = node.parent) {
    const info = node.name === CODE || node.name === MARKDOWN ? fenceInfo(state, node) : null
    if (info) innerToOuter.push(info)
  }
  return innerToOuter.find(({ closing }) => closing) ?? innerToOuter[0] ?? null
}

export function fencedBlocks(state: EditorState): FenceInfo[] {
  const blocks: FenceInfo[] = []
  parsedTree(state).iterate({
    enter(node) {
      if (node.name !== CODE && node.name !== MARKDOWN) return
      const info = fenceInfo(state, node)
      if (info) blocks.push(info)
      return node.name === MARKDOWN
    },
  })
  return blocks
}

function languageOf(state: EditorState, block: SyntaxNode): string {
  const info = block.getChild('CodeInfo')
  return info ? state.sliceDoc(info.from, info.to).split(/\s/, 1).join('').toLowerCase() : ''
}

function columnOf({ text, from }: Line, pos: number): number {
  return countColumn(text, MARKDOWN_TAB, pos - from)
}

function withoutIndent(line: Line, from: number, to: number, column: number): string {
  let start = from
  while (
    start < to &&
    /[ \t]/.test(line.text[start - line.from]!) &&
    columnOf(line, start) < column
  )
    start += 1
  return line.text.slice(start - line.from, to - line.from)
}

function linesOf(state: EditorState, block: SyntaxNode): CodeLine[] {
  const fenceColumn = columnOf(state.doc.lineAt(block.from), block.from)
  const textByLine = new Map<number, string>()
  for (const { from, to } of block.getChildren('CodeText')) {
    for (let start = from; start <= to; start = state.doc.lineAt(start).to + 1) {
      const line = state.doc.lineAt(start)
      textByLine.set(line.number, withoutIndent(line, start, Math.min(to, line.to), fenceColumn))
    }
  }
  return [...textByLine].map(([number, text]) => ({ number, text }))
}

export function codeBlocks(state: EditorState): CodeBlock[] {
  const blocks: CodeBlock[] = []
  parsedTree(state).iterate({
    enter({ name, node }) {
      if (name !== CODE) return
      blocks.push({ language: languageOf(state, node), lines: linesOf(state, node) })
      return false
    },
  })
  return blocks
}

export function codeOf(state: EditorState, fence: FenceInfo): string {
  const start = fence.opening.to + 1
  const end = fence.closing ? fence.closing.from - 1 : fence.to
  return start >= end ? '' : state.sliceDoc(start, end)
}

function quotePrefix(text: string, depth: number): string {
  return new RegExp(String.raw`^(?:[ \t]*>[ \t]?){0,${depth}}`).exec(text)![0]
}

function indentOf(line: Line, quoteDepth: number, column: number): TextRange {
  const from = line.from + quotePrefix(line.text, quoteDepth).length
  let to = from
  while (/[ \t]/.test(line.text[to - line.from] ?? '') && columnOf(line, to) < column) to += 1
  return { from, to }
}

export function indentsBelow({ doc }: EditorState, start: number, end: number): TextRange[] {
  const title = doc.lineAt(start)
  const lastLine = doc.lineAt(end)
  const quoteDepth = title.text.slice(0, start - title.from).split('>').length - 1
  const column = columnOf(title, start)
  const indents: TextRange[] = []
  for (let number = title.number + 1; number <= lastLine.number; number += 1)
    indents.push(indentOf(doc.line(number), quoteDepth, column))
  return indents
}
