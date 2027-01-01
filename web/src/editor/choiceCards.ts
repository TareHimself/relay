import { type EditorState, type Range } from '@codemirror/state'
import {
  BlockWrapper,
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view'
import type { MarkdownExtension } from '@latentic/live-markdown'
import { type Option, pick, questions } from './choices'
import { syntaxTreeField } from './syntaxTreeField'

const BUTTONS = '.relay-choice-radio, .relay-choice-agree'

function togglePick(view: EditorView, button: HTMLElement) {
  const titleOf = (element: HTMLElement) => view.state.doc.lineAt(view.posAtDOM(element)).from
  const title = titleOf(button)
  const hadFocus = document.activeElement === button
  for (const question of questions(view.state)) {
    const option = question.find((each) => each.title.from === title)
    if (option) view.dispatch(pick(question, option))
  }
  if (!hadFocus) return
  const redrawn = [...view.contentDOM.querySelectorAll<HTMLElement>(BUTTONS)]
  redrawn.find((each) => titleOf(each) === title)?.focus()
}

abstract class PickButton extends WidgetType {
  constructor(private readonly picked: boolean) {
    super()
  }

  protected abstract draw(button: HTMLElement, picked: boolean): void

  eq(other: PickButton): boolean {
    return other.picked === this.picked
  }

  toDOM(view: EditorView): HTMLElement {
    const button = document.createElement('button')
    button.type = 'button'
    this.draw(button, this.picked)
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', () => togglePick(view, button))
    return button
  }

  ignoreEvent(): boolean {
    return true
  }
}

class RoundButton extends PickButton {
  protected draw(button: HTMLElement, picked: boolean) {
    button.className = 'relay-choice-radio'
    button.setAttribute('role', 'radio')
    button.setAttribute('aria-checked', String(picked))
    button.setAttribute('aria-label', 'Pick this option')
  }
}

class AgreeButton extends PickButton {
  protected draw(button: HTMLElement, picked: boolean) {
    button.className = 'relay-choice-agree'
    button.textContent = picked ? 'Agreed' : 'Agree'
    button.setAttribute('aria-pressed', String(picked))
  }
}

class RecommendedLabel extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const label = document.createElement('span')
    label.className = 'relay-choice-recommended'
    label.textContent = 'Recommended'
    return label
  }
}

const titleLine = Decoration.line({ class: 'relay-choice-title' })
const contentLine = Decoration.line({ class: 'relay-choice-line' })
const hidden = Decoration.replace({})
const recommended = Decoration.replace({ widget: new RecommendedLabel() })

function buttonOf({ mark, picked }: Option, single: boolean): Range<Decoration>[] {
  if (!single)
    return [Decoration.replace({ widget: new RoundButton(picked) }).range(mark.from, mark.to)]
  const agree = Decoration.replace({ widget: new AgreeButton(picked) })
  return [agree.range(mark.from, mark.to)]
}

function cardOf({ picked, title, lastLine }: Option, single: boolean): Range<BlockWrapper> {
  const attributes = {
    class: 'relay-choice',
    'data-picked': String(picked),
    'data-single': String(single),
  }
  return BlockWrapper.create({ tagName: 'div', attributes }).range(title.from, lastLine.to)
}

export function choiceWrappers(state: EditorState): Range<BlockWrapper>[] {
  return questions(state).flatMap((question) =>
    question.map((option) => cardOf(option, question.length === 1)),
  )
}

interface Cards {
  lines: DecorationSet
  replaced: DecorationSet
}

function build(state: EditorState): Cards {
  const lines: Range<Decoration>[] = []
  const replaced: Range<Decoration>[] = []
  for (const question of questions(state)) {
    const single = question.length === 1
    for (const option of question) {
      lines.push(titleLine.range(option.title.from))
      replaced.push(...buttonOf(option, single))
      for (const { from } of option.indents)
        lines.push(contentLine.range(state.doc.lineAt(from).from))
      for (const { from, to } of [option.bulletIndent, ...option.indents])
        if (from < to) replaced.push(hidden.range(from, to))
      if (option.recommended)
        replaced.push(recommended.range(option.recommended.from, option.recommended.to))
    }
  }
  return {
    lines: Decoration.set(lines, true),
    replaced: Decoration.set(replaced, true),
  }
}

const cards = syntaxTreeField(build, (field) => [
  EditorView.decorations.from(field, ({ lines }) => lines),
  EditorView.decorations.from(field, ({ replaced }) => replaced),
  EditorView.atomicRanges.of((view) => view.state.field(field).replaced),
])

export const choiceCards: MarkdownExtension = {
  name: 'relay-choice-cards',
  version: '1.0.0',
  extensions: [cards],
}
