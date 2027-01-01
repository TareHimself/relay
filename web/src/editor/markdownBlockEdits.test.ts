import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { markdownBlockCaret } from './markdownBlockCaret'
import { type MarkdownBlock, markdownBlocks, pageMarkdown } from './markdownBlockSyntax'
import { EDITS, command, reconfigured, run, selectedLines, stateOf } from './simulatedEdits'

const PAGES = [
  'Above\n\n```md\none\n\ntwo words\n```\n\nBelow',
  '```md\none\n```\nBelow',
  '- item\n\n  ```md\n  one\n\n  - two\n\n  three\n  ```\n\nBelow',
  '- item\n  ```md\n  one\n  ```\n\nBelow',
  '> quote\n>\n> ```md\n> one\n>\n>\n> two\n> ```\n\nBelow',
  '- ```md\n  one\n  > two\n  ```\n\nBelow',
  '1. item\n\n   ````md\n   # one\n   ```md\n   inner\n\n   last\n   ```\n   two\n   ````\n\nBelow',
  'Above\n```md\n```\nBelow',
  'Above\n\n- item\n\n  ```md\n\n  ```\n\nBelow',
  '1. item\n\n   ```md\n   one\n\n   1. two\n   ```\n\n2. next\n\nBelow',
]

const LESS_INDENTED = [
  'Above\n\n ```md\none\n\ntwo\nthree\n ```\n\nBelow',
  '> ```md\n>one\n>\n>two\n> ```\n\nBelow',
  '- item\n\n   ```md\n  one\n  two\n   ```\n\nBelow',
]

const isBlank = (state: EditorState, { opening, closing }: MarkdownBlock) =>
  /^[>\s]*$/.test(state.sliceDoc(opening.to, closing!.from))

function mayGo(state: EditorState, name: string, block: MarkdownBlock): boolean {
  const { from, to } = name.endsWith(' line') ? selectedLines(state) : state.selection.main
  return isBlank(state, block) || (from <= block.from && to >= block.to)
}

function random(seed: number) {
  let value = seed
  return (limit: number) => {
    value = (value * 1_103_515_245 + 12_345) % 2 ** 31
    return Math.floor((value / 2 ** 31) * limit)
  }
}

const KEEPS_LETTERS = new Set(['enter key', 'indent', 'dedent', 'move up', 'move down', 'drag'])

const lettersOf = (text: string) =>
  text
    .replaceAll(/[^a-zA-Z]/g, '')
    .split('')
    .sort()
    .join('')

function contentLines(state: EditorState) {
  return markdownBlocks(state).flatMap(({ content }) => {
    if (!content) return []
    const first = state.doc.lineAt(content.from).number
    const last = state.doc.lineAt(content.to).number
    return Array.from({ length: last - first + 1 }, (_, index) => state.doc.line(first + index))
  })
}

describe('an edit inside a Markdown block', () => {
  const eachLine = [...PAGES, ...LESS_INDENTED].flatMap((page) =>
    contentLines(stateOf(page, 0)).map((line) => ({ page, line })),
  )

  it('adds only the typed letters', () => {
    for (const { page, line } of eachLine) {
      if (line.text.includes('```')) continue
      const once = run(stateOf(page, line.to), command('type'))!.state
      const twice = run(reconfigured(once), command('type'))!.state
      const caret = once.selection.main.head
      const expected = `${once.sliceDoc(0, caret)}x${once.sliceDoc(caret)}`
      expect(twice.doc.toString()).toBe(expected)
      if (/[^>\s]/.test(line.text))
        expect(once.doc.toString()).toBe(`${page.slice(0, line.to)}x${page.slice(line.to)}`)
    }
  })

  it('moves a line past the next one', () => {
    for (const { page, line } of eachLine) {
      const state = stateOf(page, line.to)
      const isInside = (text: string) => !text.includes('```')
      const next = state.doc.line(line.number + 1)
      if (!isInside(line.text) || !isInside(next.text)) continue
      const swapped = `${page.slice(0, line.from)}${next.text}\n${line.text}${page.slice(next.to)}`
      expect(run(state, command('move down'))?.state.doc.toString()).toBe(swapped)
      const below = stateOf(page, next.to)
      expect(run(below, command('move up'))?.state.doc.toString()).toBe(swapped)
    }
  })

  it('ends a list with Enter on an empty item', () => {
    const block = (text: string) => `- a\n\n  \`\`\`md\n  - one\n${text}\n  \`\`\`\n\nBelow`
    const afterEnter = (text: string) => {
      const page = block(text)
      return run(stateOf(page, page.indexOf('\n  ```\n')), command('enter key'))!.newDoc
    }
    expect(afterEnter('\n  - ').toString()).toBe(block('\n  '))
    expect(
      afterEnter('  - ')
        .toString()
        .replace(/one\n +\n/, 'one\n\n'),
    ).toBe(block('\n  - '))
  })
})

