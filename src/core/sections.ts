import { openFenceAfter } from '../shared/fences'
import type { OutlineEntry } from '../shared/pages'
import { StoreError } from './errors'

interface Heading {
  level: number
  text: string
  start: number
  end: number
}

function headingsOf(markdown: string): Heading[] {
  const found: Heading[] = []
  let fence: string | null = null
  let offset = 0
  for (const line of markdown.split('\n')) {
    const before = fence
    fence = openFenceAfter(before, line)
    if (before === null && fence === null) {
      const match = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
      if (match?.[1] !== undefined && match[2] !== undefined) {
        found.push({
          level: match[1].length,
          text: match[2],
          start: offset,
          end: offset + line.replace(/\r$/, '').length,
        })
      }
    }
    offset += line.length + 1
  }
  return found
}

export function outlineOf(markdown: string): OutlineEntry[] {
  const used = new Map<string, number>()
  return headingsOf(markdown).map(({ level, text }) => {
    const base =
      text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .trim()
        .replace(/\s+/g, '-') || 'section'
    const seen = used.get(base) ?? 0
    used.set(base, seen + 1)
    return { text, level, id: seen === 0 ? base : `${base}-${seen}` }
  })
}

type SectionLookup =
  | { found: true; target: Heading; next: Heading | undefined }
  | { found: false; code: 'missing' | 'repeated'; message: string }

function findSection(markdown: string, heading: string): SectionLookup {
  const all = headingsOf(markdown)
  const asWritten = heading.trim()
  const wanted = all.some((candidate) => candidate.text === asWritten)
    ? asWritten
    : asWritten.replace(/^#{1,6}\s*/, '')
  if (!wanted) throw new StoreError('invalid', 'Section heading cannot be empty')
  const [target, ...others] = all.filter((candidate) => candidate.text === wanted)
  if (!target) {
    return { found: false, code: 'missing', message: `Section "${wanted}" not found` }
  }
  if (others.length > 0) {
    return {
      found: false,
      code: 'repeated',
      message: `Section "${wanted}" occurs more than once`,
    }
  }
  const next = all.find(
    (candidate) => candidate.start > target.start && candidate.level <= target.level,
  )
  return { found: true, target, next }
}

export function sectionOf(markdown: string, heading: string): string {
  const section = findSection(markdown, heading)
  if (!section.found) {
    throw new StoreError(section.code === 'missing' ? 'not_found' : 'ambiguous', section.message)
  }
  return markdown.slice(section.target.start, section.next?.start).trimEnd()
}

export function replaceSection(markdown: string, heading: string, replace: string): string {
  const section = findSection(markdown, heading)
  if (!section.found) {
    throw new StoreError(section.code === 'missing' ? 'conflict' : 'ambiguous', section.message, {
      current: markdown,
    })
  }
  const { target, next } = section
  const before = markdown.slice(0, target.end)
  const after = next ? markdown.slice(next.start) : ''
  const body = replace.replace(/^\n+|\n+$/g, '')
  if (!body) return `${before}\n${next ? '\n' : ''}${after}`
  return `${before}\n\n${body}\n${next ? '\n' : ''}${after}`
}
