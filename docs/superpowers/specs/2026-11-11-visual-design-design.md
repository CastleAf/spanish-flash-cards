# Visual Design: "Pizarra viva"

> Status: **Approved direction, spec under review** · 2026-11-11
> Mockups: https://claude.ai/artifact/WRE2azvjqiRWwbwJjYfbhG (row **G · Pizarra viva**; rows A–F are rejected explorations)
> Implements: `PLAN.md` §7 Phase 0 "Design" bullet. Applies to every screen built from Phase 2 on.

## 1. Intent

What the user asked for, in their words: calm and focused, chill with smooth transitions, not too serious and not childish, "an apartment where you can see an architect planned it": aesthetic and professional. Later rounds added: a compact card, generous rounding, a coloured header bubble with the card below it, muted colour with "no colour explosion", nothing green, and a little more life than the flattest version.

How the design meets it:
- **One system everywhere:** one typeface, one spacing scale, one radius family, a three-colour palette (slate blue, apricot, near-white) used in few places.
- **Colour is rationed:** the header bubble and the primary button carry the blue; apricot appears only as small accents (progress fill, level chip, "Learning", streak). Everything else is white or near-white.
- **Life comes from depth, not colour:** soft, blue-tinted shadows lift the card, buttons and chips.
- **Motion feels physical:** cards flip and fly off with weight, never bounce, and go still under reduced motion.

## 2. Design tokens

Tokens are CSS custom properties, exposed to Tailwind v4 via `@theme`. Names are semantic; components never use raw hex.

### 2.1 Colour

| Token | Light | Dark | Used for |
|---|---|---|---|
| `bg` | `#F5F6F8` | `#11141B` | page background |
| `surface` | `#FFFFFF` | `#1A1F2A` | card, buttons, chips, panels, tab bar |
| `ink` | `#1C2233` | `#E9EDF5` | primary text |
| `muted` | `#5B6375` | `#A2AABB` | secondary text, article, captions |
| `line` | `#E2E6EE` | `#2A3142` | dividers, outlines |
| `header` | `#3D5C93` | `#2B3E63` | header bubble |
| `header-text` | `#FFFFFF` | `#FFFFFF` | text and icons on the header |
| `header-muted` | `#DCE4F2` | `#C9D3E6` | secondary text on the header |
| `header-track` | `rgba(255,255,255,.22)` | `rgba(255,255,255,.18)` | progress-bar track on the header |
| `primary` | `#34507F` | `#A9BCEB` | primary button, active tab, primary text accents |
| `on-primary` | `#FFFFFF` | `#11141B` | text on `primary` |
| `primary-soft` | `#E9EEF7` | `#222B3D` | speaker button, example panel, "Known" pill, active tab |
| `accent` | `#F0A07A` | `#F0A07A` | progress fill, streak tiles (fills only, never text on white) |
| `on-accent` | `#3A1A0C` | `#3A1A0C` | text on `accent` |
| `accent-soft` | `#FDEBE2` | `#3A2A22` | level chip, "Learning" pill |
| `accent-deep` | `#A4532F` | `#F5B898` | text in apricot ("Forgot", level chip, "Learning") |

**Contrast rule:** every text/background pair above meets WCAG AA (≥ 4.5:1; ≥ 3:1 for the `accent` progress fill against `header`, a non-text UI element). This is enforced by a unit test over the token table, so a future colour tweak can't silently break it. Pairs under test:

| Text | On | Light ≈ | Dark ≈ |
|---|---|---|---|
| `ink` | `bg`, `surface` | 15:1 | 14:1 |
| `muted` | `bg`, `surface` | 5.6:1 | 8:1 |
| `header-text` | `header` | 6.7:1 | 10:1 |
| `header-muted` | `header` | 5.2:1 | 7.5:1 |
| `on-primary` | `primary` | 8:1 | 10:1 |
| `primary` | `primary-soft`, `surface` | 6.9:1 | 7:1 |
| `accent-deep` | `accent-soft`, `surface` | 4.7:1 | 8:1 |
| `on-accent` | `accent` | 7:1 | 7:1 |
| `accent` (UI) | `header` | 3.4:1 | 5:1 |

