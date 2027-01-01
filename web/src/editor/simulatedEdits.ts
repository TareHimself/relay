import { deleteMarkupBackward, insertNewlineContinueMarkup } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState, type Transaction } from '@codemirror/state'
import { type EditorView, keymap } from '@codemirror/view'
import { markdownBlockCaret } from './markdownBlockCaret'
import { markdownBlocks, pageMarkdown } from './markdownBlockSyntax'

type Command = (target: EditorView) => boolean

export function reconfigured({ doc, selection }: EditorState): EditorState {
  const state = EditorState.create({
    doc,
    selection,
    extensions: [
      pageMarkdown,
      EditorState.allowMultipleSelections.of(true),
      markdownBlockCaret.extensions ?? [],
    ],
  })
  ensureSyntaxTree(state, doc.length, 5000)
  return state
}

export const stateOf = (doc: string, anchor: number, head = anchor) =>
  reconfigured(EditorState.create({ doc, selection: EditorSelection.single(anchor, head) }))

export function run(state: EditorState, command: Command): Transaction | null {
  let result: Transaction | null = null
  const view = {
    state,
    textDirectionAt: () => 0,
    dispatch: (spec: Transaction) => {
      result = spec.state ? spec : state.update(spec)
    },
  }
  command(view as unknown as EditorView)
  return result
}

const replaceWith =
  (insert: string, userEvent: string): Command =>
  ({ state, dispatch }) => {
    dispatch(state.update(state.replaceSelection(insert), { userEvent }))
    return true
  }

type Changes = { from: number; to?: number; insert?: string }[]

const changing =
  (userEvent: string, edits: (state: EditorState) => Changes): Command =>
  ({ state, dispatch }) => {
    dispatch(state.update({ changes: edits(state), userEvent }))
    return true
  }

export const selectedLines = ({ doc, selection }: EditorState) => {
  const first = doc.lineAt(selection.main.from)
  const last = doc.lineAt(selection.main.to)
  return { from: first.from, to: last.to }
}

const deleteChar = (step: number) =>
  changing(step < 0 ? 'delete.backward' : 'delete.forward', ({ doc, selection: { main } }) => {
    if (!main.empty) return [{ from: main.from, to: main.to }]
    const other = Math.max(0, Math.min(doc.length, main.head + step))
    return [{ from: Math.min(main.head, other), to: Math.max(main.head, other) }]
  })

const moveLine = (direction: 'up' | 'down') =>
  changing('move.line', (state) => {
    const { from, to } = selectedLines(state)
    if (direction === 'up') {
      if (from === 0) return []
      const above = state.doc.lineAt(from - 1)
      return [
        { from: above.from, to: from },
        { from: to, insert: `\n${above.text}` },
      ]
    }
    if (to === state.doc.length) return []
    const below = state.doc.lineAt(to + 1)
    return [
      { from, insert: `${below.text}\n` },
      { from: to, to: below.to },
    ]
  })

const pressEnter: Command = (view) =>
  view.state
    .facet(keymap)
    .flat()
    .filter(({ key }) => key === 'Enter')
    .some(({ run: handle }) => handle?.(view)) || insertNewlineContinueMarkup(view)

const dragSelection = changing('move.drop', (state) => {
  const {
    doc,
    selection: { main },
  } = state
  const text = doc.sliceString(main.from, main.to)
  const target = (main.head * 31) % (doc.length + 1)
  const isInside = target >= main.from && target <= main.to
  const cutsFence = markdownBlocks(state).some(({ opening, closing }) =>
    [opening, closing].some((fence) => fence && main.from < fence.to && main.to > fence.from),
  )
  if (main.empty || isInside || cutsFence) return []
  return [
    { from: main.from, to: main.to },
    { from: target, insert: text },
  ]
})

export const EDITS: [string, Command][] = [
  ['drag', dragSelection],
  ['drop', replaceWith('dropped\nlines', 'input.drop')],
  ['enter key', pressEnter],
  ['markup backspace', deleteMarkupBackward],
  ['markup enter', insertNewlineContinueMarkup],
  ['plain enter', replaceWith('\n', 'input')],
  ['backspace', deleteChar(-1)],
  ['delete', deleteChar(1)],
  ['move up', moveLine('up')],
  ['move down', moveLine('down')],
  ['type', replaceWith('x', 'input.type')],
  ['paste', replaceWith('pasted\n\n  more', 'input.paste')],
  [
    'delete line',
    changing('delete.line', (state) => {
      const { from, to } = selectedLines(state)
      if (to < state.doc.length) return [{ from, to: to + 1 }]
      return [{ from: Math.max(0, from - 1), to }]
    }),
  ],
  [
    'cut line',
    changing('delete.cut', (state) => {
      const { from, to } = selectedLines(state)
      return [{ from, to: Math.min(to + 1, state.doc.length) }]
    }),
  ],
  [
    'copy line down',
    changing('input.copyline', (state) => {
      const { from, to } = selectedLines(state)
      const text = state.sliceDoc(from, to)
      return text.includes('```') ? [] : [{ from: to, insert: `\n${text}` }]
    }),
  ],
  [
    'indent',
    changing('input.indent', (state) => [{ from: selectedLines(state).from, insert: '  ' }]),
  ],
  [
    'dedent',
    changing('delete.dedent', (state) => {
      const { from } = selectedLines(state)
      return [{ from, to: from + /^ {0,2}/.exec(state.sliceDoc(from, from + 2))![0].length }]
    }),
  ],
]

export const command = (wanted: string) => EDITS.find(([name]) => name === wanted)![1]
