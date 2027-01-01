import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { pick, questions } from './choices'

function stateOf(doc: string) {
  const state = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage })] })
  ensureSyntaxTree(state, doc.length, 1000)
  return state
}

function titlesIn(doc: string): string[][] {
  return questions(stateOf(doc)).map((question) => question.map(({ title }) => title.text))
}

function afterPicking(doc: string, index: number): string {
  const state = stateOf(doc)
  const question = questions(state)[0]!
  return state.update(pick(question, question[index]!)).newDoc.toString()
}

function withoutIndents(doc: string): string[] {
  const state = stateOf(doc)
  const { indents } = questions(state)[0]![0]!
  return indents.map(({ to }) => state.sliceDoc(to, state.doc.lineAt(to).to))
}

describe('questions', () => {
  it('has one question for each list', () => {
    expect(titlesIn('- ( ) A\n- (x) B\n\nor\n\n* (X) C')).toEqual([
      ['- ( ) A', '- (x) B'],
      ['* (X) C'],
    ])
  })

  it('leaves out an item that only has the mark in a later paragraph', () => {
    expect(titlesIn('- [ ] Deploy\n\n  (x) means tested')).toEqual([])
    expect(titlesIn('- # Heading\n\n  ( ) text')).toEqual([])
  })

  it('leaves out other items and code', () => {
    const doc = '- plain\n- [x] task\n- () empty\n- (a) letter\n- ( )tight\n1. ( ) numbered'
    expect(titlesIn(doc)).toEqual([])
    expect(titlesIn('```\n- ( ) A\n```')).toEqual([])
  })

  it('finds options in quotes, lists and other options', () => {
    expect(titlesIn('> - ( ) A')).toEqual([['> - ( ) A']])
    expect(titlesIn('- plain\n  - ( ) A')).toEqual([['  - ( ) A']])
    expect(titlesIn('- ( ) A\n  - ( ) B')).toEqual([['- ( ) A'], ['  - ( ) B']])
  })

  it('knows the label only at the end of the first line', () => {
    const labels = (doc: string) => questions(stateOf(doc))[0]!.map((each) => each.recommended)
    expect(labels('- ( ) A [Recommended] \n- ( ) B [recommended] C')).toEqual([
      { from: 7, to: 22 },
      null,
    ])
  })

  it('leaves the indent of the option out of its content', () => {
    expect(withoutIndents('- ( ) A\n  text\n\n  ```\n    code\n  ```')).toEqual([
      'text',
      '',
      '```',
      '  code',
      '```',
    ])
    expect(withoutIndents('- ( ) A\n\n\ttab')).toEqual(['', 'tab'])
    expect(withoutIndents('> - ( ) A\n>   text')).toEqual(['text'])
    expect(withoutIndents('- ( ) A\n  > quote')).toEqual(['> quote'])
  })
})

describe('pick', () => {
  it('picks one and unpicks the others', () => {
    expect(afterPicking('- (x) A\n- ( ) B\n- ( ) C', 1)).toBe('- ( ) A\n- (x) B\n- ( ) C')
  })

  it('unpicks the picked one', () => {
    expect(afterPicking('- ( ) A\n- (X) B', 1)).toBe('- ( ) A\n- ( ) B')
  })

  it('leaves one when two were picked', () => {
    expect(afterPicking('- (x) A\n- (x) B\n- ( ) C', 0)).toBe('- (x) A\n- ( ) B\n- ( ) C')
    expect(afterPicking('- (x) A\n- (x) B\n- ( ) C', 2)).toBe('- ( ) A\n- ( ) B\n- (x) C')
  })
})
