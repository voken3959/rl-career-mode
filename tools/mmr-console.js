// Paste into the Console of ONE tab on https://rocketleague.tracker.network/ (type "allow pasting" first if asked).
// Run it only once at a time. It saves progress in your browser, so if it stops (rate limit, captcha) just solve any
// captcha on a profile page, then paste it again: it carries on where it left off. At the end it downloads pro-mmr.json.
(async () => {
  const NAMES = ["Burn","mikan","popo^-^","ballerrees","furlashh","pengoli","Willie","vFbi","shadi","Nxlly","kadely","Cofam","Energizer","sml.","dj.","Nolta","Tomio","Encore","Sweaty","gunz","TehQoz","Bang","isRakan","nmj","davinsano","brunozyy","Shadow","beasty","pzy","reshiram","Pisky","Mat.","GiuK","shila","Nuqqet","Brainiac","Ferraz","Iguinn","zeeph","caard","Deliivery","snipjz","Hmod","iSL6Nii","SQQP","Chippy","Mimillo Sama","noahsaki","B2seL","Nadr","o0vvl","reeho!","pukis","prysm!","aris","Eris","Impoh","Davitrox","PJ","Reisplasma","courtz","Maathzudo","nahuz","Andy","Flitz","Gyro.","Zamberg","flexx","Viktor","JWeyts","Wozyen","Kiroxsinho","life","Mech","plexi","Hyderr","Mikeboy","rust ez95","creamz","pIGEON","Resonal","Glowz","JSM","M6R","AztraL","rebmob","vorce","juice","monk","dappdapp","Suspect","T7LM","Twiz","misery","UmBroken","ViitiN","dvo","sosa","tms","Ahduhm","ivan","oath","klaus","LeoDkn","pan","Alxx","scythe","xpurt","Catalysm","Sphinx","Kevin","justuszzz","matter","Royales","Gawfs","Rxii","rysfox.","Growlii","motion","Toxiic","KnS","Kevinacho","Rmn","Fever","gus","Fibérr","ejby","Radosin","Mozzarella","bananahead","hntr","caleb.","Evoh","MaJicBear","PNDH","Tox","osaft","Nico","Aqua","hazo","Speed","AtomiK","ajg","dorito","Crispy","Fiv3Up","rehzzy","Abdullah","DrKnown","M7md","accro","TempoH","rise.","M0nkey M00n","reyyn","bibbaba","Reysbull","Aztromick","Sadness","Nush","Trook","ops","droppz","sucoo","wistyy","crr","Stizzy","prozy","Lostt","Bemmz","crn","ExoTiiK","yujin","Rezears","2Piece","Wahvey","frosty","juicy","Seikoo","mtzr","archie","Joyo","oaly.","Joreuz","drufinho","Motta","yanxnz","swiftt","kv1","Lj.","justin.","CHEESE.","Zach","reveal","solar","Nwpo","trk511","Ghaazi","BeastMode","Tawk","Chronic","nass","Oski","diaz","Firstkiller","Daniel","Atomic","Rw9","Kiileerrz","dralii","zen","Atow.","Vatira"];
  const PINS = {};
  const MIN_MMR = 1100; // pros are never below this, so a lower rating means a different person with the same name
  const API = 'https://api.tracker.gg/api/v2/rocket-league/standard/profile/';
  const KEY = 'rtp-mmr-progress';
  if (window.__mmrRunning) { console.log('Already running in this tab. Wait for it to finish.'); return; }
  window.__mmrRunning = true;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  const out = saved.out || {}, missed = saved.missed || {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ out, missed })); } catch {} };
  const pick = (json, platform) => {
    const best = ((json.data && json.data.segments) || []).filter(s => s.type === 'playlist')
      .map(s => ({ playlist: s.metadata && s.metadata.name, mmr: s.stats && s.stats.rating && s.stats.rating.value, rank: s.stats && s.stats.tier && s.stats.tier.metadata && s.stats.tier.metadata.name }))
      .filter(s => s.mmr && /ranked/i.test(s.playlist || '')).sort((a, b) => b.mmr - a.mmr)[0];
    return best ? { mmr: best.mmr, rank: best.rank || '', playlist: best.playlist, handle: json.data.platformInfo && json.data.platformInfo.platformUserHandle, platform } : null;
  };
  // returns the response, or null when rate limited for good
  const get = async url => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, { credentials: 'include' }).catch(() => null);
      if (res && res.status !== 429) return res;
      console.log('Rate limited, waiting ' + 60 * (attempt + 1) + 's...');
      await sleep(60000 * (attempt + 1));
    }
    return null;
  };
  let stopped = false;
  for (const name of NAMES) {
    if (out[name] || missed[name]) continue;
    const tries = PINS[name] ? [[PINS[name].platform, PINS[name].id]] : [['epic', name], ['steam', name]];
    let found = null;
    for (const [p, id] of tries) {
      const res = await get(API + p + '/' + encodeURIComponent(id));
      if (!res) { stopped = true; break; }
      if (res.ok) { const f = pick(await res.json(), p); if (f && f.mmr >= MIN_MMR) { found = f; break; } }
      await sleep(2500);
    }
    if (stopped) break;
    if (found) { out[name] = found; console.log(name, found.mmr, found.rank); } else { missed[name] = 1; console.log(name, '-- not found'); }
    store();
    await sleep(2500);
  }
  window.__mmrRunning = false;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
  a.download = 'pro-mmr.json'; a.click();
  console.log(stopped ? 'Stopped by the rate limit. Solve any captcha on a profile page, then paste this again to continue.' : 'Done.', Object.keys(out).length + ' found, ' + Object.keys(missed).length + ' not found, of ' + NAMES.length);
})();
