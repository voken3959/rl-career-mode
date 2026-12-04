# Team logos

Real clubs look for a logo in this order:

1. A file in this folder named after the team: `<slug>.png`, `.svg` or `.webp` (your own choice of logo wins)
2. The club's website icon, loaded live from its domain
3. The generated crest

The slug is the team name in lower case with dashes, e.g. `team-falcons`, `karmine-corp`, `cloud9`, `g2-esports`.

To fetch the logos for all 71 real teams in one go, run `node tools/fetch-pro-data.mjs logos` on your computer (see `tools/README.md`).
