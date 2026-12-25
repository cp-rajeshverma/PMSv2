---
name: SIARAM
description: The shared look of SIA and RAM, two separate applications with one layout and theme.
status: final
updated: 2026-12-25
sources:
  - ../../docs/feature-list.md
  - ../../docs/reference/ref-notes/SIA-Page-Component-Reference.md
  - ../../docs/reference/ref-notes/SMD-Dashboard-Component-Reference.md
colors:
  bg: '#f6f7f9'
  panel: '#ffffff'
  ink: '#1b2430'
  muted: '#5b6675'
  line: '#dde2e8'
  line-strong: '#7f8998'
  accent: '#1f5fae'
  accent-ink: '#ffffff'
  accent-soft: '#e8f0fb'
  ok: '#1b7041'
  ok-soft: '#e5f4ea'
  warn: '#8a5100'
  warn-soft: '#fdf1dc'
  bad: '#b42318'
  bad-soft: '#fde8e6'
  info: '#4b3fae'
  info-soft: '#eeebfb'
  none: '#59626f'
  none-soft: '#eef0f3'
  blue: '#1f5fae'
  blue-soft: '#e8f0fb'
  blue-bg: '#f6f7f9'
  teal: '#0b6b75'
  teal-soft: '#e0f2f3'
  teal-bg: '#f2f8f8'
  plum: '#8f2a6b'
  plum-soft: '#f9e8f2'
  plum-bg: '#faf6f8'
  slate: '#3f4b5c'
  slate-soft: '#e6eaef'
  slate-bg: '#f5f6f7'
  bg-dark: '#12161c'
  panel-dark: '#1a2029'
  ink-dark: '#e6e9ee'
  muted-dark: '#9aa4b2'
  line-dark: '#2c3542'
  line-strong-dark: '#707c8d'
  accent-dark: '#6ea8ff'
  accent-ink-dark: '#0d1a2e'
  accent-soft-dark: '#1d2a3d'
  ok-dark: '#5ccf8b'
  ok-soft-dark: '#173226'
  warn-dark: '#f0b357'
  warn-soft-dark: '#3a2c14'
  bad-dark: '#ff8a82'
  bad-soft-dark: '#3d1c1a'
  info-dark: '#a99cff'
  info-soft-dark: '#25213f'
  none-dark: '#9aa4b2'
  none-soft-dark: '#232a35'
  blue-dark: '#6ea8ff'
  blue-soft-dark: '#1d2a3d'
  blue-bg-dark: '#12161c'
  teal-dark: '#56c5cf'
  teal-soft-dark: '#17323a'
  teal-bg-dark: '#10181a'
  plum-dark: '#ee96cb'
  plum-soft-dark: '#3b2033'
  plum-bg-dark: '#19141a'
  slate-dark: '#b7c3d4'
  slate-soft-dark: '#2b3440'
  slate-bg-dark: '#14171b'
typography:
  title: { fontFamily: 'Segoe UI, system-ui, sans-serif', fontSize: 22px, fontWeight: '600', lineHeight: '1.25' }
  figure: { fontFamily: 'Segoe UI, system-ui, sans-serif', fontSize: 24px, fontWeight: '600', lineHeight: '1.35' }
  section: { fontFamily: 'Segoe UI, system-ui, sans-serif', fontSize: 16px, fontWeight: '600', lineHeight: '1.35' }
  body: { fontFamily: 'Segoe UI, system-ui, sans-serif', fontSize: 14px, fontWeight: '400', lineHeight: '1.5' }
  small: { fontFamily: 'Segoe UI, system-ui, sans-serif', fontSize: 13px, fontWeight: '400', lineHeight: '1.5' }
  label: { fontFamily: 'Segoe UI, system-ui, sans-serif', fontSize: 12px, fontWeight: '600', lineHeight: '1.5' }
  code: { fontFamily: 'ui-monospace, Cascadia Mono, Consolas, monospace', fontSize: 0.93em }
rounded:
  sm: 6px
  md: 8px
  lg: 10px
  full: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 24px
  '6': 32px
  bar-height: 48px
  nav-width: 256px
  content-max: 1280px
components:
  top-bar: { background: '{colors.panel}', border: '{colors.line}', height: '{spacing.bar-height}' }
  app-switch-current: { background: '{colors.accent}', foreground: '{colors.accent-ink}', radius: '{rounded.sm}' }
  nav-item-current: { background: '{colors.accent-soft}', foreground: '{colors.accent}', radius: '{rounded.md}' }
  button: { background: '{colors.panel}', foreground: '{colors.ink}', border: '{colors.line-strong}', radius: '{rounded.md}' }
  button-primary: { background: '{colors.accent}', foreground: '{colors.accent-ink}', radius: '{rounded.md}' }
  button-danger: { background: '{colors.panel}', foreground: '{colors.bad}', border: '{colors.bad}', radius: '{rounded.md}' }
  button-disabled: { background: '{colors.none-soft}', foreground: '{colors.none}', border: '{colors.line}' }
  input: { background: '{colors.panel}', foreground: '{colors.ink}', border: '{colors.line-strong}', radius: '{rounded.sm}' }
  card: { background: '{colors.panel}', border: '{colors.line}', radius: '{rounded.lg}', padding: '{spacing.4}' }
  badge: { typography: '{typography.label}', radius: '{rounded.full}' }
  badge-no-data: { background: transparent, foreground: '{colors.none}', border: '{colors.line-strong}' }
  notice: { radius: '{rounded.md}' }
  save-pair: { background: '{colors.panel}', border: '{colors.line-strong}', radius: '{rounded.lg}' }
  stage-strip-cell: { border: '{colors.line}', radius: '{rounded.sm}' }
  dialog: { background: '{colors.panel}', radius: '{rounded.lg}', padding: '{spacing.5}' }
