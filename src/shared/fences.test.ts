import { expect, it } from 'vitest'
import { openFenceAfter } from './fences'

it('opens at a fence and closes at one that is at least as long', () => {
  expect(openFenceAfter(null, '````markdown')).toBe('````')
  expect(openFenceAfter('````', '```')).toBe('````')
  expect(openFenceAfter('```', '````  \r')).toBeNull()
})

it('closes only at the same kind of fence without a language', () => {
  expect(openFenceAfter('```', '~~~')).toBe('```')
  expect(openFenceAfter('```', '```js')).toBe('```')
})

it('leaves out text and code in a line', () => {
  expect(openFenceAfter(null, 'text')).toBeNull()
  expect(openFenceAfter(null, '```code``` in a line')).toBeNull()
  expect(openFenceAfter('~~~', 'text')).toBe('~~~')
})
