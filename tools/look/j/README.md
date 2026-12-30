# Look J: Solid Ink and Heavy Case

Idea: Straight comic-drafted asphalt slabs built from the exact visual grammar of the street sprites and supply crates—thick dark ink outlines (`#0d0e12`), hard bottom thickness, flat warm-charcoal surfaces, and zero tilt or wobble.
Identity & selection: Solid player-colour nameplates identify each column in one glance without accent stripes; selected items flood their top band and icon socket in player colour while keeping prices and stat diffs on dark ink wells so colour meanings stay pure.
Whole-row green marks upgradeable gear with drawn Roman-numeral steps (`II > III`); a selected upgrade stays green while lifting in a thick player-colour frame and icon socket.

Typefaces (both SIL OFL, tabular numerals, full German umlauts):
- `Gabarito` (400–900): display headings, names, roles, HUD figures, and keycaps.
- `Archivo` (variable width 62–125%, 100–900): condensed tabular tables, dense 308 px offer rows, and stat labels.

Part rules: One token set at the top of `j.css`, 4 px spacing grid, strictly one meaning per colour (yellow = coins/prices, green = better/upgrade/confirm, red = health/worse/too expensive, player colour = ownership/selection), neutral white rarity pips, exact health bars with healing preview, offers kept in sight during weapon swaps, and >= 44 px touch controls on `phone`.

Shortened texts in narrow columns (`shop6` swap & `phone`): `Schaden/s (Ziel)`, `Schaden/s (Menge)`, `Angriffstempo`, `Würfeln`, and `Werte` / `Runde` on phone tabs.
Hard to build in the game: Keeping all 6 offers and a swap comparison simultaneously unclipped at 1080p when items have long perk texts requires careful text-budget or fallback scrolling on `zone-exact`; the HUD portrait top-down drain (`clip-path`) needs an SVG/canvas mask in Pixi/DOM.