### 2.2 Typography

- **Typeface:** Manrope (weights 400–800), **self-hosted** as a variable woff2 with the Latin and Latin-Extended subsets (á é í ó ú ü ñ ¿ ¡), precached by the service worker so it works offline (N1). No Google Fonts request at runtime. Fallback: `system-ui, sans-serif`.
- **Scale** (px / weight / letter-spacing):

| Role | Size | Weight | Tracking |
|---|---|---|---|
| Card word (Spanish lemma) | 48 | 800 | −0.03em |
| Card translation | 36 | 800 | −0.02em |
| Screen title in header ("Daily review", "Done for today") | 24 (done screen: 32) | 800 | −0.02em |
| List title ("Words") | 28 | 800 | −0.02em |
| Stat number | 30 | 800 | −0.02em |
| Article on card front | 20 | 500 | 0 |
| Example sentence (ES) | 17 | 600 | 0 |
| Body / list word | 17 | 700 | −0.01em |
| Buttons | 15–16 | 700 | 0 |
| Secondary / captions | 13–14 | 600 | 0 |

- Spanish text always carries `lang="es"`.

### 2.3 Spacing, radius, size

- **Spacing:** 4 px base. Page gutter 24 px (list panel and tab bar: 16 px). Card padding 22 px.
- **Radius:**

| Element | Radius |
|---|---|
| Header bubble (bottom corners only) | 32 |
| Card | 28 |
| Stats panel / list panel top | 26 / 24 |
| Streak panel, tab bar | 22 / 26 (tab item 20) |
| Buttons, search field, example panel | 18 |
| Chips, pills, level badge | fully round (height ÷ 2) |
| Streak day tile | 11 |

- **Touch targets:** ≥ 44 × 44 px; grade buttons 58 px tall.

### 2.4 Shadows

| Token | Tailwind utility | Light | Dark | Used on |
|---|---|---|---|---|
| `shadow-header` | `shadow-bubble` | `0 12px 28px -24px rgba(37,60,110,.35)` | none | header bubble |
| `shadow-card` | `shadow-card` | `0 1px 0 rgba(28,34,51,.04), 0 22px 44px -28px rgba(37,60,110,.30)` | `0 22px 44px -28px rgba(0,0,0,.5)` | flashcard, stats panel |
| `shadow-button` | `shadow-button` | `0 1px 0 rgba(28,34,51,.05), 0 8px 18px -12px rgba(37,60,110,.20)` | `0 8px 18px -12px rgba(0,0,0,.4)` | secondary buttons, streak panel |
| `shadow-raised` | `shadow-raised` | `0 1px 0 rgba(28,34,51,.04), 0 10px 24px -18px rgba(37,60,110,.24)` | `0 10px 24px -18px rgba(0,0,0,.45)` | search field, list panel |
| `shadow-chip` | `shadow-chip` | `0 1px 0 rgba(28,34,51,.05), 0 4px 10px -8px rgba(37,60,110,.18)` | `0 4px 10px -8px rgba(0,0,0,.4)` | unselected filter chips |
| `shadow-primary` | `shadow-cta` | `0 10px 20px -12px rgba(52,80,127,.45)` | `0 10px 20px -12px rgba(120,150,220,.28)` | primary button, selected chip |
| `shadow-nav` | `shadow-nav` | `0 12px 30px -14px rgba(37,60,110,.27)` | `0 12px 30px -14px rgba(0,0,0,.55)` | floating tab bar |

**In code, always use the "Tailwind utility" column.** The token names in this spec (§3 included) are design names. As class names, `shadow-header` and `shadow-primary` would only set a shadow *colour* (Tailwind generates `shadow-<colour>` for every colour token), so the element silently gets no shadow.

Secondary buttons and chips use a shadow **instead of** a border.

## 3. Screens

All measurements are for the 390 × 844 reference viewport; the layout is fluid in width and respects iOS safe areas (`env(safe-area-inset-*)`).

