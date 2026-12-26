# The teak pūjā room on Home and behind the doors

`art/room-lalita.webp` and `art/room-durga.webp`, made on 25 December 2026. The room is the home pūjā mandir of the Anuṣṭhānam app (its `scripts/puja-room/room.py`, modelled for that app), rendered in Blender around this app's own paintings, `shrine/lalita.webp` and `shrine/durga.webp`. That app's own Devī room has a print of Pārvatī with two lotuses, which is not the form in Lalitā's dhyānam, so it was not used.

To make them again, copy that folder, put the two paintings in `prints/` as `our-lalita.jpg` and `our-durga.jpg`, and add to `CFG`:

    'lalita':dict(img='our-lalita',crop=(0,0,1,1),silk=GRN,gar=['hib','j'],top='hib',front='hib',offer='coconut'),
    'durga':dict(img='our-durga',crop=(0,0,1,1),silk=RED,gar=['hib','j'],top='hib',front='hib',offer='coconut'),

Then `python kolam.py padma` and `python room.py bell=0 who=lalita layer=lit res=1600 spp=16 json=lalita.json out=lalita-lit.png`. The flames (`public/art/sahasra/flame.webp` there) are laid on at the places listed under `lamps` in the json, as in its `hall-pack.py`.