function dropped(page: string, text: string, at: number, from?: number) {
  const state = stateOf(page, 0)
  const removed = from === undefined ? [] : [{ from, to: from + text.length }]
  const changes = [...removed, { from: at, insert: text }]
  const userEvent = from === undefined ? 'input.drop' : 'move.drop'
  return state.update({ changes, userEvent }).newDoc.toString()
}

describe('dragged text', () => {
  const page = '- a\n\n  ```md\n  one\n  two\n  three\n  ```\n\nBelow'

  it('lands in the block with its indent', () => {
    const block = page.indexOf('one')
    const lines = 'one\n  two\n'
    const after = stateOf(page, 0).update({
      changes: [
        { from: block, to: block + lines.length + 2 },
        { from: page.indexOf('three') + 5, insert: '\none\ntwo' },
      ],
      userEvent: 'move.drop',
    })
    expect(after.newDoc.toString()).toBe(
      page.replace('  one\n  two\n  three', '  three\n  one\n  two'),
    )
  })

  it('never lands on a fence', () => {
    const fences = [page.indexOf('```md'), page.indexOf('  ```\n'), page.indexOf('```\n') + 3]
    for (const at of fences) {
      const after = dropped(page, 'Below', at, page.indexOf('Below'))
      expect(after).toContain('  ```md\n')
      expect(after).toContain('\n  ```\n')
      expect(after.split('Below')).toHaveLength(2)
    }
  })

  it('keeps the frame around a dragged code block', () => {
    for (const fence of ['```', '~~~']) {
      const code = `${fence}js\ncode\n${fence}`
      const block = `${fence}md\none\n\ntwo\n${fence}`
      const doc = `${code}\n\n${block}\n\nBelow`
      const after = dropped(doc, `${code}\n`, doc.indexOf('\ntwo'), 0)
      const [only, ...others] = markdownBlocks(stateOf(after, 0))
      expect(others).toHaveLength(0)
      expect(after.slice(only!.from, only!.to)).toMatch(/one[^]*code[^]*two/)
      expect(after.slice(only!.to)).toBe('\n\nBelow')
    }
  })

  it('can be a whole code or Markdown block, on any line of any block', () => {
    for (const language of ['js', 'md'])
      for (const text of PAGES) {
        const moved = `\`\`\`${language}\ncode\n\`\`\`\n`
        const doc = `${moved}\n${text}`
        const shift = moved.length + 1
        for (const line of contentLines(stateOf(text, 0))) {
          const after = dropped(doc, moved, shift + line.from, 0)
          const blocks = markdownBlocks(stateOf(after, 0))
          const outside = (source: string) => source.slice(source.lastIndexOf('```') + 3)
          expect(blocks.every(({ closing }) => closing)).toBe(true)
          expect(outside(after), after).toBe(outside(text))
          expect(blocks.some(({ from, to }) => /\bcode\b/.test(after.slice(from, to)))).toBe(true)
          expect(Math.max(...blocks.map(({ to }) => to)), after).toBe(after.lastIndexOf('```') + 3)
        }
      }
  })

  it('goes into and out of a block', () => {
    const into = dropped(page, 'Below', page.indexOf('two'), page.indexOf('Below'))
    expect(into).toBe(page.replace('two', 'Belowtwo').slice(0, -5))
    const out = dropped(page, 'two', page.length, page.indexOf('two'))
    expect(out).toBe(`${page.replace('two', '')}two`)
  })
})

describe('an edit at the end of a long page', () => {
  it('still keeps the block whole', () => {
    const text = 'Some *text* with `code` and [links](https://example.com).\n\n'.repeat(4000)
    const doc = `${text}\`\`\`md\none\n\`\`\``
    const state = EditorState.create({
      doc,
      selection: { anchor: doc.indexOf('one') },
      extensions: [pageMarkdown, markdownBlockCaret.extensions ?? []],
    })
    expect(syntaxTree(state).length).toBeLessThan(doc.length)
    while (!ensureSyntaxTree(state, doc.length, 1000));
    expect(run(state, command('backspace'))!.newDoc.toString()).toBe(doc)
  })
})

