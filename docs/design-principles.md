# Sooty Earth — UI Design Principles

## Design philosophy

Sooty Earth should be useful. Thereafter comes calm, intuitive, consistent, beautiful and scientifically trustworthy.

The map is queen. Everything else serves her. Still, the purpose of the queen ant and workers is to raise capable alates to leave the nest, and build inspired worlds. The user interface and data serve the map and the map serves the users so that they can go and change the world.

Simplicity trumps complexity, consistency beats novelty, and clarity bests cleverness.

**Objective:** Make complex environmental information effortless and enjoyable to explore, without compromising scientific accuracy.

## Core principles

### 1. The map is queen

- Maximise usable map space.
- Keep controls and panels compact, unobtrusive, and out of the way of important geographic features.
- Preserve geographic context throughout exploration.

### 2. The users are precious

- Respect users' time, attention, and effort. Minimise unnecessary clicks, decisions, and interruptions.
- Give immediate, clear feedback when actions succeed, fail, or are loading.
- Make mistakes easy to undo and destructive actions difficult to perform accidentally.

### 3. Borrow from the established

- Prefer familiar, proven interaction patterns from applications such as Google Maps and Airbnb over inventing new ones.
- Reuse existing components and maintain consistent behaviour, terminology, and styling throughout Sooty Earth.

### 4. Don't stir the hive — spatial stability

- Primary navigation, map controls, and timeline controls must remain in predictable positions.
- Opening or closing panels must not shift unrelated controls or rearrange the interface.
- Different screen sizes may require different layouts, but each layout must remain internally consistent.

### 5. Don't make me think — intuitive

- Controls should be self-explanatory, with clear labels and recognisable icons.
- Make current selections and available actions obvious.
- Essential features should be discoverable without instructions or tutorials.

### 6. Don't surprise me — predictable

- Actions should have predictable outcomes without unexpected side effects.
- Preserve map position, zoom, selected year, active layers, and other user choices when opening or closing panels.
- Never reset selections or pan or zoom the map unexpectedly.

### 7. Show less, reveal more — progressive disclosure

- Show essential information and frequently used controls by default.
- Reveal advanced options and secondary information only when needed.
- Avoid permanent interface elements for infrequently used features.

### 8. Scientific clarity before visual elegance

- Never simplify a visualisation in ways that misrepresent the data.
- Clearly distinguish observed, estimated, carried-forward, and unavailable data. Missing data must never appear as zero.
- Make observation dates, units, and data limitations understandable and discoverable.

### 9. Accessibility by default

- Aim for WCAG 2.2 AA.
- Support keyboard and touch interactions, visible focus, and adequate contrast.
- Never rely solely on colour or hover to convey information.
- Respect reduced-motion preferences.

### 10. YAGNI (You Ain't Gonna Need It)

- Don't build features or introduce complexity until they are needed. Always prefer the simplest effective solution.

### 11. Indispensable items

- Every item on the map must serve a function today. Don't have buttons that show "coming soon", as they serve no purpose.
- Reduce redundancy: each feature or functionality should have only one place from where to access it.

## Implementation rules

**Before making UI changes:**

1. Inspect existing components and interaction patterns.
2. Identify what must remain unchanged.
3. Choose the simplest solution, reusing existing components wherever possible.

**After making UI changes:**

1. Test with panels open and closed, different screen sizes, and multiple active layers.
2. Verify that controls remain stable and user context is preserved.
3. Check loading, error, empty-data, keyboard, and touch states.
4. Remove unnecessary complexity introduced by the change.
