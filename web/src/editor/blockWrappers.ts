import type { EditorState } from '@codemirror/state'
import { BlockWrapper, EditorView } from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'
import { choiceWrappers } from './choiceCards'
import { frameWrappers } from './markdownBlock'
import { syntaxTreeField } from './syntaxTreeField'

const wrappersNestOnlyWithinOneSet = syntaxTreeField(
  (state: EditorState) =>
    BlockWrapper.set([...choiceWrappers(state), ...frameWrappers(state)], true),
  (field) => EditorView.blockWrappers.from(field),
)

export const blockWrappers: MarkdownExtension = {
  name: 'relay-block-wrappers',
  version: '1.0.0',
  extensions: [wrappersNestOnlyWithinOneSet],
}
