import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { markdownBlockCaret } from './markdownBlockCaret'
import { pageMarkdown } from './markdownBlockSyntax'

function stateOf(text: string) {
  const anchor = text.indexOf('|')
  const doc = text.replace('|', '')
  const state = EditorState.create({
    doc,
    selection: { anchor },
    extensions: [pageMarkdown, markdownBlockCaret.extensions ?? []],
  })
  ensureSyntaxTree(state, doc.length, 1000)
  return state
}

function withCaret(state: EditorState): string {
  const { head } = state.selection.main
  return `${state.sliceDoc(0, head)}|${state.sliceDoc(head)}`
}

function moved(text: string, to: number, userEvent = 'select') {
  return withCaret(stateOf(text).update({ selection: { anchor: to }, userEvent }).state)
}

function deleted(text: string, direction: 'backward' | 'forward') {
  const state = stateOf(text)
  const { head } = state.selection.main
  const changes =
    direction === 'backward' ? { from: head - 1, to: head } : { from: head, to: head + 1 }
  const userEvent = `delete.${direction}`
  return withCaret(state.update({ changes, userEvent }).state)
}

function inserted(text: string, insert: string, userEvent = 'input.type') {
  const state = stateOf(text)
  return withCaret(state.update(state.replaceSelection(insert), { userEvent }).state)
}

describe('the caret', () => {
  it('goes past the first and last line of a block', () => {
    expect(moved('|a\n```md\nb\n```\nc', 4)).toBe('a\n```md\n|b\n```\nc')
    expect(moved('a\n```md\n|b\n```\nc', 4)).toBe('a|\n```md\nb\n```\nc')
    expect(moved('a\n```md\n|b\n```\nc', 11)).toBe('a\n```md\nb\n```\n|c')
    expect(moved('a\n```md\nb\n```\n|c', 11)).toBe('a\n```md\nb|\n```\nc')
  })

  it('goes into the block after a click on its edges', () => {
    expect(moved('a\n```md\nb\n```\n|c', 4, 'select.pointer')).toBe('a\n```md\n|b\n```\nc')
    expect(moved('|a\n```md\nb\n```\nc', 11, 'select.pointer')).toBe('a\n```md\nb|\n```\nc')
  })

  it('stays in a block at the start or end of the page', () => {
    expect(moved('```md\n|b\n```', 2)).toBe('```md\n|b\n```')
    expect(moved('```md\n|b\n```', 9)).toBe('```md\nb|\n```')
  })
})

describe('Backspace and Delete', () => {
  it('keep the fences of a block', () => {
    expect(deleted('```md\n|b\n```\nc', 'backward')).toBe('```md\n|b\n```\nc')
    expect(deleted('```md\n\n|b\n```\nc', 'backward')).toBe('```md\n|b\n```\nc')
    expect(deleted('```md\nb|\n```\nc', 'forward')).toBe('```md\nb|\n```\nc')
    expect(deleted('```md\nb\n```\n|c', 'backward')).toBe('```md\nb|\n```\nc')
    expect(deleted('a|\n```md\nb\n```', 'forward')).toBe('a\n```md\n|b\n```')
  })

  it('delete an empty block', () => {
    expect(deleted('a\n```md\n|\n```\nc', 'backward')).toBe('a\n|\nc')
    expect(deleted('a\n```md\n\n```\n|c', 'backward')).toBe('a\n|\nc')
  })

  it('keep the hidden indent of a block in a list or quote', () => {
    const list = (text: string) => `- a\n\n  \`\`\`md\n${text}\n  \`\`\`\n\nc`
    expect(deleted(list('  |one'), 'backward')).toBe(list('  |one'))
    expect(deleted(list('  one\n  |two'), 'backward')).toBe(list('  one|two'))
    expect(deleted(list('  one|\n  two'), 'forward')).toBe(list('  one|two'))
    expect(deleted('> ```md\n> one\n> |two\n> ```', 'backward')).toBe('> ```md\n> one|two\n> ```')
  })

  it('take a whole line next to a block', () => {
    const cut = (text: string, from: number, to: number) =>
      withCaret(stateOf(text).update({ changes: { from, to }, userEvent: 'delete.cut' }).state)
    expect(cut('|a\n```md\nb\n```\nc', 0, 2)).toBe('```md\n|b\n```\nc')
    expect(cut('|a\n```md\n\n```\nc', 0, 2)).toBe('|```md\n\n```\nc')
    expect(cut('a\n```md\nb\n```\n|c\nd', 14, 16)).toBe('a\n```md\nb\n```\n|d')
    expect(cut('```md\na\n|b\n```', 8, 10)).toBe('```md\na\n|\n```')
  })

  it('work as usual everywhere else', () => {
    expect(deleted('```md\nab|\n```', 'backward')).toBe('```md\na|\n```')
    expect(deleted('```md\na\n|b\n```', 'backward')).toBe('```md\na|b\n```')
    const state = stateOf('|a\n```md\nb\n```\nc')
    const all = { changes: { from: 0, to: state.doc.length }, userEvent: 'delete.backward' }
    expect(state.update(all).state.doc.toString()).toBe('')
  })

  it('remove a quote mark on the first line', () => {
    const state = stateOf('```md\n> |b\n```')
    const joined = { changes: { from: 5, to: 8 }, userEvent: 'delete.backward' }
    expect(withCaret(state.update(joined).state)).toBe('```md\n|b\n```')
  })
})

describe('text typed or pasted', () => {
  it('goes into the block, not onto its hidden lines', () => {
    expect(inserted('|```md\none\n```', 'x')).toBe('```md\nx|one\n```')
    expect(inserted('```md\n|```\nc', 'x')).toBe('```md\nx|\n```\nc')
    expect(inserted('```md|\n\n```', 'x')).toBe('```mdx|\n\n```')
  })

  it('gets the indent of a block in a list', () => {
    const list = (text: string) => `- a\n\n  \`\`\`md\n${text}\n  \`\`\``
    expect(inserted(list('  one\n|\n  two'), 'x')).toBe(list('  one\n  x|\n  two'))
    expect(inserted(list('  |'), 'a\n  b\n\nc', 'input.paste')).toBe(list('  a\n    b\n  \n  c|'))
  })
})

describe('a code block typed or pasted into a block', () => {
  it('makes the outer fences longer', () => {
    expect(inserted('```md\n``|\n```', '`')).toBe('````md\n```|\n````')
    expect(inserted('```md\n|\n```', '```js\nx\n```', 'input.paste')).toBe(
      '````md\n```js\nx\n```|\n````',
    )
    expect(inserted('````md\n```md\n``|\n```\n````', '`')).toBe(
      '`````md\n````md\n```|\n````\n`````',
    )
  })

  it('leaves them alone when they are long enough', () => {
    expect(inserted('````md\n``|\n````', '`')).toBe('````md\n```|\n````')
    expect(inserted('```md\n~~|\n```', '~')).toBe('```md\n~~~|\n```')
    expect(inserted('```md\ntext\n``|', '`')).toBe('```md\ntext\n```|')
  })
})
