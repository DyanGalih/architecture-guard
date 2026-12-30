# Native Design Craft — Profile Guidance

Advisory creative guidance for enhanced Design Guard (`design.enhanced: true`).
Profiles are **advisory defaults, never mandatory design templates**. Safety, constitution rules, approved scope, persisted config, and discovered project patterns always take precedence over profile preferences.

For non-UI work, record **Not applicable** and do not load this file.

---

## `professional-portfolio`

- **Focus**: Credibility, personal identity, editorial composition, strong typography, intentional portrait and media integration, concise biography, clear experience presentation, engineering principles, case-study storytelling, and meaningful project demonstrations.
- **Motion posture**: Purposeful and refined (subtle entrance, focus, hover, or narrative cues only where they clarify identity or content).
- **Avoid**: Generic developer-portfolio templates, exaggerated claims, decorative gimmicks, and repetitive card grids for every section.

## `enterprise-application`

- **Focus**: Workflow efficiency, scannable information density, data readability, navigation clarity, dependable forms and validation, usable tables and filters, operational dashboards, clear state communication, predictable interactions, and keyboard accessibility.
- **Motion posture**: Restrained; generally avoid distracting continuous or decorative animations—especially in financial, accounting, administrative, and operational contexts.
- **Avoid**: Trading productivity or clarity for visual novelty, oversized hero chrome inside working views, or hidden primary actions.

## `marketing-website`

- **Focus**: Clear value proposition above the fold, visual storytelling, product differentiation, strong hero composition, purposeful media integration, credibility and trust cues, conversion-oriented hierarchy, and focused calls to action.
- **Motion posture**: Cohesive choreography supporting narrative pacing without delaying readability or interaction.
- **Avoid**: Fabricated testimonials, invented social proof, unverified customer counts, or unsupported product claims.

## `mobile-first-application`

- **Focus**: Touch-first interaction, responsive layout, thumb-friendly navigation, platform-appropriate patterns, gesture discoverability, progressive disclosure, responsive loading/feedback states, lightweight transitions, accessibility, and constrained-device performance.
- **Motion posture**: Lightweight and responsive; avoid heavy parallax or long entrances that slow task completion.
- **Note**: Do not assume mobile-first web apps and native mobile applications share identical navigation, gesture, or safe-area conventions.

## `ecommerce`

- **Focus**: Product discovery, clear product imagery, intuitive category organization, fast search and filtering, readable product detail hierarchy, unambiguous price and availability, smooth cart/checkout flows, and accessible product media.
- **Motion posture**: Subtle feedback for selection, cart updates, and gallery transitions; evaluate interactive product demos only where they add clear buyer value.
- **Avoid**: Obscured pricing, misleading stock cues, distracting popups, or heavy media blocking product comprehension.

## `immersive-experience`

- **Focus**: Narrative progression, cinematic composition, progressive media, meaningful signature visuals, progressive enhancement, clear static alternatives, and device-capability awareness.
- **Motion posture**: Expressive when explicitly in approved scope, while preserving normal scrolling, navigation, readability, and `prefers-reduced-motion` alternatives.
- **Avoid**: Mandatory WebGL/3D dependencies, scroll hijacking, or unusable static fallbacks.

## `custom` (and Unknown Safe Profile Identifiers)

- Safe custom profile identifiers continue using existing validation (`cli/repositories.ts`) with no extra configuration required.
- Use discovered project conventions, existing design tokens, and explicitly approved creative requirements as the primary guide.
- Apply neutral defaults from `design-craft/core`: clear hierarchy, appropriate density, accessible contrast, honest media, and restrained motion unless the approved brief requests otherwise.
