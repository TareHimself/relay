import type { Page } from '@playwright/test'

export function textBelowContrast(page: Page, minimum: number): Promise<string[]> {
  return page.evaluate((lowest) => {
    type Color = [red: number, green: number, blue: number, alpha: number]
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!

    const parse = (color: string): Color => {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = color
      canvas.fillRect(0, 0, 1, 1)
      const [red = 0, green = 0, blue = 0, alpha = 0] = canvas.getImageData(0, 0, 1, 1).data
      return [red, green, blue, alpha / 255]
    }
    const blend = (top: Color, below: Color): Color => {
      const mix = (a: number, b: number) => a * top[3] + b * (1 - top[3])
      return [mix(top[0], below[0]), mix(top[1], below[1]), mix(top[2], below[2]), 1]
    }
    const linear = (channel: number) => {
      const share = channel / 255
      return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
    }
    const luminance = ([red, green, blue]: Color) =>
      0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
    const ancestors = (element: Element | null): Element[] =>
      element ? [...ancestors(element.parentElement), element] : []

    const ratioOf = (element: Element) => {
      const chain = ancestors(element).map((each) => getComputedStyle(each))
      const white: Color = [255, 255, 255, 1]
      const behind = chain.reduce(
        (color, style) => blend(parse(style.backgroundColor), color),
        white,
      )
      const opacity = chain.reduce((total, style) => total * Number(style.opacity), 1)
      const [red, green, blue, alpha] = parse(getComputedStyle(element).color)
      const front = blend([red, green, blue, alpha * opacity], behind)
      const [light = 0, dark = 0] = [luminance(front), luminance(behind)].sort((a, b) => b - a)
      return (light + 0.05) / (dark + 0.05)
    }

    const isShown = (element: Element) =>
      !element.closest('svg, style, script') &&
      element.checkVisibility({ visibilityProperty: true }) &&
      element.getBoundingClientRect().width > 0

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const weak: string[] = []
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.trim()
      const element = walker.currentNode.parentElement
      if (!text || !element || !isShown(element)) continue
      const ratio = ratioOf(element)
      if (ratio < lowest) weak.push(`${ratio.toFixed(2)} "${text.slice(0, 40)}"`)
    }
    return weak
  }, minimum)
}
