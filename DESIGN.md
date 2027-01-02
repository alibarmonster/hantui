# Design

How the hantui site looks and why. This covers the site's own pages, not the components it ships: those follow the theme of whoever installs them.

## The idea

Hantu means ghost. Stare at a colour, look away, and your eye keeps its opposite for a second: that ghost is an afterimage. The site is built from one pair, a deep green and the pink it leaves behind.

- Green acts in the light theme. Pink acts in the dark theme. Same buttons, same links, the other half of the pair.
- The one decoration is a word with its afterimages (`GhostWord`). It appears in the landing headline and the footer, and the 404 has a moving version. Nowhere else.

## Colour

Tokens live in `src/app/globals.css`.

| Role | Token | Light | Dark |
| --- | --- | --- | --- |
| Whole green regions: hero, search, footer | `--field` | `#00593f` | `#07251a` |
| Actions, links, the current item | `--primary` | `#00593f` | `#ffb0d9` |
| Afterimages, New badge, matched text | `--ghost`, `--highlight` | `#ffb0d9` | `#ffb0d9` |
| Ground behind a preview, one per category | `--plate-1` to `--plate-6` | pale tints | deep tints |

Text is 4.5:1 or better on its ground and control borders are 3:1. Chart colours (`--chart-*`) are separate and validated on their own; leave them alone.

## Type

Host Grotesk for everything, Geist Mono for code only. Headlines are weight 600, tracked between -0.025em and -0.04em, and never above 6rem. Use tabular numerals for counts. Playfair Display is loaded for components that ask for a serif; the site doesn't use it.

## Previews

`FitPreview` lays a demo out at the width it was made for, then scales it to its tile, so a button reads and a hero looks like a page. Each category's width, fit and plate are in the `FIT` table in `src/components/site/fit-preview.tsx`; a component that needs something else goes in `OVERRIDES`. Previews unmount when they leave the screen. Keep that: browsers allow about 16 WebGL contexts.

## Search

The components page is the search screen. One module, `src/lib/search.ts`, answers the page, the palette, the docs sidebar and the 404. Add what people call things to `SYNONYMS`. `FEATURED` sets what the catalog opens on.

## Rules of thumb

- Containers with a fill don't also get a border.
- Controls are pills, tiles are 12px.
- Things used many times a day (palette, navigation, filters) don't animate.
- On touch a preview tile is one link, so a draggable demo can't trap the scroll.
