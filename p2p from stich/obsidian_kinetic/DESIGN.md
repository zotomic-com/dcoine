---
name: Obsidian Kinetic
colors:
  surface: '#0f131d'
  surface-dim: '#0f131d'
  surface-bright: '#353944'
  surface-container-lowest: '#0a0e18'
  surface-container-low: '#171b26'
  surface-container: '#1c1f2a'
  surface-container-high: '#262a35'
  surface-container-highest: '#313540'
  on-surface: '#dfe2f1'
  on-surface-variant: '#bbcabf'
  inverse-surface: '#dfe2f1'
  inverse-on-surface: '#2c303b'
  outline: '#86948a'
  outline-variant: '#3c4a42'
  surface-tint: '#4edea3'
  primary: '#4edea3'
  on-primary: '#003824'
  primary-container: '#10b981'
  on-primary-container: '#00422b'
  inverse-primary: '#006c49'
  secondary: '#4cd7f6'
  on-secondary: '#003640'
  secondary-container: '#03b5d3'
  on-secondary-container: '#00424e'
  tertiary: '#68dba9'
  on-tertiary: '#003825'
  tertiary-container: '#3eb686'
  on-tertiary-container: '#00422c'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#6ffbbe'
  primary-fixed-dim: '#4edea3'
  on-primary-fixed: '#002113'
  on-primary-fixed-variant: '#005236'
  secondary-fixed: '#acedff'
  secondary-fixed-dim: '#4cd7f6'
  on-secondary-fixed: '#001f26'
  on-secondary-fixed-variant: '#004e5c'
  tertiary-fixed: '#85f8c4'
  tertiary-fixed-dim: '#68dba9'
  on-tertiary-fixed: '#002114'
  on-tertiary-fixed-variant: '#005137'
  background: '#0f131d'
  on-background: '#dfe2f1'
  surface-variant: '#313540'
typography:
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
  headline-xl-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 30px
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 10px
    fontWeight: '600'
    lineHeight: 14px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-mobile: 0.75rem
  margin: 1.25rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system defines a premium, hyper-focused Web3 mobile-first experience centered around digital mining, yield generation, and decentralized asset tracking. The aesthetic balances the security and depth of dark obsidian surfaces with the dynamic kinetic energy of high-voltage neon accents, evoking computational speed, trust, and technological refinement.

Key visual pillars:
- **Atmospheric Depth:** Deep-space dark canvas utilizing semi-translucent obsidian layers to ground rich numerical data without visual fatigue.
- **Luminescent Telemetry:** Neon emerald accents communicate growth, active node generation, and successful transactions, contrasted with crystalline cyan for network telemetry and staking states.
- **Glassmorphic Precision:** Multi-stop linear border gradients, ultra-fine 1px edge boundaries, and subtle radial back-glows to indicate system state without cluttering high-density data.
- **Tactile PWA Ergonomics:** Component heights and interaction areas calibrated for thumb-reach usability, swipe affordances, and zero-latency haptic feel.

## Colors

The system operates strictly in a deep dark space palette, optimized for OLED efficiency and high dynamic contrast in Web3 interfaces.

### Role Assignments
- **Background Canvas (`#0B0F19`):** Foundational backdrop absorbing excess glare and providing absolute contrast.
- **Surface Elevation 1 (`#131B2E`):** Standard container background for balance panels, transaction sheets, and persistent modules.
- **Surface Elevation 2 (`#1B2540`):** Interactive inputs, nested data chips, and segmented controls.
- **Borders & Separators (`#1E293B`):** Low-contrast architectural gridlines and standard division rules.
- **Primary Accent (`#10B981`):** Active mining loops, CTA confirmations, positive yields, and network stability.
- **Primary Dark Variant (`#059669`):** Tap down states, radial glow anchors, and secondary progress indicators.
- **Secondary Highlight (`#06B6D4`):** Secondary utilities, gas fee telemetry, RPC indicators, and token swaps.
- **Text & Foreground:**
  - `Text Primary`: `#F8FAFC` (High emphasis headlines, live counter numbers)
  - `Text Secondary`: `#94A3B8` (Data metadata, passive unit symbols, helper text)
  - `Text Tertiary`: `#64748B` (Inactive states, block timestamps, hash tails)