### 3.1 Review card (daily session)

- **Header bubble** (`header`, height 176 + top safe area, bottom corners 32, `shadow-header`):
  - Row 1: back (end session) icon button left, undo icon button right, both 44 px, `header-text`.
  - Row 2: "Daily review" (24/800) left, "12 of 30" (14/700, `header-muted`) right, baseline-aligned.
  - Row 3: progress bar, 6 px tall, round; track `header-track`, fill `accent`, width animates 500 ms.
- **Card:** full width minus 24 px gutters, **vertically centred on the screen** (not attached to the header; there is clear background between them). Height ~~`clamp(360px, 51dvh, 460px)`~~, replaced in Phase 2b: **`clamp(300px, available space, 460px)`**, centred between the header bubble and the bottom-anchored grade row (460 px at 390 × 844; see *Short screens* below). `surface`, radius 28, `shadow-card`.
  - **Front:** top row: level chip (`accent-soft` / `accent-deep`) left, speaker button (44 px circle, `primary-soft` / `primary`) right. Centre: article (20/500 `muted`) above the lemma (48/800). Bottom: "Tap to reveal" (13/600 `muted`).
  - **Back:** "el perro · noun, masculine" (14/600 `muted`), translation (36/800), example panel (`primary-soft`, radius 18, padding 16: Spanish 17/600, English 14 `muted`), bottom row: level chip + topic chip (outline `line`, `muted`).
  - **Short screens (Phase 2b):** the card height is `clamp(300px, available space, 460px)`, centred between the header bubble and the bottom-anchored grade row, with no page scroll at 375×667 and larger. The back face always fits (it never scrolls, because a scroll container cancels touch swipes): on short cards the back-face type and spacing scale with the card height, and the translation goes down to 22 px (36 px on full-size cards). Long translation and example lines are clamped to 3 lines. On cards 360 px tall or shorter, the back face's level and topic chips are hidden (the level chip remains on the front).
  - **No icons on cards** (`PLAN.md` §2.9 backlog).
- **Grade row** (bottom, 30 px + bottom safe area from the edge): three equal buttons, 58 px, radius 18, gap 10:
  - **Forgot** (← icon): `surface`, text `accent-deep`, `shadow-button`.
  - **Knew it** (→ icon): `primary` / `on-primary`, `shadow-primary`.
  - **Easy** (↑ icon): `surface`, text `primary`, `shadow-button`.
  - Caption below: "Swipe left, right or up. No need to flip first." (13 `muted`).
  - After **Forgot on the front**, the row is replaced by one primary **Next card** button and the caption "Marked as forgotten. It comes back later today."

### 3.2 Word list

- **Header bubble** (height 182 + top safe area) **encloses the search field**:
  - "Words" (28/800) left, "312 of 1,000 known" (14/700 `header-muted`) right.
  - Search field 52 px, `surface`, radius 18, `shadow-raised`, search icon in `primary`, sitting inside the bubble with ~29 px of header colour below it.
- **Second chip row** (topics, 32 px chips, small text) and a **Level ▾** chip at the end of the status row (a native select behind a chip; shows the level when set, in the selected style).
- **Leech tag:** an outlined `accent-deep` "Leech" tag beside the status pill.
- **Filter chips** below the bubble (16 px gap): 36 px, fully round. Selected: `primary` / `on-primary` + `shadow-primary`; others: `surface` + `shadow-chip`. The row **scrolls horizontally with no visible scrollbar**.
- **List panel:** `surface`, top corners 24, `shadow-raised`, 16 px side margin. Rows 60 px: article (`muted`, 500) + lemma (17/700), English gloss (13 `muted`) below; status pill right:
  - Known: `primary-soft` / `primary`.
  - Learning: `accent-soft` / `accent-deep`.
  - New: transparent with a `line` outline, `muted` text.
- **Tab bar:** docked to the bottom edge, full width (changed from floating on 2026-11-14 after iPhone use): `surface`, a `line` top border, 16 px side padding, the bottom safe area below the tabs. Tabs: Today, Words, Settings. Active tab: `primary-soft` background, `primary` icon and label (800).

