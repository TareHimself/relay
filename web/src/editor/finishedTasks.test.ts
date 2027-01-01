import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { finishedTaskText } from './finishedTasks'

function finishedIn(doc: string): string[] {
  const state = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage })] })
  ensureSyntaxTree(state, doc.length, 1000)
  return finishedTaskText(state, { from: 0, to: doc.length }).map(({ from, to }) =>
    state.sliceDoc(from, to),
  )
}

describe('finishedTaskText', () => {
  it('finds the text of checked items only', () => {
    expect(finishedIn('- [x] done\n- [ ] open\n- plain\n1. [X] numbered')).toEqual([
      'done',
      'numbered',
    ])
  })

  it('covers every line of an item, without the indentation', () => {
    expect(finishedIn('- [x] first\n  second\n\nafter')).toEqual(['first', 'second'])
  })

  it('leaves out quote marks at the start of a line', () => {
    expect(finishedIn('> - [x] first\n>   second')).toEqual(['first', 'second'])
    expect(finishedIn('- [x] > 5 items')).toEqual(['> 5 items'])
  })

  it('leaves out nested items and empty ones', () => {
    expect(finishedIn('- [x] parent\n  - [ ] child\n  - note\n- [x] ')).toEqual(['parent'])
  })
})