## Typography

Plus Jakarta Sans powers the entire typographic matrix. Its geometric proportions, wide aperture, and clean terminal cuts preserve extreme legibility at small sizes on OLED mobile screens while remaining modern and high-tech across numerical financial dashboards.

- **Numerics & Dynamic Telemetry:** Token counts, block rewards, and APY percentages use `headline-xl-mobile` or `headline-md` with `font-feature-settings: "tnum" on, "cv05" on` to enforce tabular figures, ensuring value changes do not cause visual horizontal jitter.
- **Capitalization:** Pill tags, mining status badges, and transaction attributes use uppercase styling combined with `letter-spacing: 0.05em` on `label-sm`.
- **Text Hierarchies:** Clear division between balance display (`headline-xl-mobile`), card titles (`headline-sm`), standard body descriptors (`body-md`), and auxiliary data points (`body-sm`).

## Layout & Spacing

A strictly mobile-first responsive architecture designed primarily for progressive web apps (PWAs) running on handheld viewports (360px–428px), with responsive fluid expansion up to tablet and desktop screens.

### Grid & Canvas Structure
- **Mobile Canvas (up to 640px):** Single-column fluid view with `1rem` (`margin-mobile`) outer edge margin and `0.75rem` (`gutter-mobile`) internal component separation.
- **Desktop/Tablet Breakpoint (641px+):** Max layout width pinned at `480px` centered for PWA desktop previews, or scaled to an 8-column layout with `1.25rem` margins and `1rem` gutters for wider administrative dashboards.
- **Safe Area Insets:** Layout roots enforce top notch spacing (`env(safe-area-inset-top)`) and bottom gesture home indicator clearance (`env(safe-area-inset-bottom) + space-md`).

### Rhythms & Gap Rules
- Micro-spacing (`space-xs`, `space-sm`) governs internal pill content, icon-to-label gaps, and key-value pair alignment.
- Component-level spacing (`space-md`, `space-lg`) establishes grouping within wallet cards, action bars, and staking modules.
- Major macro rhythm (`space-xl`) isolates primary sections (e.g., balance hero vs. mining pool controls vs. transaction logs).

## Elevation & Depth

Visual hierarchy is built via layered glassmorphic obsidian planes, light-emitting borders, and neon back-glows instead of heavy, muddy drop shadows.

### Elevation Levels
- **Level 0 (Canvas Base):** Solid `#0B0F19`. Non-interactive backdrop.
- **Level 1 (Structural Cards & Modules):** Background `#131B2E` with `rgba(19, 27, 46, 0.75)` backdrop blur (`12px`), framed by a 1px solid border of `#1E293B`.
- **Level 2 (Active/Floating Interactive Units):** Background `#1B2540` at `rgba(27, 37, 64, 0.85)` with a 1px subtle gradient border shifting from `rgba(16, 185, 129, 0.4)` to `rgba(30, 41, 59, 0.4)`. 
- **Level 3 (Modals, Overlays & Sticky Nav):** Background `rgba(11, 15, 25, 0.92)` with `20px` backdrop filter blur and an upper edge highlight border (`rgba(255, 255, 255, 0.08)`).

### Luminescent Accents
Active mining nodes and key primary triggers feature a soft ambient glow:
`box-shadow: 0 0 24px -4px rgba(16, 185, 129, 0.35)`.
Critical network states (syncing, connecting) swap the tint to cyan:
`box-shadow: 0 0 24px -4px rgba(6, 182, 212, 0.35)`.

## Shapes

The geometric signature uses a rounded baseline across primary components, shifting dynamically to full pill curves for dynamic tags, action chips, and circular touch anchors.