describe('Enter in a Markdown block', () => {
  it('leaves the numbers of the list around it alone', () => {
    const page = '1. item\n\n   ```md\n   one\n   ```\n\n2. next'
    const state = stateOf(page, page.indexOf('one') + 3)
    const after = run(state, command('enter key'))
    expect(after!.newDoc.toString()).toBe(page.replace('one', 'one\n   '))
    expect(run(state, command('markup enter'))!.newDoc.toString()).toContain('\n2. next')
  })

  it('adds no quote marks to an empty quoted line', () => {
    const page = '> ```md\n> - one\n>\n> - \n> ```\n\nBelow'
    let state = stateOf(page, page.indexOf('- \n') + 2)
    for (let presses = 0; presses < 3; presses += 1)
      state = reconfigured(run(state, command('markup enter'))!.state)
    expect(state.doc.toString()).not.toMatch(/> ?>/)
    expect(markdownBlocks(state)).toHaveLength(1)
    const pasted = stateOf(page, page.indexOf('one') + 3).update(
      stateOf(page, page.indexOf('one') + 3).replaceSelection('\n>\n> two'),
      { userEvent: 'input.copyline' },
    )
    expect(pasted.newDoc.toString()).toBe(page.replace('one', 'one\n>\n> two'))
  })
})

describe('an edit elsewhere on the page', () => {
  it('scrolls only if it did before', () => {
    const state = stateOf('```md\ntop\n```\n\n- a\n\n  ```md\n  one\n  ```', 0)
    const at = state.doc.toString().indexOf('one') + 3
    const added = state.update({ changes: { from: at, insert: '\ntwo' }, userEvent: 'input' })
    expect(added.newDoc.toString()).toContain('\n  one\n  two\n')
    expect(added.scrollIntoView).toBe(false)
    expect(added.newSelection.main.head).toBe(0)
  })

  it('leaves the caret where it is', () => {
    const state = stateOf('```md\none\n```\n\n- [ ] task', 0)
    const box = state.doc.toString().indexOf('[ ]') + 1
    const change = { from: box, to: box + 1, insert: 'x' }
    const ticked = state.update({ changes: change, userEvent: 'input' })
    expect(ticked.scrollIntoView).toBe(false)
    expect(ticked.newSelection.main.head).toBe(0)
  })
})

describe('any edit near a Markdown block', () => {
  it('keeps the block whole and the text after it outside', () => {
    const next = random(7)
    for (let round = 0; round < 4000; round += 1) {
      let state = stateOf(PAGES[next(PAGES.length)]!, 0)
      for (let step = 0; step < 4; step += 1) {
        const head = next(state.doc.length + 1)
        const anchor = next(3) === 0 ? next(state.doc.length + 1) : head
        state = stateOf(state.doc.toString(), 0).update({
          selection: EditorSelection.single(anchor, head),
          userEvent: 'select.pointer',
        }).state
        const [name, edit] = EDITS[next(EDITS.length)]!
        const before = markdownBlocks(state)
        const after = run(state, edit)?.state
        if (!after) continue
        const fresh = reconfigured(after)
        const blocks = markdownBlocks(fresh)
        const story = JSON.stringify({
          name,
          selection: [anchor, head],
          before: state.doc.toString(),
          after: after.doc.toString(),
        })
        const typed = name === 'type' ? 'x' : ''
        const keepsLetters = KEEPS_LETTERS.has(name) || name === 'type'
        if (keepsLetters && (state.selection.main.empty || name === 'drag'))
          expect(lettersOf(after.doc.toString()), story).toBe(
            lettersOf(state.doc.toString() + typed),
          )
        const staying = before.filter((block) => !mayGo(state, name, block))
        expect(blocks.length, story).toBeGreaterThanOrEqual(staying.length)
        expect(
          blocks.every(({ closing }) => closing),
          story,
        ).toBe(true)
        const below = after.doc.toString().indexOf('Below')
        if (below >= 0)
          expect(
            blocks.some(({ from, to }) => from <= below && below < to),
            story,
          ).toBe(false)
        const { head: caret } = after.selection.main
        if (name === 'type') expect(after.sliceDoc(caret - 1, caret), story).toBe('x')
        const hides = ({ opening, closing }: MarkdownBlock) =>
          caret <= opening.to && caret >= opening.from && opening.to + 1 < closing!.from
        if (after.selection.main.empty && !blocks.some((block) => isBlank(fresh, block)))
          expect(blocks.some(hides), `caret ${caret} ${story}`).toBe(false)
        state = fresh
      }
    }
  })
})