---

# SIARAM design

The code form of these values is [theme/tokens.css](theme/tokens.css). If the two differ, this file wins.

## Brand & Style

SIA and RAM are work tools that people keep open all day. The look is quiet, so that status is the only thing that stands out.

It continues the palette, type and card style of the old SIA and SMD pages. Those two pages had drifted apart by a few shades; they now share one set. SIA and RAM look the same on purpose. The name in the top bar and the icon in the browser tab tell a person which one is open.

## Colors

| Role | Token | Used for | Not used for |
|---|---|---|---|
| Accent | `{colors.accent}` | Primary button, links, current page, focus ring | Status |
| Green | `{colors.ok}` | Validated, approved, completed, pass, go | Decoration |
| Amber | `{colors.warn}` | Draft, in progress, conditional, warnings | Errors |
| Red | `{colors.bad}` | Rework, needs regeneration, fail, blocking, delete | Missing data |
| Violet | `{colors.info}` | In review, awaiting decision: a person has to act | Links |
| Grey | `{colors.none}` | Not started, inactive, no data | Body text |
| Quiet text | `{colors.muted}` | Labels, hints, dates | Anything a person must act on |

- Each status colour has a `-soft` partner for its background. Text on a soft background uses the full colour of the same role.
- Dark mode uses the tokens ending in `-dark`. No component has its own dark rule.
- `{colors.line}` separates. `{colors.line-strong}` outlines anything a person can operate.
- Every text and background pair in the mockups measures at least 4.5 to 1, in light and dark and in every colour theme.

### Colour themes

A person can choose one of four. Blue is the default in both applications.

| Theme | Accent | Selected background | Page background |
|---|---|---|---|
| Blue | `{colors.blue}` | `{colors.blue-soft}` | `{colors.blue-bg}` |
| Teal | `{colors.teal}` | `{colors.teal-soft}` | `{colors.teal-bg}` |
| Plum | `{colors.plum}` | `{colors.plum-soft}` | `{colors.plum-bg}` |
| Slate | `{colors.slate}` | `{colors.slate-soft}` | `{colors.slate-bg}` |

- A theme replaces `accent`, `accent-soft` and `bg`. It never changes a status colour.
- Green, amber, red and violet are not offered, because they mean a status.
- Each theme works in light and dark.

## Typography

One family: Segoe UI, or the system font where it is missing. Nothing is downloaded, so both applications work offline.

- `{typography.title}` once per page. `{typography.section}` heads each card.
- `{typography.figure}` only for a number on a KPI tile. Missing data uses body size, so it never looks like a result.
- `{typography.label}` for badges, table headings and tile labels. Never below 12px.
- `{typography.code}` for document codes, paths and commands.
- Sentence case everywhere. Numbers in columns use figures of equal width.

## Layout & Spacing

- The frame is a `{spacing.bar-height}` top bar, a `{spacing.nav-width}` navigation and one content column up to `{spacing.content-max}`.
- Cards stack with a `{spacing.4}` gap. Inside a card the padding is `{spacing.4}`.
- Running text stays under 75 characters per line.
- Tables and the stage strip scroll sideways inside their card. The page itself never does.
- At 900px and below, the navigation becomes a drawer and controls grow to 44px high.

## Elevation & Depth

Surfaces are flat, separated by a border. Only things that float above the page have a shadow: dialog, message and drawer.

## Shapes

Inputs and small tags `{rounded.sm}`, buttons and notices `{rounded.md}`, cards and dialogs `{rounded.lg}`. Fully round means status or a count, and nothing else.

## Components

| Component | Look |
|---|---|
| Top bar | Menu button, application switch, long name, then tools and the person on the right |
| Application switch | Always SIA first, then RAM, at the same place in both. Current application filled with `{colors.accent}`; the other is a plain link |
| Application icon | SIA: two white arrows on blue. RAM: a shield with a tick on dark. Each application has its own `icon.svg` and `favicon.ico`. The icon does not follow the colour theme |
| Colour theme chooser | Small panel under its button, with a swatch and a name for each theme |
| Navigation | Grouped links 32px high; a stage shows its status mark before the name |
| Button | One primary per step. Others are outlined. Quiet buttons, without an outline, are for table rows and notices |
| Badge | Symbol and word, on the soft colour. No-data badges have a dashed outline and no fill |
| Notice | Full-width box in the soft colour. The first sentence is bold and says what happened |
| Save pair | Bar at the end of the form: an explanation on the left, "Save" as primary, then "Save as revision" |
| Chunk card | Chunk name, sections, status badge |
| Stage strip | Nine cells with a 4px top edge in the status colour. The current stage has an accent outline. Status is text with a symbol, without a pill |
| KPI tile | Label, figure, one line of context |
| Empty state | Dashed outline, a heading, one sentence, one action |
| Dialog | Up to 520px wide, actions at the lower right, confirm last |
| Message | Upper right under the top bar, so it never covers the save pair |

## Do's and Don'ts

| Do | Don't |
|---|---|
| Show status as colour, symbol and word together | Rely on colour alone |
| Use the tokens | Write a colour value in a screen |
| Label missing data in words | Show it as 0 or red |
| Change the theme in `theme/`, then copy it to both applications | Edit the copy inside `sia/` or `ram/` |
| Keep SIA and RAM identical in look | Give one of them its own default colour theme |
