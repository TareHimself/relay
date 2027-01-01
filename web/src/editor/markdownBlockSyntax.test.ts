import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { TreeFragment } from '@lezer/common'
import { describe, expect, it } from 'vitest'
import { markdownBlocks, pageMarkdown } from './markdownBlockSyntax'

const { parser } = pageMarkdown.language

function contentIn(doc: string): (string | null)[] {
  const state = EditorState.create({ doc, extensions: [pageMarkdown] })
  ensureSyntaxTree(state, doc.length, 1000)
  return markdownBlocks(state).map(
    ({ content }) => content && state.sliceDoc(content.from, content.to),
  )
}

const PIECES = [
  ...['````markdown', '```markdown', '````', '```', '~~~md', '~~~', '```js', '  ```md', '  ```'],
  ...['> ```md', '> ```', '# head', 'text', '', '- item', '  more', '> quote', '    indented'],
  ...['| a | b |', '|---|---|', '| 1 | 2 |', '- ( ) option'],
]

function randomNumbers(seed: number) {
  let last = seed
  return (below: number) => {
    last = (last * 1_103_515_245 + 12_345) % 2_147_483_648
    return Math.floor((last / 2_147_483_648) * below)
  }
}

describe('markdownBlocks', () => {
  it('finds blocks marked markdown or md', () => {
    expect(contentIn('```markdown\n# A\n```\n\n~~~ MD\ntext\n~~~')).toEqual(['# A', 'text'])
    expect(contentIn('```text\n# A\n```\n\n```mdx\n# A\n```\n\n    ```md\n')).toEqual([])
  })

  it('ends at a fence that is long enough', () => {
    expect(contentIn('````md\n```js\nx\n```\n````\nafter')).toEqual(['```js\nx\n```'])
    expect(contentIn('```md\n~~~\n``\n`````\nafter')).toEqual(['~~~\n``'])
  })

  it('finds empty, unfinished and nested blocks', () => {
    expect(contentIn('```md\n```')).toEqual([null])
    expect(contentIn('```md\ntext')).toEqual(['text'])
    expect(contentIn('- item\n\n  ```md\n  text\n  ```\n\nafter')).toEqual(['  text'])
    expect(contentIn('> ```md\n> text\n> ```')).toEqual(['> text'])
    expect(contentIn('````md\n```md\nin\n```\n````')).toEqual(['```md\nin\n```', 'in'])
  })

  it('gives the same result after edits as from scratch', () => {
    const random = randomNumbers(7)
    const piece = () => PIECES[random(PIECES.length)]!
    for (let round = 0; round < 800; round += 1) {
      let doc = Array.from({ length: 4 + random(30) }, piece).join('\n')
      let fragments = TreeFragment.addTree(parser.parse(doc))
      for (let edit = 0; edit < 4; edit += 1) {
        const from = random(doc.length + 1)
        const to = Math.min(doc.length, from + random(8))
        const insert = random(2) ? `\n${piece()}\n` : ['x', '`', '\n', ''][random(4)]!
        doc = doc.slice(0, from) + insert + doc.slice(to)
        const change = { fromA: from, toA: to, fromB: from, toB: from + insert.length }
        fragments = TreeFragment.applyChanges(fragments, [change], 2)
        const tree = parser.parse(doc, fragments)
        expect(tree.toString(), JSON.stringify(doc)).toBe(parser.parse(doc).toString())
        fragments = TreeFragment.addTree(tree, fragments)
      }
    }
  })
})
