---
version: 2.0
name: Apple-Minimalist-Travel-Handbook
source: VoltAgent/awesome-design-md (design-md/apple/DESIGN.md)
description: >
  Apple-inspired minimalist travel handbook & shared cloud ledger. Built on crisp #f5f5f7
  parchment canvas, pure #ffffff gallery cards, #1d1d1f near-black ink, SF Pro / PingFang SC
  tight-tracked typography (400 body / 600 semibold headings), frosted-glass navigation chrome
  (saturate(180%) blur(20px)), surface-alternation hierarchy (light #ffffff vs dark #1d1d1f hero),
  full-pill CTAs, and Apple Action Blue (#0071e3 / #0066cc) as the single disciplined interactive accent.
---

# DESIGN.md — 重庆临时之旅 · Apple Minimalist System

## 1. Visual Theme & Atmosphere

- **Mood**: Apple Store / iOS gallery minimalism — calm, spacious, razor-sharp, zero decorative fluff.
- **Core Philosophy (from `apple/DESIGN.md`)**:
  - **Surface alternation replaces clutter**: Use `#f5f5f7` canvas → `#ffffff` cards → `#fafafc` nested wells → `#1d1d1f` dark hero card (Shared Public Fund) instead of heavy borders or decorative shadows.
  - **One interactive accent**: Apple Action Blue (`#0071e3` / `#0066cc`) on light surfaces, Sky Blue (`#2997ff`) on dark surfaces.
  - **No shadows on chrome**: Keep cards and buttons flat with ultra-subtle `1px solid rgba(0, 0, 0, 0.06)` hairlines; reserve elevation strictly for modals and floating overlays.
  - **Tactile press**: Every tappable button uses `transform: scale(0.95)` on `:active`.

---

## 2. Color Palette & Roles

| Token | Hex | Functional Role |
| --- | --- | --- |
| `--bg-paper` | `#f5f5f7` | Apple Canvas Parchment — primary page background |
| `--bg-card` | `#ffffff` | Pure White — primary content card surface |
| `--bg-soft-warm` | `#fafafc` | Surface Pearl — recessed inner wells, segmented control tracks, subtle badges |
| `--bg-soft-sky` | `#eef5ff` | Subtle Action Blue tint for secondary blue buttons and active pills |
| `--bg-soft-sage` | `#edf8f0` | iOS system green tint (`#34c759` family) for completed `✅` and packed states |
| `--ink-primary` | `#1d1d1f` | Apple Near-Black — headlines, primary copy, dark hero surface |
| `--ink-secondary` | `#333333` | Secondary body copy (`ink-muted-80`) |
| `--ink-muted` | `#6e6e73` | Captions, eyebrows, metadata (`ink-muted-48` family) |
| `--accent-blue` | `#0071e3` | Apple Action Blue — primary CTAs, active nav, focus signals |
| `--accent-blue-dark` | `#0066cc` | Hover / active link blue |
| `--accent-sky-dark` | `#2997ff` | Sky Link Blue — strictly on dark `#1d1d1f` surfaces |
| `--accent-green` | `#248a3d` | Accessible iOS green for `✅` completion & Public Fund indicators |
| `--border-soft` | `rgba(0, 0, 0, 0.07)` | Hairline card and divider border |
| `--border-strong` | `#d2d2d7` | Input & secondary button border (`surface-chip-translucent`) |

---

## 3. Typography Rules

- **Font Stack**: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Inter", "Noto Sans SC", sans-serif`
- **Weight Ladder**: Strictly `400` (body), `600` (semibold titles, strong text, active controls), `700` (financial hero figures) — never shouty `900`.
- **Tracking**: Signature Apple tight negative letter-spacing (`-0.022em` on display titles, `-0.012em` on body copy).
- **Numerals**: `font-variant-numeric: tabular-nums` on every monetary value, per-person figure, flight time, and temperature.
- **Accessible Root Scale (`html[data-font-scale]`)**:
  - `large` (`大` / `L`, default): `19px`
  - `medium` (`中` / `M`): `16px`
  - `small` (`小` / `S`): `14px`

---

## 4. Component Stylings

- **Sticky Frosted Header (`.site-header`)**: `rgba(255, 255, 255, 0.78)` with `backdrop-filter: saturate(180%) blur(20px)`, `1px solid rgba(0, 0, 0, 0.08)` bottom hairline. iOS segmented pill controls for `大 / 中 / 小` and `中 / EN`.
- **Floating Frosted Bottom Nav (`.mobile-bottom-nav`)**: `rgba(255, 255, 255, 0.82)` + `saturate(180%) blur(20px)`, Action Blue active tab with crisp subtle blue pill highlight.
- **Primary Button**: Full pill (`9999px`), `#0071e3` fill, `#ffffff` text, `400/600` weight, `scale(0.95)` on active press, zero drop shadow.
- **Secondary Pill Button**: Full pill (`9999px`), `#ffffff` fill, `1px solid #0071e3` (or `#d2d2d7`), `#0066cc` or `#1d1d1f` text.
- **Cards**: Pure `#ffffff`, `18px` radius, `1px solid rgba(0, 0, 0, 0.06)` border, zero heavy shadows, zero thick colored top stripes.
- **Dark Titanium Public Fund Hero (`.pool-card`)**: Apple dark surface (`#1d1d1f` with `#272729` inner balance plate), crisp `#ffffff` tabular balance, `#2997ff` Sky Blue progress bar & accent — alternating dark against the `#f5f5f7` light canvas.
- **Inputs**: `#ffffff` surface, `1px solid #d2d2d7`, `11px` radius; focus switches cleanly to `1px solid #0071e3` with subtle `0 0 0 3px rgba(0, 113, 227, 0.16)` Apple focus halo.

---

## 5. Radii & Spacing Scale

- **Radii**: `8px` (compact tags/buttons) · `11px` (inputs & inner tiles) · `18px` (main cards) · `9999px` (CTAs, pills, segmented controls).
- **Spacing**: `4 / 8 / 12 / 17 / 24 / 32 / 48px`.
- **Touch Targets**: Minimum `40–44px` height on all primary actions, nav items, and `✅` completion buttons.
