# Look H: The comic, put in order

**Idea:** Keep Pole A's drawn comic identity (dark ink outlines, warm charcoal board, flat strong fills, player-colour portrait tiles and filled selected rows) and lock it onto Pole E's straight, aligned 6-column grid with exact bars and exact comparison tables.

**Typefaces:** Rowdies (display headlines, player names, HUD numbers) and Gabarito (UI body and tabular figures, `tnum`, 13 px minimum on TV, 12 px on phone). Both SIL OFL from `/assets/`.

**Ink / Line / Space rules:**
- **Dark ink (`#110f15`, 2 px dense / 3 px hero & HUD, crisp hard shadow):** Outer player panels, player portrait tiles, the active selected row/tab, tactile action buttons, key caps, exact health/boss tracks, and fight HUD weapon tiles.
- **Plain 1 px rule (`#3c3847`):** Separating major areas inside a column and horizontal hairlines in stat tables.
- **Space & flat stepped tones only:** Unselected offer/gear rows, icon wells, and passive metadata — no boxes inside boxes.

**Shortened labels in 308 px `shop6` columns:** Tabs `Werte` / `Runde` (full names in `shop2`), reroll button `Würfeln`, and offer stat tags (`Schaden`, `Ausw.`, `Radius`, `Aufl./Kill`).

**Hard to build in the game:** Keeping all six `shop6` horizontal area baselines aligned across varying offer counts (5 vs. 6 offers) and variable-length German stat notes without clipping, plus keeping the straight clipped portrait-drain HUD crisp at arbitrary aspect ratios and high DPI.
