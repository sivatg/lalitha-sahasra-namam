# The painted folio: why each element looks as it does

December 2026, branch `simple-start`. Two requests led here. An older first-time reader, on an Android phone's browser, did not know where to start. And the owner found the buttons and colours "very usual".

## Who was asked

| Voice | What it is | Used for |
|---|---|---|
| Mobile taste, Mobile design review | installed design skills | what makes an app look machine-made; one bold element a screen; 3 to 5 tabs with words |
| Visual foundations, Design-system patterns | installed skills | type scale, colour named by its duty, one set of corner sizes |
| Accessibility, Web guidelines | installed skills | contrast 4.5:1 for words and 3:1 for controls, 44px targets, the spoken name matches the written one |
| tvOS guidelines | installed skill | focus seen from across a room and never by colour alone, a starting focus, no hairlines |
| Interaction design | installed skill | what a press feels like, reduced motion |
| **Codex Astra** | outside reviewer, saw the pictures | direction, colours, Tamil words |
| **agy Carbon** | outside reviewer, saw the pictures, did not see Astra's answer | the same questions, independently |

Three skills refer to extra checklists that are not installed on this Mac. Their main text was used. Carbon returned nothing twice; its third run gave a full review after most of this was built. It is recorded here as a check on the choices, not as their source.

## What was ordinary before

Both reviewers named the same five things without seeing each other's list: rounded pill buttons in glossy orange, a music-player row of bare icons, Home as a dashboard of stacked cards, stock settings switches, and one amber for everything. Counting in the code agreed: about 20 different corner sizes, 12 things to press on Home and 19 controls on the chanting screen.

The paintings were never ordinary. So the interface now takes its materials from them.

## Decisions

| Element | Chosen | For it | Considered and rejected |
|---|---|---|---|
| **Idea** | A painted palm-leaf folio: flat colour, ruled edges, one flower border | Astra named it. Carbon came to "cloth and palm leaf" alone. Skills: one signature element | Carved stone, brass and glow everywhere (both: hurts reading, competes with the paintings). Glass and gradients (skills: a machine-made look) |
| **Colour duties** | Three, each with one meaning. Vermilion: press to chant. Yellow: sung, lit or chosen. Conch white: where the remote is | Both reviewers: amber did every job. Skills: name a colour by its duty | Many pigments in the interface (Carbon: steals from the paintings) |
| **Vermilion** | `#C23A1F` night, `#B02C15` paper, cream lettering | Kumkum. Measured from the paintings, darkened until the lettering reads. Carbon's own value was `#C43B22` | Astra's salmon `#FF8264` with dark lettering: brighter, but no longer kumkum |
| **Ground** | Blue-black `#12131C`; cloth `#F3E6C8` | The black behind Lalitā in the painting is blue, not brown | Astra's `#10151B` and Carbon's `#0C0B09`: close, but not the painting's |
| **Focus** | Conch white, 4px, with a dark gap around it | Seen on red and on yellow. tvOS: never colour alone, so it also has the gap | Astra's leaf green (a fourth colour to learn). Carbon's gold on night: the same as "sung" |
| **Corners** | One size, 5px. Sheets square at the top | Skills: one scale. Astra 6px, Carbon 3–4px | Pills and 22–28px cards |
| **Main button** | Flat vermilion, thin inner rule, a darker lower edge. It goes down 3px when pressed | Both drew the inner rule. Interaction: the press must be felt | Shine, glow, ripple on painted buttons |
| **Other buttons** | A plain ruled plaque | Both | Grey fills without an edge: hard to see with cataracts |
| **Type** | Tiro for scripture, titles and the main action. The phone's own face for all other controls | Both: Tiro for scripture, system face for tools | Tiro on every button (poor when small). A new font: none needed |
| **Main action in Tiro** | Yes | Astra. It joins the action to the scripture | Carbon wanted system face on all buttons. At 20px and larger Tiro reads well, so it stayed |
| **Signature** | One strip: vermilion flower between conch fans, two gold rules (`border.svg`) | Both asked for one border from the paintings, used sparingly | Corner ornaments on every card |
| **Where the strip goes** | Under the question on Home; between painting and verse on a phone | One per screen | Carbon: on sheets as well. Left out so it stays rare |
| **Progress** | A straight rule and a gold diamond. The arch stays for Lalitā | Both drew the diamond. The arch was asked for by the owner | Round knob and pill track |
| **Switches** | Square, with a tick when on | Both. The tick means it is not colour alone | Stock round switches |
| **Home** | One question, three paintings, one button each | The first-time reader. Mobile taste: one clear start | A dashboard. A tour before anything else |
| **Chanting screen** | Back, Play, Next, More, all with words | Both: bare icons strand older readers | Six icons. Controls that appear only on a tap |
| **More** | One sheet, each tool with its name and its present state | One place to look | Groups inside groups |
| **Menu** | Home, Names, Help | Skills: 3 to 5, with words, no Settings tab | Lalitā and Durgā as tabs: they are now the cards |
| **Days, bell, news** | Appear after the first chanting | The first screen answers one question only. Carbon: a habit tracker buried the texts | Removing them: returning readers use them |
| **Tamil controls** | Follow the script. "Buttons and menus" in settings keeps English | Most readers read Tamil. Both reviewers asked for it | Both languages on every button: too much to read |
| **First two screens** | Tamil with small English | Before a script is chosen, nobody knows which language is read | Tamil only |

