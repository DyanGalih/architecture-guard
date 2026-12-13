# Frontend Layout & UI Palette Constitution — Ant Design (`ant`)

> Scope: **Frontend layout and visual design tokens only.**
> State management, routing, API clients, and business logic belong in `architecture.md` and framework presets, never here.

## 1. Design Token & Color Palette (Ant Design v5 Seed & Map Tokens)

Use semantic design tokens rather than hardcoded hex values in components.

- **Brand / Primary**: `#1677ff` (`colorPrimary`) — primary CTAs, active navigation, focus rings.
- **Semantic Status**:
  - Success: `#52c41a` (`colorSuccess`)
  - Warning: `#faad14` (`colorWarning`)
  - Error: `#ff4d4f` (`colorError`)
  - Info: `#1677ff` (`colorInfo`)
- **Neutral Surface & Text**:
  - Primary text: `rgba(0, 0, 0, 0.88)` (`colorText`)
  - Secondary text: `rgba(0, 0, 0, 0.65)` (`colorTextSecondary`)
  - Tertiary / disabled text: `rgba(0, 0, 0, 0.45)` / `rgba(0, 0, 0, 0.25)`
  - Base background: `#ffffff` (`colorBgContainer`), layout canvas: `#f5f5f5` (`colorBgLayout`)
  - Borders & dividers: `#d9d9d9` (`colorBorder`), `#f0f0f0` (`colorBorderSecondary`)
- **Theming**: Customize via `ConfigProvider` theme tokens (`seed` / `map` / `alias`), not ad-hoc CSS overrides.

## 2. Typography & Scale

- **Font stack**: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif` (monospace: `'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace`).
- **Base & Scale**: `14px` body (`fontSize`), `12px` caption/helper, `16px` subheading, `20px`–`38px` headings (`h5`–`h1`) with `1.5715` base line-height (`lineHeight`).
- **Hierarchy**: One primary `h1` per view; avoid mixing more than 3 font weights (`400`, `500`, `600`).

## 3. Spacing, Radius & Grid Breakpoints

- **8px Base Grid**: Use multiples of `4px` / `8px` (`4`, `8`, `12`, `16`, `24`, `32`, `48`) for padding, margins, and gaps.
- **Border Radius**: `6px` (`borderRadius`) default for inputs/buttons, `8px` (`borderRadiusLG`) for cards/modals, `4px` (`borderRadiusSM`) for tags/badges.
- **24-Column Responsive Grid**:
  - `xs` `< 576px` | `sm` `>= 576px` | `md` `>= 768px` | `lg` `>= 992px` | `xl` `>= 1200px` | `xxl` `>= 1600px`
  - Standard gutters: `16px` (compact) or `24px` (default desktop).

## 4. Layout Shell & Visual Hierarchy

- **Application Shell**: Use consistent `Layout` regions (`Header` `64px` height, collapsible `Sider` `200px`–`256px`, `Content` with `24px` outer padding on `#f5f5f5` canvas, optional `Footer`).
- **Surface Separation**: Place primary page content inside elevated `#ffffff` `Card` / container surfaces rather than floating raw inputs directly on the gray layout canvas.
- **Action Placement**: Primary CTA on the right in modals/forms or top-right of page headers; destructive actions use `danger` styling and require confirmation.

## 5. Accessibility & Layout Guardrails

- Maintain WCAG AA contrast (`>= 4.5:1` for normal text, `>= 3:1` for large text and UI controls) across light and dark algorithms.
- Preserve visible keyboard focus rings (`colorPrimary` outline) on all interactive controls.
- Never rely on color alone to convey status—pair semantic colors with icons or text labels.
