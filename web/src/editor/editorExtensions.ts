import type { MarkdownExtension } from '@latentic/live-markdown'
import { blockWrappers } from './blockWrappers'
import { choiceCards } from './choiceCards'
import { codeBlockCopy } from './codeBlockCopy'
import { codeBlockExitKeys } from './codeBlockExit'
import { commentedCells } from './commentedCells'
import { commentsExtension } from './commentsExtension'
import { diagramDone } from './diagramDone'
import { diagramZoom } from './diagramZoom'
import { diffLines } from './diffLines'
import { finishedTasks } from './finishedTasks'
import { headingPlaceholder } from './headingPlaceholder'
import { headingShortcut } from './headingShortcut'
import { linkClicks } from './linkClicks'
import { linkKinds } from './linkKinds'
import { rawHtml } from './rawHtml'
import { svgBlock } from './svgBlock'
import { tableInserters } from './tableInserters'
import { markdownBlock } from './markdownBlock'
import { markdownBlockCaret } from './markdownBlockCaret'
import { noWritingAssistant } from './writingAssistants'

interface EditorExtensionsInput {
  bridge: Parameters<typeof commentsExtension>[0]
  onZoomDiagram: Parameters<typeof diagramZoom>[0]
  onOpenPath: Parameters<typeof linkClicks>[0]
}

export function editorExtensions(input: EditorExtensionsInput): MarkdownExtension[] {
  return [
    commentsExtension(input.bridge),
    commentedCells,
    noWritingAssistant,
    headingShortcut,
    headingPlaceholder,
    finishedTasks,
    codeBlockExitKeys,
    codeBlockCopy,
    diffLines,
    diagramDone,
    diagramZoom(input.onZoomDiagram),
    svgBlock,
    tableInserters,
    linkKinds,
    rawHtml,
    blockWrappers,
    choiceCards,
    markdownBlock,
    markdownBlockCaret,
    linkClicks(input.onOpenPath),
  ]
}
