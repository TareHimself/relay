import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { codeBlocks, codeOf, fencedBlocks } from './fences'

function codes(doc: string): string[] {
  const state = EditorState.create({ doc, extensions: [markdown()] })
  return fencedBlocks(state).map((fence) => codeOf(state, fence))
}

describe('fencedBlocks', () => {
  it('extracts the code of each fenced block without the fences', () => {
    expect(codes('intro\n\n```js\nlet a\nlet b\n```\n\ntext\n\n```\nsecond\n```\n')).toEqual([
      'let a\nlet b',
      'second',
    ])
  })

  it('handles tilde fences, unclosed fences and empty blocks', () => {
    expect(codes('~~~\ntilde\n~~~')).toEqual(['tilde'])
    expect(codes('```\nopen ended')).toEqual(['open ended'])
    expect(codes('```\n```')).toEqual([''])
  })

  it('keeps blank lines inside code and recognises an indented closing fence', () => {
    expect(codes('```\na\n\nb\n  ```\n')).toEqual(['a\n\nb'])
  })

  it('ignores documents without fences', () => {
    expect(codes('just text')).toEqual([])
  })
})

describe('codeBlocks', () => {
  const read = (doc: string) =>
    codeBlocks(EditorState.create({ doc, extensions: [markdown()] })).map(({ language, lines }) => [
      language,
      ...lines.map(({ number, text }) => `${number}:${text}`),
    ])

  it('reads the language and the numbered lines', () => {
    expect(read('intro\n\n```Diff app.ts\n+a\n\n-b\n```\nafter')).toEqual([
      ['diff', '4:+a', '5:', '6:-b'],
    ])
    expect(read('```\n```')).toEqual([['']])
  })

  it('leaves out the indentation of a list and the marks of a quote', () => {
    expect(read('- item\n\t```diff\n\t+a\n\t  b\n\t```')).toEqual([['diff', '3:+a', '4:  b']])
    expect(read('- ```diff\n  +a\n  ```')).toEqual([['diff', '2:+a']])
    expect(read('> ```diff\n> +a\n> ```')).toEqual([['diff', '2:+a']])
  })

  it('reads the same code however the block is placed and indented', () => {
    const code = ['+new', '-old', ' same', '    deep', '']
    const places = [
      { before: '', first: '', rest: '' },
      { before: '- item\n', first: '  ', rest: '  ' },
      { before: '1.  item\n', first: '\t', rest: '\t' },
      { before: '', first: '- ', rest: '  ' },
      { before: '1. item\n', first: '   ', rest: '   ' },
      { before: '- one\n  - two\n', first: '    ', rest: '    ' },
      { before: '', first: '> ', rest: '> ' },
      { before: '> - item\n', first: '>   ', rest: '>   ' },
    ]
    for (const { before, first, rest } of places) {
      for (const extra of ['', ' ', '  ', '   ']) {
        const body = [...code, '```'].map((line) => rest + extra + line)
        const doc = [`${before}${first}${extra}\`\`\`diff`, ...body].join('\n')
        const state = EditorState.create({ doc, extensions: [markdown()] })
        const texts = codeBlocks(state).map(({ lines }) => lines.map(({ text }) => text))
        expect(texts, JSON.stringify(doc)).toEqual([code])
      }
    }
  })
})
