# Phuket Dashboard: deliberate choices

These win over any generic design rule or scanner. Everything not listed here follows
the Non-Slop defaults in `../.non-slop/AGENTS.md`.

## Type

- **Source Sans 3** for the interface, **IBM Plex Sans Thai** for Thai (non-looped),
  **IBM Plex Mono** for figures and clocks.
- Four sizes on the war room: 11, 13, 16 and 20 px. Body text starts at 13 px. 11 px is
  for labels, sources and times.
- The showcase headline is 28 px on a phone and 40 px on a desktop. That page is read, not
  scanned, and needs one clear starting point.
- Sentence case. No tracked capitals.

## Colour

- Light: ground `#efede5`, ink `#111111`, teal `#0f6f88`. Dark: ground `#0d1117`, ink
  `#e6edf3`, blue `#58a6ff`. All of them are CSS variables in `src/app/globals.css`.
- Red means intervene, amber means watch, teal or green means steady. Colour is never used
  only to decorate.

## Kept on purpose

- **Translucent, blurred panels over the map.** The map must stay visible under them. This
  is the only place blur is allowed.
- **The Location Scout walkthrough** (`/walkthrough`) is drawn as a manga: halftone dots,
  hard offset shadows, sound-effect labels in bright colours, monospaced type. None of that
  belongs on any other page.
- **The Slope Story**, the split map at 3000 px and wider, and the corridor buttons inside
  the map panel.
- **Square corners and no drop shadows** everywhere except the manga page's hard offsets.

## Data on screen

- A live view shows a measured value with its source, or "n/a". It never shows a stand-in.
- Zero means measured zero. A feed that is down is not zero.
- Modelled numbers appear only in the three named drills and are labelled as modelled.
- Place pins come from a named source. A place that cannot be found has no pin.