## Changed on 25 December 2026

The owner found the result boxy and the lettering dated. Both were fair: nearly everything was outlined, around paintings that have borders of their own, and one thin book face sat beside each device's own plain one. Three sets were compared in the app's own Tamil.

| Element | Now | Instead of | Why |
|---|---|---|---|
| **Frames** | Only the paintings have them | A ruled edge on every card and button | Boxes inside boxes |
| **Corners** | 14px, buttons 28px, sheets 24px | 5px, sheets square | Softer, as the curves in the paintings are |
| **Titles** | Arima 700 | Tiro 400 | Drawn curves and a real bold |
| **Controls, notes, meanings** | Anek | The device's own face | The same on a phone, a TV and a Mac, and its Tamil fits its buttons everywhere |
| **Tamil verses** | Noto Serif Tamil 500 | Tiro Tamil | Heavier at a distance, and it keeps ஶ்ரீ |
| **Back, Next, More** | A drawing and a word | A ruled plaque | The words are what is read. The edge had been kept for eyes with cataracts, so watch an older reader use them |

Also tried: Anek for everything (clear, but plain), Catamaran (geometric), Eczar (lacks ṛ ṣ ṭ ḍ) and Kavivanar (slanted, hard to read small).

## Contrast, computed

| Pair | Night, on page / card | Paper, on page / card | Needed |
|---|---|---|---|
| Text | 16.1 / 14.3 | 14.4 / 16.9 | 4.5 |
| Second text | 9.9 / 8.9 | 6.0 / 7.0 | 4.5 |
| Yellow, or brown on paper, as text | 10.3 / 9.2 | 6.0 / 7.1 | 4.5 |
| Rules and button edges | 4.7 / 4.2 | 3.5 / 4.1 | 3 |
| Vermilion against the ground | 3.5 / 3.1 | 5.3 / 6.2 | 3 |
| Lettering on vermilion | 5.0 | 6.1 | 4.5 |

On paper the dark focus ring against vermilion itself is 2.7. A gap of page colour stands between them, and the ring against the page is over 14.

## Advice not taken

- **Carbon: let readers hide the small Tamil numbers** (க², க³). Worth doing; it changes how scripture is shown, so it is in the backlog and not here.
- **Carbon: larger TV sizes** (verse 44px). The verse already grows to fill its half of the screen and has a size setting. Try it from the sofa first.
- **Both: no movement while reading.** The syllable light stays, because the owner asked for it. Reduced motion turns it off.

## What is not known

- No older reader has tried this version. The best test: hand over a phone, say nothing, and see whether chanting starts.
- No Tamil reader has checked the words (`docs/tamil-labels.md`).
- Not tried with a real remote from three metres, nor on a real Android phone or iPhone.
