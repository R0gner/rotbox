/** Waits for the two typefaces, so that nothing on the first picture changes its width. Without them the game goes on with the letters of the system. */
export const loadFonts = (patience = 3000): Promise<unknown> =>
  Promise.race([Promise.all(['700 20px Rowdies', '500 15px Gabarito'].map((f) => document.fonts.load(f))).catch(() => {}), new Promise((done) => setTimeout(done, patience))]);
