import {
  createTheme,
  defaultVariantColorsResolver,
  type CSSVariablesResolver,
  type VariantColorsResolver,
} from '@mantine/core'

const textOnFilled: VariantColorsResolver = (input) => ({
  ...defaultVariantColorsResolver(input),
  ...(input.variant === 'filled' && { color: 'var(--on-accent)' }),
})

export const theme = createTheme({
  primaryColor: 'green',
  defaultRadius: 'md',
  fontFamily: 'var(--font-text)',
  fontFamilyMonospace: 'var(--font-code)',
  fontSizes: { xs: '0.8125rem', sm: '0.875rem', md: '0.9375rem' },
  radius: { md: 'var(--radius-control)', lg: 'var(--radius-card)' },
  variantColorResolver: textOnFilled,
})

const family = (name: string, solid: string, hover: string, soft: string) => ({
  [`--mantine-color-${name}-5`]: `var(${solid})`,
  [`--mantine-color-${name}-6`]: `var(${solid})`,
  [`--mantine-color-${name}-text`]: `var(${solid})`,
  [`--mantine-color-${name}-filled`]: `var(${solid})`,
  [`--mantine-color-${name}-filled-hover`]: `var(${hover})`,
  [`--mantine-color-${name}-light`]: `var(${soft})`,
  [`--mantine-color-${name}-light-hover`]: `var(${soft})`,
  [`--mantine-color-${name}-light-color`]: `var(${solid})`,
})

const colors = {
  '--mantine-color-body': 'var(--page)',
  '--mantine-color-text': 'var(--text)',
  '--mantine-color-bright': 'var(--text)',
  '--mantine-color-dimmed': 'var(--muted)',
  '--mantine-color-placeholder': 'var(--muted)',
  '--mantine-color-anchor': 'var(--accent)',
  '--mantine-color-error': 'var(--danger)',
  '--mantine-color-default': 'var(--page)',
  '--mantine-color-default-color': 'var(--text)',
  '--mantine-color-default-hover': 'var(--hover)',
  '--mantine-color-default-border': 'var(--border)',
  '--mantine-color-disabled': 'var(--hover)',
  '--mantine-color-disabled-color': 'var(--muted)',
  '--mantine-color-disabled-border': 'var(--border)',
  ...family('green', '--accent', '--accent-hover', '--accent-soft'),
  ...family('red', '--danger', '--danger-hover', '--danger-soft'),
  ...family('yellow', '--warning', '--warning', '--warning-soft'),
  ...family('gray', '--muted', '--text', '--hover'),
  '--mantine-color-gray-5': 'var(--border-strong)',
  '--mantine-color-gray-light-hover': 'var(--border)',
}

export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: colors,
  dark: { ...colors, '--mantine-color-dark-6': 'var(--block)' },
})
