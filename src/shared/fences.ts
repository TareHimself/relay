const FENCE = /^\s*(`{3,}(?!.*`)|~{3,})(.*)$/

export function openFenceAfter(open: string | null, line: string): string | null {
  const [, marker, rest] = FENCE.exec(line.trimEnd()) ?? []
  if (!marker) return open
  if (open === null) return marker
  const closes = marker[0] === open[0] && marker.length >= open.length && rest === ''
  return closes ? null : open
}
