---
version: 1.0
name: Chongqing-Travel-Handbook-Design-System
inspiration: VoltAgent/awesome-design-md (Airbnb · Claude · Oura)
description: >
  A warm, serene, elder-friendly family travel handbook & shared cloud ledger inspired by
  Airbnb's warm hospitality, Claude's parchment editorial restraint, and Oura's calm paper-and-earth palette.
  Anchored on a quiet warm-parchment canvas (#faf8f4) with pure white elevated cards (#ffffff),
  deep charcoal ink (#1a1816), crisp 1px hairlines, tabular numerals for all financial & flight data,
  and a single warm terracotta-persimmon accent (#c94f35) reserved for primary actions and active states.
---

# DESIGN.md — 重庆临时之旅 · Family Travel Handbook

## 1. Visual Theme & Atmosphere

- **Mood**: Warm editorial hospitality — feels like a thoughtfully printed boutique travel journal paired with a calm, effortless consumer app (Airbnb × Claude × Oura).
- **Density**: Generous breathing room with elder-friendly readability (default `19px` root scale, switchable `大 / 中 / 小` and `中 / EN`).
- **Philosophy**:
  - **Restraint creates clarity**: Remove dotted background noise, thick `2px` cartoon borders, heavy `6px` colored top bars, and `0 3px 0` hard bevel shadows.
  - **Surface hierarchy does the organizing**: Warm parchment canvas (`#faf8f4`) → Pure white card (`#ffffff`) → Warm stone recessed wells (`#f4efe6`) → Deep forest hero card (`#1c3d2f`) for the Shared Public Fund.
  - **Every number aligns**: All currencies, per-person splits, flight times, and temperatures render with `font-variant-numeric: tabular-nums`.

---

## 2. Color Palette & Roles

| Token | Hex | Functional Role |
| --- | --- | --- |
| `--bg-paper` | `#faf8f4` | Primary warm-parchment page canvas (zero background dot pattern) |
| `--bg-card` | `#ffffff` | Primary elevated card surface |
| `--bg-soft-warm` | `#f4efe6` | Secondary warm-stone surface for recessed wells, input fills, and subtle pills |
| `--bg-soft-sage` | `#eef6f0` | Soft sage tint for completed/positive states (`✅`, Public Fund badges) |
| `--bg-soft-peach` | `#fdf1ec` | Subtle terracotta tint for active nav pills and gentle highlights |
| `--bg-soft-sky` | `#eef4fc` | Calm sky tint exclusively for Amap navigation links & metro accents |
| `--ink-primary` | `#1a1816` | Deep warm charcoal for headlines, primary copy, and active focus borders |
| `--ink-secondary` | `#4d4740` | Secondary readable body copy and descriptions |
| `--ink-muted` | `#7a7268` | Eyebrows, captions, timestamps, and metadata |
| `--accent-persimmon` | `#c94f35` | Single brand primary accent — primary CTAs, active tabs, and current stop highlight |
| `--accent-persimmon-dark` | `#ab3d26` | Hover / active press state for primary actions |
| `--accent-sage` | `#26694a` | Positive semantic accent — Shared Public Fund, completed packing/stops |
| `--accent-sage-dark` | `#1b4d36` | Deep forest anchor for the Public Fund hero surface and dark sage text |
| `--accent-amap` | `#1d5bbf` | Dedicated utility accent for Amap navigation links |
| `--border-soft` | `#e8e1d6` | Default crisp `1px` hairline card and divider border |
| `--border-strong` | `#d6cbbd` | Stronger `1px` border for secondary buttons and form inputs |

---

## 3. Typography Rules

- **Display / Section Headings**: `"Noto Serif SC", "Songti SC", Georgia, serif` (weight `600`–`700`, tight tracking `-0.02em`) — gives warm editorial poise to section titles, day titles, and stay/fund headlines.
- **UI Body & Controls**: `"Inter", "Noto Sans SC", -apple-system, "PingFang SC", sans-serif` (weights `400` / `500` / `600` / `700`) — crisp legibility for both Chinese and English bilingual UI.
- **Numerals**: `font-variant-numeric: tabular-nums` enforced on all monetary totals, per-person splits, flight times, dates, and weather temperatures.
- **Root Font Scaling**: Controlled on `html[data-font-scale]`:
  - `large` (`大` / `L`, default): `19px`, line-height `1.72`
  - `medium` (`中` / `M`): `16px`, line-height `1.65`
  - `small` (`小` / `S`): `14px`, line-height `1.58`

| Role | Size | Weight | Tracking | Notes |
| --- | --- | --- | --- | --- |
| Section Eyebrow (`.section-kicker`) | `0.72rem` | `700` | `0.12em` | Uppercase terracotta label above headings |
| Section Title (`.section-title`) | `1.5rem` | `700` | `-0.02em` | Editorial serif headline |
| Card Title (`.day-title`, `.stay-name`) | `1.22rem` | `700` | `-0.015em` | Serif or bold sans |
| Financial Hero (`.pool-balance-val`) | `2.1rem` | `800` | `-0.02em` | Tabular numerals, high contrast |
| Body Copy | `0.94rem` | `400–500` | `0` | Generous reading line-height |
| Captions & Badges | `0.76rem` | `600–700` | `0.01em` | Pill shape, quiet contrast |

---

## 4. Component Stylings

- **Top Sticky Header (`.site-header`)**: Frosted translucent parchment (`rgba(250, 248, 244, 0.88)` + `backdrop-filter: saturate(180%) blur(16px)`), single `1px` bottom hairline, zero shadow bloat. Houses brand badge + title + current tab pill on the left; fixed-px `大/中/小` font switcher and `中/EN` toggle pill on the right.
- **Bottom 4-Tab Navigation (`.mobile-bottom-nav`)**: Frosted translucent white bar with `1px` top hairline and soft ambient upward shadow; active tab carries a clean terracotta pill tint and gentle spring tap (`scale(0.96)`).
- **Cards (`.flight-card`, `.stay-card`, `.day-panel`, `.ledger-group`, `.packing-group`)**: Pure `#ffffff` surface, `20px` border-radius, `1px solid var(--border-soft)`, layered whisper-soft shadow, no heavy colored top stripes.
- **Public Fund Hero Card (`.pool-card`)**: Deep forest editorial gradient (`#19382b → #23503d`), subtle glass inner balance plate, slim `6px` progress track, airy 2-column stat cards.
- **Buttons**:
  - **Primary CTA**: Warm terracotta pill/rounded (`#c94f35`), white text, clean hover darken (`#ab3d26`), soft elevation, no cartoon bevel.
  - **Secondary CTA**: Crisp white surface, `1px solid var(--border-strong)`, charcoal ink text; border darkens to `#1a1816` on hover (Airbnb pattern).
  - **Amap Utility CTA**: Soft sky fill (`#eef4fc`), `1px` subtle blue border, `#1d5bbf` text.
  - **Done/Hide Action (`✅`)**: Uniform `40×40px` soft-sage rounded square (`12px` radius) with subtle spring hover.
- **Inputs & Modals**: White fill, `1px solid var(--border-strong)`, `10px` radius; focus switches cleanly to `1.5px solid var(--ink-primary)` without loud neon glow rings.

---

## 5. Layout Principles

- **Max Content Width**: `980px` centered with `16px` mobile / `24px` desktop horizontal gutters.
- **Spacing Scale**: `4 / 8 / 12 / 16 / 20 / 28 / 40px`.
- **Single-Column Clarity on Mobile**: Flight cards, dining rows (Breakfast / Lunch / Dinner), ledger items, and day route legends stack cleanly with generous vertical rhythm so elders never mis-tap.

---

## 6. Depth & Elevation

| Tier | Token | Shadow Value | Usage |
| --- | --- | --- | --- |
| Level 0 (Flat) | — | `none` | Page canvas, warm-stone inner wells |
| Level 1 (Rest) | `--shadow-soft` | `0 1px 2px rgba(26, 24, 22, 0.04), 0 4px 12px rgba(26, 24, 22, 0.04)` | Secondary cards, day tabs, accordions |
| Level 2 (Card) | `--shadow-card` | `0 1px 3px rgba(26, 24, 22, 0.04), 0 8px 24px rgba(26, 24, 22, 0.06)` | Flight, stay, itinerary panel, ledger cards |
| Level 3 (Float) | `--shadow-float` | `0 12px 36px rgba(26, 24, 22, 0.14)` | Modals, toast notifications, hover-lifted CTAs |

---

## 7. Do's and Don'ts

- **DO** preserve warm parchment calmness so weather sky bands, route maps, and receipt thumbnails naturally stand out.
- **DO** keep `tabular-nums` on every price, per-person figure, flight time, and temperature.
- **DO** keep all primary buttons and `✅` actions at `≥ 40–46px` tap height for comfortable one-handed mobile use.
- **DON'T** use `2px` heavy borders everywhere, polka-dot page backgrounds, `6px` colored top bars, or `0 3px 0` cartoon 3D shadows.
- **DON'T** shout with `font-weight: 900` on body descriptions or metadata; reserve bold weights for titles and key figures.
- **DON'T** use neon purple glows, dark dashboards, or decorative clutter that slows down reading during actual travel.

---

## 8. Responsive Behavior

- **Mobile (`< 480px`)**: Compact single-row frosted header (brand + tab pill + `大/中/小` + `中/EN`), full-width stacked dining rows, swipeable route stops, persistent 4-tab bottom navigation with safe-area bottom inset.
- **Tablet & Desktop (`>= 768px`)**: 2-column grids for flights, food guide, packing items, and ledger summary boxes; centered `980px` reading column with calm margins.

---

## 9. Agent Prompt Guide

When adding future sections or features to this project, follow `DESIGN.md`:
- Surface: `#ffffff` card on `#faf8f4` canvas with `1px solid #e8e1d6` border and `var(--shadow-card)`.
- Primary accent: `#c94f35` (terracotta) for actions; `#26694a` (sage) for completion/Public Fund; `#1d5bbf` for Amap links.
- Typography: Serif headings (`var(--font-display)`), sans UI (`var(--font-sans)`), `tabular-nums` for all numbers.
- Always support both `data-font-scale` (`large` / `medium` / `small`) and `data-lang` (`zh` / `en`).
