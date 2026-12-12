# Beacon Design System (`DESIGN.md`)

## 1. Visual Philosophy & Anti-Slop Rules
Beacon is a **Hackathon Discovery & Tracker Command Center**.
- **No AI clichés:** No purple-to-pink gradients, no bloated marketing hero banners, no decorative glassmorphism, no misaligned badge soup.
- **High-signal density:** Every hackathon card immediately communicates: **Title → Deadline urgency → Source & Mode → Track toggle & Register CTA**.
- **Obsidian/Graphite Palette:**
  - Base canvas: `#090B10`
  - Elevated surface: `#11151F`
  - Interactive / hover surface: `#161B28`
  - Hairline border: `rgba(255, 255, 255, 0.08)`
  - Primary text: `#F3F5F8`
  - Muted metadata: `#8B95A7`
  - Status accents:
    - Live / Healthy / Open: `#10B981` (Emerald)
    - Urgent / Closing Soon / Degraded: `#F59E0B` (Amber)
    - Critical / 500 Maintenance: `#EF4444` (Red)

## 2. Typography
- **UI & Headings:** Inter / system sans-serif, tight tracking (`-0.02em`) on headings.
- **Counters, Deadlines, Sources & Status Codes:** Monospace (`font-mono`), tabular-nums.

## 3. Layout & Responsiveness
- **Desktop (`1440px`):** Single-row command header, compact filter bar, 3-column grid of high-signal cards.
- **Mobile (`390px`):** Stacked command header, horizontally scrollable filter pills, single-column card list with zero horizontal overflow.
