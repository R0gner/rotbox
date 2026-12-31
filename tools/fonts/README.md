# Fonts

The two typefaces of the interface, both under the SIL Open Font License 1.1 (`src/look/fonts/OFL-*.txt`):

- **Rowdies** Bold, headlines, names and the large numbers of the HUD: https://github.com/magictype/rowdy
- **Gabarito**, 400 to 900 in one file, everything else: https://github.com/naipefoundry/gabarito

`src/look/fonts/` has only the letters that English and German need, and the figures that are all equally wide. A name in
another alphabet is shown in the font of the system. After a new character in the texts `tests/unit/look.test.ts` says so if it is missing. Then
`bash tools/fonts/subset.sh <folder with Rowdies.ttf and Gabarito.ttf>` makes both files again. It needs `uvx`.
