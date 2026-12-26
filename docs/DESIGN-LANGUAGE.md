# Design language

Shared with Sandhyavandanam. The values come from its `ui-redesign` branch at 5e44c6d (`tokens.css`, `polish.css`, `figure.css`, `motion.css`, `core/figure.ts`, `RitualFigure.tsx`, `PartCard.tsx`). Anything that belongs only to this app is in the last section.

## Colour

**This app has its own colours since December 2026** (the painted folio). Sandhyavandanam's amber set is in its own `tokens.css`. The reasons for each choice are in `docs/research/painted-folio.md`.

Three colours, each with one meaning. Vermilion: press to chant. Yellow: sung, lit or chosen. Conch white: where the focus is.

| Role | Night | Paper |
|---|---|---|
| Page | `#12131C` | `#F3E6C8` |
| Card | `#1D1E2A` | `#FFF9E9` |
| Text | `#FBEED0` | `#24140F` |
| Second text | `#CBBD9C` | `#655240` |
| Rule and button edge | `#8F7F5E` | `#8D7652` |
| Filled action, its lower edge | `#C23A1F`, `#8E2511` | `#B02C15`, `#7C1C0B` |
| Lettering on it | `#FFF6DF` | `#FFF6DF` |
| Sung, lit, chosen | `#F6B62E` | `#7A4A00` |
| Focus | `#FBEED0` | `#24140F` |

Skies, top to horizon:

| Hour | Sky | Hills | Water | Glow |
|---|---|---|---|---|
| Dawn | `#0D1631 #46404E #D9824A #F6B765` | `#5A3A3C` | `#1D3B63` | `#FFC765` |
| Day | `#2F6580 #7FA6AA #E6CF9F` | `#5D7A62` | `#2A628A` | `#FFF1C4` |
| Dusk | `#0B1229 #2C2C44 #B04F30 #EE9250` | `#33262F` | `#182F52` | `#FF9A4D` |
| Night | `#0A1020 #1B2440` | `#141A2E` | `#15294A` | `#FFC765` |

Drawn things: outline `#2A1410`, brass `#E0AB54`, clay lamp `#B9673A`, flame `#FFD77C`, stone `#3A2A22`, cloth `#F4E7CC`, red `#B8452C`, skin `#D98A4E` and `#C27640` for the far arm, hair `#1C1210`, thread `#FFFAF0`.

## Type

- A reading serif carries scripture, titles and place names. The platform face carries controls, labels and numbers.
- Sentence case everywhere. No letter-spaced capitals.
- Nothing the reader needs is smaller than 12px.

## Figures

- Flat colour with a dark outline of about 2.5px. Limbs are thick strokes with an outline stroke beneath.
- Draw a gesture only when the edition's own instructions describe it. If the words leave it open, draw nothing.
- A gesture plays two or three times, then rests on the pose that shows it best. It is still from the start in japa and with reduced motion.

### The sacred thread

- It sits on the figure's own **left shoulder** and ends at the **right hip**, under the right arm.
- The side-view figure faces the viewer's right, so its right side is nearest. The thread starts at the front of the neck (134, 190) and comes down and back to the near hip (101, 262).
- For a figure facing the viewer, its left shoulder is on the viewer's right.
- **Never mirror** a drawing, painting or photograph that shows a person. Mirroring moves the thread to the wrong shoulder.
- Check every new picture at full size before using it.

## Scenes

- One place: a river with low hills, a stone step and a clay lamp. The sky follows the hour.
- Waves are small open curls, `#B9D0E0` at 32%.
- No star or wave may touch words. A dot over a letter reads as a diacritic. Mask the stars around text, or give the text its own ground.

**The ribbon** shows how something is divided, to scale, with a thin mark at where you are. It never shows what is done.

**The card between parts** appears only when moving forward into a new part. It moves on by itself after nine seconds and can be turned off.

## Motion

| Use | Value |
|---|---|
| Press | the painted button goes down 3px onto its lower edge |
| Page settles | 240ms, 8px up |
| Card fades in | 320ms, its words 420ms after 80ms |
| Selected tab | 280ms |
| Flame | 1.7s back and forth |
| Lamp glow | 3s back and forth |
| Stars, three layers | 5s, 7.5s and 11s |
| River waves | one wave length in 9s, without a seam |
| Mist | 38s across and back |
| Floating leaf lamps | 74s, 88s and 104s to cross |
| Touch ripple | 620ms from the point touched, on rows only, never on painted buttons |
| Painting between screens | 420ms, the rest cross-fades in 260ms |

