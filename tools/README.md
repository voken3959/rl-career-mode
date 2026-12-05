# Pro data script

`fetch-pro-data.mjs` fills in two things for the 71 real RLCS 2027 teams. Run it on your own computer (Node 18+), from the project folder:

```
node tools/fetch-pro-data.mjs          # logos and MMR
node tools/fetch-pro-data.mjs logos    # team logos only
node tools/fetch-pro-data.mjs mmr      # player MMR only
```

- **Logos** are saved to `assets/logos/<team-slug>.webp`, which the clubs page already looks for first. They come from rocketdraft.app.
- **Countries** (`node tools/fetch-pro-data.mjs countries`) are read from each player's rocketdraft page and saved to `assets/pro-countries.json`. Flags then show next to pro names in the Manager, club rosters and the leaderboard.
- **MMR** is saved to `assets/pro-mmr.json`. Each player is looked up by name on tracker.gg and their highest ranked playlist rating is kept. When that file exists, the leaderboard shows a "Real MMR" column next to the game's own MMR.

**MMR runs through your own Chrome**, because tracker.gg blocks plain scripts. One-time setup in the project folder: `npm i playwright` (no browser download needed). Then run the mmr command: a Chrome window opens, and if tracker.gg shows a "verify you are human" box, tick it once. Leave the window alone until it closes itself. Add `--node` to skip Chrome and use plain requests. If tracker.gg still refuses, the script stops and keeps what it already found, so you can run it again later. Names are matched exactly, so a few may match the wrong person; to fix one, add it to `tools/pro-accounts.json`:

```json
{ "zen": { "platform": "epic", "id": "TheirExactEpicName" } }
```

Reload the site afterwards (and commit the new files in `assets/` if you want them on the live site).

## MMR without any script automation

If tracker.gg keeps showing its "verify you are human" loop, use your normal Chrome instead: open https://rocketleague.tracker.network/, press F12, open the Console tab, paste the contents of `tools/mmr-console.js` and press Enter. When it finishes it downloads `pro-mmr.json`; move that file into `assets/`.
