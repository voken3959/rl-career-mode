# Team logos

The clubs page and every other screen look for a logo in this order:

1. A file in this folder named after the team: `<slug>.png`, `.svg` or `.webp` (your own choice of logo wins)
2. The club's website icon, loaded live from its domain
3. The generated crest

Files that exist are listed in `assets/team-logos.js`. `teams.js` reads that list, so a real team shows its badge in the club list,
fixtures, news cards, match screens and the player profile. Regenerate the list after you add or remove a file.

The slug is the team name in lower case with dashes, e.g. `team-falcons`, `karmine-corp`, `cloud9`, `g2-esports`.

To fetch the logos for all real teams in one go, run `node tools/fetch-pro-data.mjs logos` on your computer (see `tools/README.md`).
The source is rocketdraft.app, the same site the rosters come from; it writes the logo list too.

Current coverage: 43 of 72 real teams have a published badge there. The other 29 teams (CKA, GRR, Ikkaku, Pirate Token and
similar small or new orgs) have no badge on rocketdraft or Liquipedia, so they keep the generated crest. Drop your own image
in this folder as `<slug>.png` and re-run the list step if you find one.
