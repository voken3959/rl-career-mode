# Team logos

The clubs page and every other screen look for a logo in this order:

1. A file in this folder named after the team: `<slug>.png`, `.svg` or `.webp` (your own choice of logo wins)
2. The club's website icon, loaded live from its domain
3. The generated crest

Files that exist are listed in `assets/team-logos.js`. `teams.js` reads that list, so a real team shows its badge in the club list,
fixtures, news cards, match screens and the player profile. The same file also holds `TEAM_LOGO_KEYS`, which maps archived team
names and aliases (lower case) to their slug, so historic teams from old tournaments and the stats series explorer show their logo too.

The slug is the team name in lower case with dashes, e.g. `team-falcons`, `karmine-corp`, `cloud9`, `g2-esports`.

To fetch the logos for all current real teams in one go, run `node tools/fetch-pro-data.mjs logos` on your computer (see `tools/README.md`).
The source is rocketdraft.app, the same site the rosters come from; it writes the logo list too and keeps the existing `TEAM_LOGO_KEYS`.

Historic team logos were collected from Liquipedia team pages (https://liquipedia.net/rocketleague) and saved as local webp files.
They stay local, so the site makes no third-party requests for them. Team logos belong to their clubs.

Current coverage: 635 team badges in total (49 current pro clubs with a published logo, plus 586 historic teams).
That covers 633 of the 1,256 archived teams; the other 623 have no published logo found on Liquipedia, so they keep the Rocket League fallback mark.
Drop your own image in this folder as `<slug>.png` and re-run the list step if you find one.
