import { syntaxTree } from '@codemirror/language'
import { type EditorState, type Extension, StateField } from '@codemirror/state'

export function syntaxTreeField<Value>(
  build: (state: EditorState) => Value,
  provide: (field: StateField<Value>) => Extension,
): StateField<Value> {
  return StateField.define<Value>({
    create: build,
    update: (value, { docChanged, state, startState }) =>
      docChanged || syntaxTree(state) !== syntaxTree(startState) ? build(state) : value,
    provide,
  })
}