- **Base Cards & Surfaces (`rounded` - 8px / 0.5rem):** Modest corner curve maintaining structural integrity and high space efficiency for data-dense tables.
- **Interactive Action Containers (`rounded-lg` - 16px / 1rem):** Primary transaction cards, wallet sheets, and modal frames.
- **Pill System (`rounded-full`):** Filter tags, status pills, network badges, and floating bottom navigation tabs.
- **Thumb Targets:** Touch triggers strictly enforce minimum touch dimensions of `48px` x `48px` regardless of their visual padding to guarantee ergonomic single-hand usage.

## Components

### Buttons
- **Primary Mining/Action Button:** Full-width mobile CTA, `52px` height, `rounded-xl`. Solid `#10B981` fill with `#0B0F19` bold typography. Active state scales to `0.98` with an intense inner glow (`box-shadow: 0 0 16px rgba(16, 185, 129, 0.6)`).
- **Secondary Utility Button:** `48px` height, `#131B2E` background, 1px border `#1E293B`, `#F8FAFC` text. Hover/focus activates border illumination in `#06B6D4`.
- **Ghost/Icon Button:** `44px` circular or rounded square target, transparent background, `#94A3B8` icon color transitioning to `#10B981` on active press.

### Chips & Pill Tags
- **Network & Hashrate Pills:** Fully rounded (`rounded-full`), height `24px` to `28px`, horizontal padding `12px`.
- **Status Variants:**
  - *Active Mining:* Background `rgba(16, 185, 129, 0.12)`, border `rgba(16, 185, 129, 0.3)`, text `#10B981` with an animated 6px pulsing emerald dot.
  - *Node Synced:* Background `rgba(6, 182, 212, 0.12)`, border `rgba(6, 182, 212, 0.3)`, text `#06B6D4`.

### Cards
- **Glass Mining Card:** 16px internal padding, `#131B2E` with `backdrop-filter: blur(12px)`. Enclosed by a 1px border `#1E293B`. Top-right badge slot for dynamic token rates.
- **Hero Balance Card:** Emphasized card with an integrated upper-right radial gradient glow (`radial-gradient(circle at top right, rgba(16, 185, 129, 0.15), transparent 70%)`).

### Input Fields
- **Token Swap / Transfer Field:** `56px` minimum height, background `#0B0F19`, 1px border `#1E293B`, `rounded-lg`. Placeholder text in `#64748B`. Active focus transitions border to `#10B981` with zero outline offset. Integrated right-aligned token suffix chip (e.g., "DC") styled as a mini-pill.

### Lists & Activity Feeds
- **Transaction Item:** Clean horizontal flex rows, height `64px`, border-bottom 1px solid `rgba(30, 41, 59, 0.5)`. Left icon container (40px square, `rounded-lg`, `#131B2E` fill), center title/timestamp stack, and right-aligned amount counter (green for incoming/mined, white for outbound transfers).

### Checkboxes & Switches
- **Toggle Switch (Mining Node Power):** Track dimension `48px` width x `28px` height, `rounded-full`, track color `#1E293B` when inactive, `#10B981` when active. Thumb circle is `22px` pure white (`#FFFFFF`) with a smooth 200ms cubic bezier translation.
- **Checkbox:** `20px` x `20px`, `rounded-md`, border `1.5px` solid `#1E293B`. Checked state renders `#10B981` fill with an obsidian checkmark icon.

### Navigation (PWA Fixed Dock)
- **Floating Bottom App Dock:** Fixed bottom navigation positioned `12px` above bottom viewport edge with horizontal margin `16px`. Capsule shell (`rounded-full`), height `64px`, glass background `rgba(19, 27, 46, 0.88)` with `16px` blur and 1px border `rgba(255, 255, 255, 0.08)`. Contains 4 to 5 icon touch anchors with active glowing emerald indicators underneath selected tabs.