### 3.3 Done for today

- **Header bubble** (height 210 + top safe area): date (13/700 `header-muted`), "Done for today" (32/800), "¡Hasta mañana!" (17/700 `header-muted`, `lang="es"`).
- **Stats panel** overlapping the bubble's lower edge: `surface`, radius 26, `shadow-card`, three columns split by `line` dividers: reviewed (number in `primary`), new words (number in `accent-deep`), remembered % (`ink`).
- **Streak panel:** `surface`, radius 22, `shadow-button`: "12-day streak" (15/800) + "18 min today" (13 `muted`); seven day tiles (32 px, radius 11) labelled M–S; completed days `accent` / `on-accent`, others outlined `line` / `muted`.
- Bottom: "Tomorrow: 24 reviews and 10 new words" (14 `muted`), then **Back to today** (primary, `shadow-primary`) and **Keep practicing** (`surface`, text `primary`, `shadow-button`), both 58 px, radius 18.

### 3.4 Screens not yet designed

Today and the placement sort are designed in the mockups (`G-Today`, `G-Placement`). Until Phases 3 and 4, Done drops the streak panel and Keep practicing (`G-Done2b`).

Designed in 2c: the word list with its second chip row (`G-List2c`), the word detail (`G-WordDetail`), Settings (`G-Settings`) and the install banner and sheet (`G-Install`).

Practice modes, stats and grammar are designed later **from these tokens and components**, without new colours, radii or shadows unless this spec is amended.

## 4. Interaction and motion

| Interaction | Behaviour |
|---|---|
| Flip | Tap **anywhere on the card** flips it, either way. `rotateY` 180°, **640 ms `cubic-bezier(.22,.8,.24,1)`**, perspective 1600 px. Buttons on the card (speaker) keep their own action. |
| Grade from either side | Swipe or button works on front or back (`PLAN.md` F3). |
| Knew it / Easy | Card exits **right** (`translateX(125%) rotate(9deg)`) or **up** (`translateY(-110%)`), fading out, **330 ms `cubic-bezier(.5,0,.75,0)`**. |
| Forgot | From the front: grade recorded, card flips to the back, **Next card** replaces the grade row; Next card (or any swipe) exits **left** (`translateX(-125%) rotate(-9deg)`). From the back: exits left immediately. |
| Next card enters | From `translateY(18px) scale(.95)`, opacity 0 → rest, **460 ms `cubic-bezier(.2,.8,.2,1)`**. Content swaps while the old card is off-screen, so the next answer is never visible. |
| Swipe gesture | Card follows the finger with a slight rotation (≤ 9° at the commit point). Commit right/left when horizontal travel > 30% of card width or flick velocity > 0.5 px/ms; commit up when vertical travel > 25% of card height upward; otherwise spring back over 300 ms. Initial values, to be tuned on the iPhone in Phase 2. |
| Press feedback | Buttons scale to 0.96 on press, 160 ms. |
| Reduced motion | `prefers-reduced-motion: reduce` removes all transitions: flips and card changes are instant (no fades, no flight). |

## 5. Themes

- Light and dark token sets as in §2; the theme setting (`PLAN.md` F29) offers light, dark and system (default **system**).
- The theme is applied before first paint (no flash of the wrong theme on launch).
- The PWA `theme_color` follows `header`; the placeholder orange app icon from Phase 0 is redrawn in these colours (slate-blue background, white card shape).

## 6. Accessibility

- Contrast as in §2.1, enforced by a test.
- Every swipe has a button; every icon-only button has an `aria-label`; the card's tap target is a real `<button>` labelled "Reveal the answer" / "Show the Spanish side".
- Text sizes respect the minimums above; nothing below 12 px.
- Status pills carry a text label, never colour alone.

## 7. Out of scope

- Icons on cards (backlog).
- Marketing/landing-page visuals (Phase 7).
- Illustrations, mascots, confetti, sound effects.