Standard easing is `cubic-bezier(.2,0,0,1)`. Ambient layers change only transform and opacity. Reduced motion removes all of it. Nothing moves in response to what was or was not recited.

## Wording

- Say what a thing does: "Keep", "Begin", "You are at śloka 12".
- No streaks, scores, badges, praise or urgency.
- Say plainly what is missing: "No recording yet. Read at your own pace."
- An error says what happened and what to do next.
- Every control carries its word. Its name for a screen reader is the same word.
- When Tamil is the script, buttons and menus are Tamil (`words.js`). Scripture and meanings never pass through that list.

## Layout

Tab bar under 700px, a rail of 88px from 700px, a labelled sidebar of 232px from 1000px. Corners are 14px, buttons 28px, sheets 24px, and paintings are square. One strip of flower border a screen, no more. Touch targets are at least 44px, and 48px for main controls. TV keeps margins of 27px and 48px and a 4px conch-white focus ring with a dark gap inside it.

## Only in this app

- **Type.** Arima 700 for titles and the main action, Anek for everything else that is pressed or read in passing, English meanings included. Scripture is Noto Serif Tamil 500, Tiro Devanagari Sanskrit, Tiro Telugu, and Tiro’s Latin for IAST. Arima never carries scripture: it writes ஶ்ரீ as ஸ்ரீ. The raised numbers in Tamil always come from Tiro, so ² ³ and ⁴ are one size.
- **No boxes.** Only the paintings are framed, by their own borders. Space and one thin line divide the rest. The main action is a solid vermilion shape; a second button standing alone keeps a thin edge; Back, Next and More are a drawing and a word.
- **Paintings.** The Pattachitra-inspired paintings are the subject, hung above the river. Everything drawn around them is quieter than they are. They cross-fade and never drift, tilt or crop a face.
- **Thread check, 24 December 2026.** None of the ten paintings shows a sacred thread, so none shows it wrongly. Suratha, Samādhi, Viṣṇu and the gods are drawn without one. Whether they should have one is a question for the practitioner review. If a painting is redrawn, the rule above applies.
- **No gesture figures.** The texts here do not describe gestures, so there are none. The Varalakṣmī pūjā will need them.
- **Ribbons** (`scene.js`). Lalitā is the four Dhyānam verses and then the passages that open each hundred names. Saptaśatī is 13 chapters by mantra count, tinted by carita. Saptaślokī is seven verses.
- **Recitation.** The river stays at night whatever the hour. In Hide text the stars are still. A part card never interrupts a playing recitation.
- **Atmosphere** (`ambience.js`, `scene.js`). Lamplight deepens and sparks rise only while a recitation or the tanpura sounds. The moon shows tonight’s phase from the mean month, on wide screens only, and it is not a pañcāṅga.
- **Opening.** The lotus mark over one flower border on the night page colour, in both themes. Android draws it (`drawable/opening.xml`, made by `scripts/generate_icons.mjs`), and the page keeps the same picture until its letters and paintings are ready, three seconds at most. If you change the mark, change the copy in `index.html` too.
- **Start.** Home asks one question and shows three paintings. Days and bell wait until something has been chanted. The week runs from Sunday. What’s new is in the side menu (under Aa on a phone), with a mark when unread, never on Home. The chanting screen has Back, Play, Next and More.
- **Line light.** Yellow moves along the line at the line’s own pace. Its edge is soft because it does not know each syllable.
- **Meanings.** Every English meaning names its translator beside it. Where there is none, say so.
- **Hour.** Dawn 5:00 to 8:00, day to 17:00, dusk to 19:30, then night, by the device clock. It is scenery, not a calculated sandhyā.
- **Pūjāgṛha.** One act of worship: bell, lamp, recitation, ārati, doors. The bell rings once to begin. Menus stay plain, with no bell or doors. Modelled on a nīrāḻi maṇḍapam: weathered granite, brass, clay, jasmine and mango leaf, lit by flame. No neon, glass or floating shapes. The painting hangs upright in the arch, and nothing covers the face. The lotus of lamps comes from names 528 and 61 as Sastry translates them. Lamps show where you are in the text. They go out again if you go back, and they are never a score. The screen stays dark in every theme.
