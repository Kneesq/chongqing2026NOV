# Design System — Minimalist Practical Light UI (Chongqing Trip)

## 1. Visual Philosophy
**极简实用、浅色通透、一目了然** — Built for clarity, effortless readability on mobile and desktop, and calm visual hierarchy without decorative clutter.

## 2. Layout & Spacing
- **Core Reading Width**: `max-width: 48rem` (`768px`, Tailwind `max-w-3xl`), centered horizontally.
- **Section Rhythm**: Vertical spacing between top-level blocks is at least `2rem` (`32px`, `space-y-8`).
- **Card Padding**: Standard card interior padding is `1.5rem` (`24px`, `p-6`).
- **Flat Surfaces**: Zero heavy drop shadows, zero decorative gradients, zero dark hero cards.

## 3. Color Palette (Zinc Monochrome + Single Accent)
| Token | Value | Role |
|---|---|---|
| `--bg-page` | `#FAFAFA` | Global canvas background |
| `--bg-card` | `#FFFFFF` | Pure white content cards |
| `--bg-subtle` | `#F4F4F5` | Segmented tab tracks, secondary badges (`zinc-100`) |
| `--border` | `rgba(228, 228, 231, 0.8)` | 1px hairline card & divider borders (`border-zinc-200/80`) |
| `--text-primary` | `#18181B` | Primary headings & body ink (`text-zinc-900`) |
| `--text-secondary` | `#52525B` | Secondary body copy (`text-zinc-600`) |
| `--text-muted` | `#71717A` | Captions, hints, metadata (`text-zinc-500`) |
| `--accent` | `#0F766E` | Sole brand accent (Deep Teal) for active states, primary actions, key figures |
| `--accent-soft` | `rgba(15, 118, 110, 0.08)` | Subtle accent tint for active pills & badges |

## 4. Typography & Numeric Alignment
- **Font Stack**: `'Inter', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif`
- **Line Height**: Body copy uses `1.625` (`leading-relaxed`).
- **Tabular Numerals**: All timestamps, dates, temperatures, counts, exchange rates, and budget amounts use `font-variant-numeric: tabular-nums`.
- **Accessibility Scaling**: Root `html[data-font-scale]` supports `large` (`18px`), `medium` (`16px`), and `small` (`14px`).

## 5. Components & Iconography
- **shadcn/ui Patterns**:
  - **Tabs**: Segmented `zinc-100` track (`p-1 rounded-lg`) with pure white active triggers and clean day/category selectors.
  - **Accordion**: Hairline-bordered collapsible sections with rotating `ChevronDown` indicators for Driver Pins, Daily Dining (Breakfast / Lunch / Dinner), Travel Reference, and Safety Tips.
  - **Badge**: Compact `rounded-md` metadata pills in neutral Zinc or subtle `#0F766E` accent variants.
- **Icons**: Strictly unified **Lucide** outline SVG icons with `stroke-width="1.5"`. **Zero Emojis** are used as UI icons.
