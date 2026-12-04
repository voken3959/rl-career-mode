# Pro data script

`fetch-pro-data.mjs` fills in two things for the 71 real RLCS 2027 teams. Run it on your own computer (Node 18+), from the project folder:

```
node tools/fetch-pro-data.mjs          # logos and MMR
node tools/fetch-pro-data.mjs logos    # team logos only
node tools/fetch-pro-data.mjs mmr      # player MMR only
```

- **Logos** are saved to `assets/logos/<team-slug>.webp`, which the clubs page already looks for first. They come from rocketdraft.app.
- **MMR** is saved to `assets/pro-mmr.json`. Each player is looked up by name on tracker.gg and their highest ranked playlist rating is kept. When that file exists, the leaderboard shows a "Real MMR" column next to the game's own MMR.

tracker.gg has bot protection and may refuse automated requests. If it does the script stops and keeps what it already found, so you can run it again later. Names are matched exactly, so a few may match the wrong person; to fix one, add it to `tools/pro-accounts.json`:

```json
{ "zen": { "platform": "epic", "id": "TheirExactEpicName" } }
```

Reload the site afterwards (and commit the new files in `assets/` if you want them on the live site).
