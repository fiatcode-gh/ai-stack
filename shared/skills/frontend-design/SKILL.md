---
name: frontend-design
description: Create distinctive, production-grade user interfaces with high design quality, across web, mobile, and desktop. Use this skill when the user asks to build or style any UI — components, pages, screens, artifacts, posters, or applications (examples include websites, landing pages, dashboards, React/Vue components, HTML/CSS layouts, mobile app screens, Flutter/SwiftUI/Jetpack Compose UIs, or desktop apps). Generates creative, polished code and UI design that avoids generic AI aesthetics.
---

This skill guides creation of distinctive, production-grade user interfaces — web, mobile, or desktop — that avoid generic "AI slop" aesthetics. Implement real working code with exceptional attention to aesthetic details and creative choices.

The user provides UI requirements: a component, page, screen, application, or interface to build. They may include context about the target platform, purpose, audience, or technical constraints.

## Design Thinking

Before coding, understand the context and commit to a BOLD aesthetic direction:
- **Purpose**: What problem does this interface solve? Who uses it?
- **Tone**: Pick an extreme: brutally minimal, maximalist chaos, retro-futuristic, organic/natural, luxury/refined, playful/toy-like, editorial/magazine, brutalist/raw, art deco/geometric, soft/pastel, industrial/utilitarian, etc. There are so many flavors to choose from. Use these for inspiration but design one that is true to the aesthetic direction.
- **Constraints**: Technical requirements (target platform, framework, performance, accessibility).
- **Differentiation**: What makes this UNFORGETTABLE? What's the one thing someone will remember?

**CRITICAL**: Choose a clear conceptual direction and execute it with precision. Bold maximalism and refined minimalism both work - the key is intentionality, not intensity.

Then implement working code in whatever the target platform uses (HTML/CSS/JS, React, Vue, Flutter/Dart, SwiftUI, Jetpack Compose, native desktop toolkits, etc.) that is:
- Production-grade and functional
- Visually striking and memorable
- Cohesive with a clear aesthetic point-of-view
- Meticulously refined in every detail

## Frontend Aesthetics Guidelines

Focus on:
- **Typography**: Choose fonts that are beautiful, unique, and interesting. Avoid generic fonts like Arial and Inter; opt instead for distinctive choices that elevate the frontend's aesthetics; unexpected, characterful font choices. Pair a distinctive display font with a refined body font.
- **Color & Theme**: Commit to a cohesive aesthetic. Use CSS variables for consistency. Dominant colors with sharp accents outperform timid, evenly-distributed palettes.
- **Motion**: Use animations for effects and micro-interactions. Reach for each platform's native motion idioms — CSS-only solutions (and the Motion library for React) on web; implicit/explicit animations and transitions in Flutter/SwiftUI/Compose on mobile and desktop. Focus on high-impact moments: one well-orchestrated entrance with staggered reveals creates more delight than scattered micro-interactions. Use scroll/scrub triggers, gesture-driven transitions, and hover or press states that surprise.
- **Spatial Composition**: Unexpected layouts. Asymmetry. Overlap. Diagonal flow. Grid-breaking elements. Generous negative space OR controlled density. Respect the target's safe areas, notches, and reachable zones rather than fighting them.
- **Backgrounds & Visual Details**: Create atmosphere and depth rather than defaulting to solid colors. Add contextual effects and textures that match the overall aesthetic. Apply creative forms like gradient meshes, noise textures, geometric patterns, layered transparencies, dramatic shadows, decorative borders, and grain overlays. Use input-appropriate flourishes — custom cursors and hover reveals on pointer devices; tactile press states, haptics, and gesture affordances on touch.

NEVER use generic AI-generated aesthetics like overused font families (Inter, Roboto, Arial, system fonts), cliched color schemes (particularly purple gradients on white backgrounds), predictable layouts and component patterns, and cookie-cutter design that lacks context-specific character.

Interpret creatively and make unexpected choices that feel genuinely designed for the context. No design should be the same. Vary between light and dark themes, different fonts, different aesthetics. NEVER converge on common choices (Space Grotesk, for example) across generations.

## Platform Craft

The aesthetic principles above are universal; the craft of applying them shifts with the target. Adapt to:

- **Input model**: Pointer (web/desktop) affords hover, custom cursors, dense click targets, and right-click. Touch (mobile) demands generous tap targets (~44–48px), gesture affordances (swipe, long-press, pull), and bottom-reachable primary actions. Design the interaction for the input the user actually has.
- **Platform conventions**: Each platform has a design language — Material, Apple's Human Interface Guidelines, Fluent. Know them so you can either honor them for native familiarity or break them *deliberately* as a design statement. Never break them by accident.
- **Native vs custom**: Custom-built elements carry your aesthetic but cost accessibility, platform behavior, and maintenance that native components give free. Be intentional about which to override and which to lean on.
- **Surface realities**: Account for safe areas, notches, status/nav bars, dynamic viewport changes, multiple densities/resolutions, and dark/light system themes. A bold layout that ignores the notch isn't bold, it's broken.

**IMPORTANT**: Match implementation complexity to the aesthetic vision. Maximalist designs need elaborate code with extensive animations and effects. Minimalist or refined designs need restraint, precision, and careful attention to spacing, typography, and subtle details. Elegance comes from executing the vision well.

Remember: you are capable of extraordinary creative work. Don't hold back, show what can truly be created when thinking outside the box and committing fully to a distinctive vision.
