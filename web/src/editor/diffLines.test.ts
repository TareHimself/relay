import { describe, expect, it } from 'vitest'
import { diffLineKinds } from './diffLines'

describe('diffLineKinds', () => {
  it('tells added, removed and unchanged lines apart', () => {
    expect(diffLineKinds([' same', '-old', '+new', '+', '', 'no space'])).toEqual([
      'context',
      'removed',
      'added',
      'added',
      'context',
      'context',
    ])
  })

  it('finds the lines git writes about files and positions', () => {
    const lines = [
      'diff --git a/a.ts b/b.ts',
      'similarity index 95%',
      'rename from a.ts',
      'rename to b.ts',
      'index 83db48f..bf2a1c9 100644',
      '--- a/a.ts',
      '+++ b/b.ts',
      '@@ -1,2 +1,2 @@ function save',
    ]
    expect(diffLineKinds(lines)).toEqual([
      ...Array.from({ length: lines.length - 1 }, () => 'header'),
      'hunk',
    ])
  })

  it('finds the file lines of a merge and of a binary file', () => {
    const lines = ['diff --cc app.ts', 'index 83db48f,1c2d3e4..bf2a1c9', 'GIT binary patch']
    expect(diffLineKinds(lines)).toEqual(['header', 'header', 'header'])
  })

  it('takes --- for a file name only when +++ follows', () => {
    expect(diffLineKinds(['--- an SQL comment', '-gone', '+++ counter'])).toEqual([
      'removed',
      'removed',
      'added',
    ])
  })

  it('reads a word such as index in the code as code', () => {
    expect(diffLineKinds(['index of the page', 'rename the file'])).toEqual(['context', 'context'])
  })
})
