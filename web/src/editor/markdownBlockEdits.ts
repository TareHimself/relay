import type { Line, Text } from '@codemirror/state'
import type { TextRange } from '@shared/anchors'
import type { MarkdownBlock } from './markdownBlockSyntax'

export interface Edit extends TextRange {
  insert: string
  caretInInsert: number | null
}

export interface Page {
  doc: Text
  blocks: readonly MarkdownBlock[]
}

export function isBlank(doc: Text, { opening, closing, to }: MarkdownBlock): boolean {
  return /^[>\s]*$/.test(doc.sliceString(opening.to, closing?.from ?? to))
}

export const takesLanguage = (doc: Text, block: MarkdownBlock) =>
  !block.closing || isBlank(doc, block)

export const containerPrefix = ({ opening, from }: MarkdownBlock) =>
  opening.text.slice(0, from - opening.from).replaceAll(/[^>\t]/g, ' ')

/** An empty quoted line is often only ">", without the space after it. */
export function withoutIndent(line: string, indent: string): string | null {
  if (line.startsWith(indent)) return line.slice(indent.length)
  return indent.trim() !== '' && line === indent.trimEnd() ? '' : null
}

export const innermost = (
  blocks: readonly MarkdownBlock[],
  matches: (block: MarkdownBlock) => boolean,
) => blocks.filter(matches).at(-1)

const blockWithLine = ({ blocks }: Page, line: Line) =>
  innermost(blocks, ({ opening, to }) => line.from > opening.from && line.from <= to)

export function textStart(page: Page, pos: number): number {
  const line = page.doc.lineAt(pos)
  const indents = blockWithLine(page, line)?.indents ?? []
  return indents.find(({ from }) => from >= line.from && from <= line.to)?.to ?? line.from
}

function missingPrefix(page: Page, pos: number): string {
  const line = page.doc.lineAt(pos)
  const block = blockWithLine(page, line)
  const isEmptyLine = /^[>\s]*$/.test(line.text)
  const expected = block && isEmptyLine ? containerPrefix(block) : ''
  const existing = page.doc.sliceString(line.from, textStart(page, pos))
  return expected.startsWith(existing) ? expected.slice(existing.length) : ''
}

function hiddenParts(page: Page, block: MarkdownBlock, edit: Edit): TextRange[] {
  const { opening, closing, fences } = block
  const removesLineAbove = edit.insert === '' && edit.from <= textStart(page, edit.from)
  const from = removesLineAbove ? opening.from : opening.from - 1
  const languageStart = takesLanguage(page.doc, block) ? fences[0]!.to : opening.to
  const parts = [
    { from, to: languageStart },
    { from: opening.to, to: opening.to + 1 },
  ]
  return closing ? [...parts, { from: closing.from - 1, to: closing.to + 1 }] : parts
}

function without(ranges: TextRange[], hidden: TextRange): TextRange[] {
  return ranges
    .flatMap(({ from, to }) => [
      { from, to: Math.min(to, hidden.from) },
      { from: Math.max(from, hidden.to), to },
    ])
    .filter(({ from, to }) => from < to)
}

function visibleDeletions(page: Page, edit: Edit): TextRange[] {
  if (edit.from === edit.to) return []
  return page.blocks
    .filter((block) => edit.from > block.from || edit.to < block.to)
    .flatMap((block) => hiddenParts(page, block, edit))
    .reduce(without, [{ from: edit.from, to: edit.to }])
    .map(({ from, to }) => ({
      from: Math.max(from, textStart(page, from)),
      to: Math.max(to, textStart(page, to)),
    }))
    .filter(({ from, to }) => from < to)
}

function afterIndent(page: Page, edit: Edit): Edit {
  const block = blockWithLine(page, page.doc.lineAt(edit.from))
  const from = textStart(page, edit.from)
  const indent = block ? containerPrefix(block) : ''
  const [firstLine = ''] = edit.insert.split('\n', 1)
  const text = edit.from < from ? withoutIndent(firstLine, indent) : null
  const skipped = text === null ? 0 : firstLine.length - text.length
  return {
    from: Math.max(edit.from, from),
    to: Math.max(edit.from, from),
    insert: edit.insert.slice(skipped),
    caretInInsert: edit.caretInInsert === null ? null : Math.max(0, edit.caretInInsert - skipped),
  }
}

function visibleInsertion(page: Page, edit: Edit): Edit {
  const unmoved = afterIndent(page, edit)
  const { from: at, insert, caretInInsert } = unmoved
  const line = page.doc.lineAt(at)
  const block = innermost(
    page.blocks,

    ({ opening, closing }) => line.from === opening.from || line.from === closing?.from,
  )
  if (!block) return unmoved
  const { opening, closing, content, fences } = block
  const addsLineBelow = at === closing?.to && insert.startsWith('\n')
  const isOpening = line.from === opening.from
  const isBeforeOpening = isOpening && at === textStart(page, line.from)
  const addsLineAbove = isBeforeOpening && insert.endsWith('\n')
  const typesLanguage = isOpening && at >= fences[0]!.to && takesLanguage(page.doc, block)
  if (addsLineAbove || addsLineBelow || typesLanguage) return unmoved
  if (!content)
    return {
      from: opening.to,
      to: opening.to,
      insert: `\n${insert}`,
      caretInInsert: caretInInsert === null ? null : caretInInsert + 1,
    }
  const visible = isOpening ? textStart(page, content.from) : content.to
  const moved = { from: visible, to: visible, insert, caretInInsert }
  return visible === at ? moved : visibleInsertion(page, moved)
}

function prefixOfNewLines({ doc, blocks }: Page, pos: number): string {
  const line = doc.lineAt(pos)
  const inside = innermost(
    blocks,

    ({ opening, closing, to }) =>
      line.from >= opening.from && pos >= opening.to && pos <= (closing ? closing.from - 1 : to),
  )
  return inside ? containerPrefix(inside) : ''
}

function withPrefixes(page: Page, edit: Edit, isPasted: boolean): Edit {
  const prefix = prefixOfNewLines(page, edit.from)
  const missing =
    edit.to > page.doc.lineAt(edit.from).to || /\S/.test(edit.insert)
      ? missingPrefix(page, edit.from)
      : ''
  let insert = missing
  let caretInInsert = edit.caretInInsert === null ? null : edit.caretInInsert + missing.length
  for (const [index, line] of edit.insert.split('\n').entries()) {
    const needsPrefix = index > 0 && (isPasted || withoutIndent(line, prefix) === null)
    const added = needsPrefix ? prefix : ''
    insert += index > 0 ? `\n${added}` : ''
    if (caretInInsert !== null && insert.length - added.length <= caretInInsert)
      caretInInsert += added.length
    insert += line
  }
  return { ...edit, insert, caretInInsert }
}

/** Trims an edit so that the hidden fences and indents of Markdown blocks stay whole. */
export function visibleEdits(page: Page, edit: Edit, isPasted: boolean): Edit[] {
  const deletions = visibleDeletions(page, edit).map((range) => ({
    ...range,
    insert: '',
    caretInInsert: null,
  }))
  const { insert, caretInInsert } = edit
  const [first, ...others] = deletions
  const inserting = first
    ? { ...first, insert, caretInInsert }
    : visibleInsertion(page, { ...edit, to: edit.from })
  const edits = insert === '' ? deletions : [inserting, ...others]
  return edits.map((each) => withPrefixes(page, each, isPasted))
}
