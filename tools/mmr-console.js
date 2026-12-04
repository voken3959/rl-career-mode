// Paste this whole file into your normal Chrome, no automation needed:
// 1. Open https://rocketleague.tracker.network/ and wait until the real site shows.
// 2. Press F12, open the Console tab, paste this, press Enter (type "allow pasting" first if Chrome asks).
// 3. Leave the tab open. When it finishes, it downloads pro-mmr.json. Put that file in your project's assets/ folder.
(async () => {
  const NAMES = ["Burn","mikan","popo^-^","ballerrees","furlashh","pengoli","Willie","vFbi","shadi","Nxlly","kadely","Cofam","Energizer","sml.","dj.","Nolta","Tomio","Encore","Sweaty","gunz","TehQoz","Bang","isRakan","nmj","davinsano","brunozyy","Shadow","beasty","pzy","reshiram","Pisky","Mat.","GiuK","shila","Nuqqet","Brainiac","Ferraz","Iguinn","zeeph","caard","Deliivery","snipjz","Hmod","iSL6Nii","SQQP","Chippy","Mimillo Sama","noahsaki","B2seL","Nadr","o0vvl","reeho!","pukis","prysm!","aris","Eris","Impoh","Davitrox","PJ","Reisplasma","courtz","Maathzudo","nahuz","Andy","Flitz","Gyro.","Zamberg","flexx","Viktor","JWeyts","Wozyen","Kiroxsinho","life","Mech","plexi","Hyderr","Mikeboy","rust ez95","creamz","pIGEON","Resonal","Glowz","JSM","M6R","AztraL","rebmob","vorce","juice","monk","dappdapp","Suspect","T7LM","Twiz","misery","UmBroken","ViitiN","dvo","sosa","tms","Ahduhm","ivan","oath","klaus","LeoDkn","pan","Alxx","scythe","xpurt","Catalysm","Sphinx","Kevin","justuszzz","matter","Royales","Gawfs","Rxii","rysfox.","Growlii","motion","Toxiic","KnS","Kevinacho","Rmn","Fever","gus","Fibérr","ejby","Radosin","Mozzarella","bananahead","hntr","caleb.","Evoh","MaJicBear","PNDH","Tox","osaft","Nico","Aqua","hazo","Speed","AtomiK","ajg","dorito","Crispy","Fiv3Up","rehzzy","Abdullah","DrKnown","M7md","accro","TempoH","rise.","M0nkey M00n","reyyn","bibbaba","Reysbull","Aztromick","Sadness","Nush","Trook","ops","droppz","sucoo","wistyy","crr","Stizzy","prozy","Lostt","Bemmz","crn","ExoTiiK","yujin","Rezears","2Piece","Wahvey","frosty","juicy","Seikoo","mtzr","archie","Joyo","oaly.","Joreuz","drufinho","Motta","yanxnz","swiftt","kv1","Lj.","justin.","CHEESE.","Zach","reveal","solar","Nwpo","trk511","Ghaazi","BeastMode","Tawk","Chronic","nass","Oski","diaz","Firstkiller","Daniel","Atomic","Rw9","Kiileerrz","dralii","zen","Atow.","Vatira"];
  const PINS = {};
  const API = 'https://api.tracker.gg/api/v2/rocket-league/standard/profile/';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const out = {}; let blocked = false;
  const pick = (json, platform) => {
    const best = ((json.data && json.data.segments) || []).filter(s => s.type === 'playlist')
      .map(s => ({ playlist: s.metadata && s.metadata.name, mmr: s.stats && s.stats.rating && s.stats.rating.value, rank: s.stats && s.stats.tier && s.stats.tier.metadata && s.stats.tier.metadata.name }))
      .filter(s => s.mmr && /ranked/i.test(s.playlist || '')).sort((a, b) => b.mmr - a.mmr)[0];
    return best ? { mmr: best.mmr, rank: best.rank || '', playlist: best.playlist, handle: json.data.platformInfo && json.data.platformInfo.platformUserHandle, platform } : null;
  };
  for (const name of NAMES) {
    const tries = PINS[name] ? [[PINS[name].platform, PINS[name].id]] : ['epic', 'steam', 'psn', 'xbl'].map(p => [p, name]);
    for (const [p, id] of tries) {
      let res = null;
      for (let attempt = 0; attempt < 6; attempt++) { // 429 = slow down: wait and retry instead of giving up
        res = await fetch(API + p + '/' + encodeURIComponent(id), { credentials: 'include' }).catch(() => null);
        if (res && res.status === 429) { const w = 30 * (attempt + 1); console.log('Rate limited, waiting ' + w + 's...'); await sleep(w * 1000); continue; }
        break;
      }
      if (!res || res.status === 403 || res.status === 429) { blocked = true; break; }
      if (res.ok) { const f = pick(await res.json(), p); if (f) { out[name] = f; console.log(name, f.mmr, f.rank); } break; }
      await sleep(1500);
    }
    if (blocked) { console.log('Blocked. Saving what was found so far.'); break; }
    await sleep(3500);
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
  a.download = 'pro-mmr.json'; a.click();
  console.log('Done: ' + Object.keys(out).length + ' of ' + NAMES.length + ' players');
})();
