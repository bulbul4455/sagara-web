// Generate Tailwind theme + CSS variables from design-tokens/tokens.json
//
// Usage:
//   node design-tokens/build.mjs
//
// Output:
//   design-tokens/generated/tailwind-theme.ts
//   design-tokens/generated/tokens.css

import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const tokens = JSON.parse(await readFile(join(root, 'tokens.json'), 'utf8'))

function resolve(value, depth = 0) {
  if (depth > 10 || typeof value !== 'string') return value

  const match = value.match(/^\{([^}]+)\}$/)
  if (!match) return value

  let node = tokens
  for (const key of match[1].split('.')) {
    if (!node || typeof node !== 'object' || !(key in node)) return value
    node = node[key]
  }

  if (node && typeof node === 'object' && '$value' in node) {
    return resolve(node.$value, depth + 1)
  }

  return node
}

function entries(group) {
  const out = {}

  for (const [key, node] of Object.entries(group || {})) {
    if (key.startsWith('$')) continue

    if (node && typeof node === 'object' && '$value' in node) {
      out[key] = resolve(node.$value)
    } else {
      const nested = entries(node)
      if (Object.keys(nested).length > 0) out[key] = nested
    }
  }

  return out
}

function shadowToCss(shadow) {
  if (typeof shadow === 'string') return shadow
  if (Array.isArray(shadow)) return shadow.map(shadowToCss).join(', ')

  const inset = shadow.inset ? 'inset ' : ''
  return `${inset}${shadow.offsetX ?? '0px'} ${shadow.offsetY ?? '0px'} ${shadow.blur ?? '0px'} ${shadow.spread ?? '0px'} ${shadow.color}`
}

const brand = entries(tokens.color.brand)
const accent = entries(tokens.color.accent)
const neutral = entries(tokens.color.neutral)
const semantic = entries(tokens.color.semantic)

const displayFont = resolve(tokens.fontFamily.display.$value)
const bodyFont = resolve(tokens.fontFamily.body.$value)

const theme = {
  colors: {
    brand,
    accent,
    neutral,
    background: semantic.background,
    surface: semantic.surface,
    foreground: semantic['text-primary'],
    muted: semantic['text-secondary'],
    border: semantic.border,
    thermal: semantic.thermal,
    success: semantic.success,
    warning: semantic.warning,
    danger: semantic.danger,
    info: semantic.info,
  },
  fontFamily: {
    display: displayFont,
    serif: displayFont,
    sans: bodyFont,
  },
  borderRadius: entries(tokens.radius),
  boxShadow: Object.fromEntries(
    Object.entries(tokens.shadow)
      .filter(([key]) => !key.startsWith('$'))
      .map(([key, node]) => [key, shadowToCss(resolve(node.$value))])
  ),
}

const css = [':root {']
const push = (name, value) => css.push(`  --${name}: ${value};`)

for (const [key, value] of Object.entries(brand)) push(`color-brand-${key}`, value)
for (const [key, value] of Object.entries(accent)) push(`color-accent-${key}`, value)
for (const [key, value] of Object.entries(neutral)) push(`color-neutral-${key}`, value)
for (const [key, value] of Object.entries(semantic)) push(`color-${key}`, value)

for (const [key, value] of Object.entries(entries(tokens.fontSize))) push(`text-${key}`, value)
for (const [key, value] of Object.entries(entries(tokens.fontWeight))) push(`font-weight-${key}`, value)
for (const [key, value] of Object.entries(entries(tokens.lineHeight))) push(`leading-${key}`, value)
for (const [key, value] of Object.entries(entries(tokens.spacing))) push(`spacing-${key}`, value)
for (const [key, value] of Object.entries(entries(tokens.radius))) push(`radius-${key}`, value)

for (const [key, value] of Object.entries(theme.boxShadow)) push(`shadow-${key}`, value)

push('font-display', displayFont.join(', '))
push('font-body', bodyFont.join(', '))
css.push('}')

const themeFile = `// AUTO-GENERATED FILE. Jangan edit manual.
// Source: design-tokens/tokens.json
// Jalankan ulang: node design-tokens/build.mjs

export const theme = ${JSON.stringify(theme, null, 2)}
`

await mkdir(join(root, 'generated'), { recursive: true })
await writeFile(join(root, 'generated', 'tailwind-theme.ts'), themeFile, 'utf8')
await writeFile(join(root, 'generated', 'tokens.css'), `${css.join('\n')}\n`, 'utf8')

console.log('Generated:')
console.log('  design-tokens/generated/tailwind-theme.ts')
console.log('  design-tokens/generated/tokens.css')
