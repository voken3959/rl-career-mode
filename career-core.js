/* Road to Worlds: the club career. State, data, calendar, simulation and actions.
   The UI lives in career-ui.js. Everything is local: one save per slot in localStorage. */
(function () {
  'use strict';

  const VERSION = 1;
  const KEY = 'rtp-career-v1';
  const SLOT_KEY = 'rtp-career-slot';
  const SEASON_DAYS = 224;
  const START = Date.UTC(2027, 0, 4); // a Monday, the first day of RLCS 2027
  const ATTRS = ['Offense', 'Defense', 'Mechanics', 'Consistency', 'Experience', 'Clutch'];
  const MAX_SQUAD = 4;
  const MIN_START = 3;

  const REGIONS = [
    { id: 'EU', name: 'Europe' },
    { id: 'NA', name: 'North America' },
    { id: 'SAM', name: 'South America' },
    { id: 'MENA', name: 'Middle East & North Africa' },
    { id: 'OCE', name: 'Oceania' },
    { id: 'APAC', name: 'Asia-Pacific' },
    { id: 'SSA', name: 'Sub-Saharan Africa' }
  ];
  const REGION_CITIES = {
    EU: ['Berlin', 'Paris', 'London', 'Madrid', 'Stockholm', 'Warsaw'],
    NA: ['Toronto', 'Chicago', 'Dallas', 'Los Angeles', 'New York', 'Seattle'],
    SAM: ['Sao Paulo', 'Rio', 'Buenos Aires', 'Santiago', 'Lima', 'Bogota'],
    MENA: ['Riyadh', 'Dubai', 'Cairo', 'Doha', 'Casablanca', 'Amman'],
    OCE: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Auckland'],
    APAC: ['Seoul', 'Tokyo', 'Sydney', 'Bangkok', 'Manila', 'Singapore', 'Jakarta', 'Auckland'],
    SSA: ['Cape Town', 'Lagos', 'Nairobi', 'Johannesburg', 'Accra', 'Dakar', 'Kampala', 'Harare']
  };
  const REGION_SUFFIXES = ['Surge', 'Vipers', 'Falcons', 'Titans', 'Wolves', 'Storm', 'Dynasty', 'Kings'];

  const DIFFS = {
    easy: { id: 'easy', name: 'Easy', desc: 'For learning the game', budget: 1.3, tilt: 1.07, loans: 3, hint: true, cups: 'auto' },
    normal: { id: 'normal', name: 'Normal', desc: 'The intended balance', budget: 1, tilt: 1, loans: 2, hint: true, cups: 'auto' },
    hard: { id: 'hard', name: 'Hard', desc: 'For experienced managers', budget: 0.78, tilt: 0.94, loans: 1, hint: false, cups: 'manual' }
  };

  const STYLES = {
    balanced: { id: 'balanced', name: 'Balanced', desc: 'No weakness, no edge.', vs: {} },
    aggressive: { id: 'aggressive', name: 'Aggressive', desc: 'Pressure high, risk at the back.', vs: { defensive: -0.8, counter: 0.7 } },
    defensive: { id: 'defensive', name: 'Defensive', desc: 'Absorb and hit on the break.', vs: { aggressive: 0.8, fast: -0.6 } },
    fast: { id: 'fast', name: 'Fast', desc: 'Speed the game up and force mistakes.', vs: { defensive: 0.6, possession: -0.5 } },
    possession: { id: 'possession', name: 'Possession', desc: 'Starve them of the ball.', vs: { fast: 0.5, counter: -0.6 } },
    counter: { id: 'counter', name: 'Counter', desc: 'Sit deep, strike in transition.', vs: { possession: 0.6, aggressive: -0.7 } }
  };

  const CUPS = ['Duds Cup', 'Prime Showdown', 'Orbit Open', 'Night Circuit', 'Rooftop Rumble', 'Backboard Bash', 'Neon Invitational', 'Last Light Cup', 'Sunset Series', 'Winter Classic'];

  const NATIONS = [
    { code: 'us', name: 'United States' }, { code: 'ca', name: 'Canada' }, { code: 'gb', name: 'United Kingdom' },
    { code: 'fr', name: 'France' }, { code: 'de', name: 'Germany' }, { code: 'es', name: 'Spain' },
    { code: 'se', name: 'Sweden' }, { code: 'nl', name: 'Netherlands' }, { code: 'br', name: 'Brazil' },
    { code: 'ar', name: 'Argentina' }, { code: 'au', name: 'Australia' }, { code: 'jp', name: 'Japan' },
    { code: 'kr', name: 'South Korea' }, { code: 'sa', name: 'Saudi Arabia' }, { code: 'za', name: 'South Africa' }
  ];

  const FIRST = ['Lena', 'Mateo', 'Nora', 'Kai', 'Iris', 'Hugo', 'Mila', 'Noah', 'Elena', 'Theo', 'Ava', 'Lucas', 'Sofia', 'Eli', 'Maya', 'Owen'];
  const LAST = ['Vogel', 'Costa', 'Bauer', 'Nakamura', 'Silva', 'Moreau', 'Keller', 'Rios', 'Lind', 'Sato', 'Fischer', 'Duarte', 'Novak', 'Reed', 'Okafor', 'Vance'];
  const AGENTS = ['hockser', 'LionBlaze', 'Zineel', 'Chicago', 'bora', 'Paarth', 'Retals', 'dorito', 'mtzr', 'solar', 'ivn', 'percy.', 'dreaz', 'ThO.', 'Kiroxsinho', 'plexi', 'Oscillon', 'Gyro.', 'virtuoso', 'Chippy', 'Nuqqet', 'pIGEON', 'Ferraz', 'fAsi', 'Comm', 'AYYJAYY', 'kofyr', 'Scrzbbles', 'Tox', 'BeastMode'];
  const SYL = ['Zy', 'Kro', 'Vex', 'Nim', 'Tal', 'Rio', 'Dax', 'Ful', 'Mox', 'Qui', 'Sable', 'Orin', 'Juno', 'Kade'];
  const SUF = ['ro', 'ne', 'lix', 'tt', 'ze', 'ko', 'xo', 'sh', 'vy', 'an', 'ux', 'is'];

  const SPONSORS = ['AeroWave Audio', 'Nova Energy', 'Pulse Grid', 'Orbit Motors', 'Hexa Bank', 'Vertex Cloud', 'Lumen Sport', 'Titan Fuel'];

  let C = null;          // active career
  let view = 'hq';       // hq | squad | market | training | more | finances | board | calendar | ops | matchday | review
  let setup = null;      // career creation state
  let slot = null;       // active save slot
  let pendingModal = null;

  /* ------------------------------ helpers ------------------------------ */

  const $ = sel => document.querySelector(sel);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < String(text).length; i++) { h ^= String(text).charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rnd(seed, lo, hi) {
    if (hi == null) { hi = lo; lo = 0; }
    const h = hash(String(seed) + '|' + lo + '|' + hi);
    return lo + (h % (hi - lo + 1));
  }
  function pick(seed, list) { return list[rnd(seed, 0, list.length - 1)]; }

  function money(n) {
    const v = Math.round(Number(n) || 0);
    const sign = v < 0 ? '−' : '';
    const a = Math.abs(v);
    if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.0+$/, '') + 'M';
    if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0+$/, '') + 'k';
    return sign + '$' + a;
  }
  function fullMoney(n) { return (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'); }
  function seasonOffset() { return C ? (C.season - 1) * 364 : 0; }
  function dateOf(day) { return new Date(START + (seasonOffset() + day) * 86400000); }
  function fmtDate(day, long) {
    return dateOf(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  }
  function fmtMonth(day) { return dateOf(day).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function dayIndexFromMonthStart(day) {
    const d = dateOf(day), first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    return Math.round((first - (START + seasonOffset() * 86400000)) / 86400000);
  }
  function monthLength(day) {
    const d = dateOf(day);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  }
  function dow(day) { return (dateOf(day).getUTCDay() + 6) % 7; } // 0 = Monday

  function ovrOf(req) { return clamp(Math.round(74 + (req - 2170) * 0.0149), 52, 96); }
  function wageFor(ovr) { return Math.round(Math.max(1200, (ovr - 55) ** 2 * 28.5) / 100) * 100; }
  function valueOf(ovr) { return Math.round(wageFor(ovr) * 42 / 1000) * 1000; }

  function attrsFor(seed, ovr) {
    const attrs = {};
    ATTRS.forEach(a => { attrs[a] = clamp(ovr + rnd(seed + a, -8, 8), 35, 99); });
    const avg = ATTRS.reduce((s, a) => s + attrs[a], 0) / ATTRS.length;
    const shift = Math.round(ovr - avg);
    ATTRS.forEach(a => { attrs[a] = clamp(attrs[a] + shift, 35, 99); });
    return attrs;
  }
  function meanAttr(p) { return Math.round(ATTRS.reduce((s, a) => s + p.attrs[a], 0) / ATTRS.length); }

  function archetypeOf(p) {
    let best = 'All-Around', top = -1;
    ATTRS.forEach(a => { if (p.attrs[a] > top) { top = p.attrs[a]; best = a; } });
    if (best === 'Offense') return 'Striker';
    if (best === 'Defense') return 'Anchor';
    if (best === 'Mechanics') return 'Mechanical';
    if (best === 'Consistency') return 'Ice Cold';
    if (best === 'Experience') return 'Veteran Mind';
    if (best === 'Clutch') return 'Clutch Player';
    return 'All-Around';
  }

  function statusOf(p) {
    if (p.age <= 21 && p.ovr < p.pot) return { id: 'dev', label: 'DEVELOPING' };
    if (p.age >= 27 && p.ovr >= p.pot) return { id: 'down', label: 'DECLINING' };
    if (p.ovr >= p.pot - 1 && p.age >= 23) return { id: 'peak', label: 'AT HIS PEAK' };
    return { id: 'settled', label: 'SETTLED' };
  }

  // Real pros, coaches and subs keep their actual nationality (pro-nats.js); only generated players get the seeded pick.
  // Returns null for someone who is not in the list, '' when the country has not been announced, else the ISO code.
  function realNat(name) {
    const map = window.PRO_NATS;
    if (!map || !Object.prototype.hasOwnProperty.call(map, name)) return null;
    const code = String(map[name] || '');
    return /^[a-z]{2}$/.test(code) ? code : '';
  }

  // Researched pro database (assets/pro-players.js): real history, role and performance ratings.
  function realProfile(name) {
    const db = window.PRO_PLAYERS;
    if (!db || !name || !Object.prototype.hasOwnProperty.call(db, name)) return null;
    return db[name] || null;
  }
  // A generated player can share a pro's tag (the name pools include real pros). Only treat someone as that pro
  // when they actually belong to the pro's real team, or were already marked real by an earlier database load.
  function isRealPlayer(name, origin, id) {
    const profile = realProfile(name);
    if (!profile) return false;
    // Market and takeover seeds prove the player came from a real roster, even after a transfer.
    if (id && /^(mkt|rlcs27)\|/.test(String(id))) return true;
    const team = window.TEAM_BY_NAME && window.TEAM_BY_NAME.get(profile.team);
    if (!team) return false;
    const onRoster = (team.players || []).indexOf(name) >= 0 || team.sub === name;
    if (!onRoster) return false;
    if (profile.team === origin) return true;
    const originTeam = window.TEAM_BY_NAME && window.TEAM_BY_NAME.get(origin);
    return !!originTeam;
  }
  function profileNat(profile) {
    const code = profile && String(profile.country || '').toLowerCase();
    return /^[a-z]{2}$/.test(code) ? code : null;
  }
  function profileAttrs(profile, fallback) {
    const attrs = {};
    ATTRS.forEach(a => {
      const value = profile && profile.attrs ? Number(profile.attrs[a]) : NaN;
      attrs[a] = clamp(Number.isFinite(value) ? Math.round(value) : Math.round(fallback || 60), 35, 99);
    });
    return attrs;
  }
  // Copy the researched identity onto a player object. Wage, contract, form, morale, training and match stats stay put.
  // skills:false keeps the current OVR/attributes (used on later loads so training gains are not thrown away).
  function applyProfile(p, profile, opts) {
    if (!p || !profile) return false;
    const skills = !opts || opts.skills !== false;
    let changed = false;
    const set = (key, value) => { if (value != null && p[key] !== value) { p[key] = value; changed = true; } };
    const ovr = Number(profile.ovr);
    if (skills && profile.ovr != null && Number.isFinite(ovr)) set('ovr', clamp(Math.round(ovr), 40, 99));
    if (skills) {
      const nextAttrs = profileAttrs(profile, p.ovr);
      if (!p.attrs || ATTRS.some(a => p.attrs[a] !== nextAttrs[a])) { p.attrs = nextAttrs; changed = true; }
      const pot = Number(profile.pot || profile.ovr || p.pot);
      if (Number.isFinite(pot)) set('pot', clamp(Math.round(Math.max(pot, p.ovr || 0)), 40, 99));
    }
    const role = profile.role || 'All-Round';
    set('archetype', role);
    set('role', role);
    if (!p.proV || p.age == null) set('age', profile.age != null && Number.isFinite(Number(profile.age)) ? Math.round(Number(profile.age)) : null);
    const nat = profileNat(profile) != null ? profileNat(profile) : realNat(p.name);
    if (nat != null && p.nat !== nat) { p.nat = nat; changed = true; }
    const tags = Array.isArray(profile.tags) ? profile.tags.slice() : [];
    if (JSON.stringify(p.tags || []) !== JSON.stringify(tags)) { p.tags = tags; changed = true; }
    if (JSON.stringify(p.proStats || null) !== JSON.stringify(profile.stats || null)) { p.proStats = profile.stats || null; changed = true; }
    const history = Array.isArray(profile.history) ? profile.history.map(h => ({ ...h })) : [];
    if (JSON.stringify(p.history || []) !== JSON.stringify(history)) { p.history = history; changed = true; }
    set('real', true);
    return changed;
  }

  // Real people keep their actual nationality even inside careers saved before pro-nats.js was added.
  function refreshNats() {
    let changed = false;
    const fix = p => {
      if (!p || !p.name) return;
      const known = p === C.coach || p.real || p.proStats || isRealPlayer(p.name, p.origin, p.id);
      if (!known) return;
      const profile = realProfile(p.name);
      const code = profileNat(profile) != null ? profileNat(profile) : realNat(p.name);
      if (code != null && p.nat !== code) { p.nat = code; changed = true; }
    };
    (C.players || []).forEach(fix);
    if (C.coach) fix(C.coach);
    if (C.market) ['free', 'signed', 'coaches'].forEach(k => (C.market[k] || []).forEach(fix));
    return changed;
  }

  // Refresh real pros already inside a saved career. The researched skills apply once per database version,
  // then training gains survive reloads; role, history and stats stay current on every load.
  function refreshPros() {
    const version = String((window.PRO_PLAYERS_META && (window.PRO_PLAYERS_META.version || window.PRO_PLAYERS_META.updated)) || '1');
    let changed = false;
    const fix = p => {
      const profile = p && (p.real ? realProfile(p.name) : isRealPlayer(p.name, p.origin, p.id) ? realProfile(p.name) : null);
      if (!profile) return;
      const fresh = p.proV !== version;
      if (applyProfile(p, profile, { skills: fresh })) changed = true;
      if (fresh) { p.proV = version; changed = true; }
    };
    (C.players || []).forEach(fix);
    if (C.market) ['free', 'signed'].forEach(k => (C.market[k] || []).forEach(fix));
    return changed;
  }

  function makePlayer(seed, name, ovr, age, origin, extra) {
    extra = extra || {};
    const profile = isRealPlayer(name, origin, seed) ? realProfile(name) : null;
    const knownNat = profile ? (profileNat(profile) != null ? profileNat(profile) : '') : null;
    const baseOvr = profile && profile.ovr != null && Number.isFinite(Number(profile.ovr)) ? clamp(Math.round(Number(profile.ovr)), 40, 99) : ovr;
    const baseAge = profile && profile.age != null && Number.isFinite(Number(profile.age)) ? Math.round(Number(profile.age)) : age;
    const p = {
      id: seed, name, age: baseAge, origin,
      attrs: profile ? profileAttrs(profile, baseOvr) : attrsFor(seed, baseOvr),
      pot: profile ? clamp(Math.max(Number(profile.pot || baseOvr), baseOvr), 40, 99) : extra.pot != null ? extra.pot : clamp(ovr + (age <= 20 ? rnd(seed + 'pot', 7, 17) : age <= 23 ? rnd(seed + 'pot', 3, 10) : age <= 26 ? rnd(seed + 'pot', 0, 4) : 0), ovr, 99),
      wage: extra.wage != null ? extra.wage : wageFor(baseOvr),
      until: extra.until != null ? extra.until : 1 + rnd(seed + 'until', 0, 2),
      starter: !!extra.starter,
      form: 0, morale: 70 + rnd(seed + 'morale', -8, 12), prog: rnd(seed + 'prog', 0, 0.55),
      nat: profileNat(profile) != null ? profileNat(profile) : extra.nat != null ? extra.nat : (knownNat == null ? ['us', 'ca', 'gb', 'fr', 'de', 'es', 'se', 'br', 'ar', 'au', 'jp', 'kr', 'sa', 'za'][rnd(seed + 'nat', 0, 13)] : knownNat),
      stats: { series: 0, games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvp: 0, rating: 0, wins: 0, gameWins: 0 }
    };
    if (profile) {
      p.ovr = baseOvr;
      p.archetype = profile.role || 'All-Round';
      p.role = p.archetype;
      p.tags = Array.isArray(profile.tags) ? profile.tags.slice() : [];
      p.proStats = profile.stats || null;
      p.history = Array.isArray(profile.history) ? profile.history.map(h => ({ ...h })) : [];
      p.proV = String((window.PRO_PLAYERS_META && (window.PRO_PLAYERS_META.version || window.PRO_PLAYERS_META.updated)) || '1');
      p.real = true;
    } else {
      p.ovr = meanAttr(p);
      p.archetype = archetypeOf(p);
    }
    return p;
  }

  function makeCoach(seed, name, ovr) {
    const knownNat = realNat(name);
    return {
      id: seed, name, ovr,
      wage: Math.round(wageFor(ovr) * 0.55 / 100) * 100,
      bonus: clamp(0.1 + (ovr - 60) * 0.005, 0.08, 0.3),
      rating: clamp(1 + (ovr - 75) * 0.12, 0.5, 3),
      until: 3,
      nat: knownNat == null ? ['us', 'gb', 'fr', 'de', 'se', 'br', 'au', 'ca'][rnd(seed + 'cnat', 0, 7)] : knownNat
    };
  }

  function teamOf(name) {
    if (!name) return null;
    if (C && C.club && C.club.name === name) return C.club;
    return window.TEAM_BY_NAME ? window.TEAM_BY_NAME.get(name) : null;
  }
  function crest(name, size) {
    const safe = String(name == null ? '?' : name);
    const t = teamOf(safe) || { name: safe, short: safe.slice(0, 2).toUpperCase(), color: 'hsl(210 70% 55%)' };
    return window.crestSvg ? window.crestSvg(t, size || 48) : '';
  }
  function regionName(id) { const r = REGIONS.find(r => r.id === id); return r ? r.name : id; }
  function regionTeams(id) {
    const all = window.TEAMS || [];
    return all.filter(t => t.real && t.region === id);
  }
  function regionPool(id) {
    const all = window.TEAMS || [];
    const real = all.filter(t => t.real && t.region === id).map(t => t.name);
    const gen = all.filter(t => !t.real && t.region === id).sort((a, b) => b.req - a.req).slice(0, 26).map(t => t.name);
    return real.concat(gen);
  }
  function matchPool() {
    if (C.mode === 'found' && C.reputation < 40) {
      const lower = (window.TEAMS || []).filter(t => !t.real && t.region === C.region && t.req <= 2280).sort((a, b) => b.req - a.req).slice(0, 32).map(t => t.name);
      if (lower.length >= 8) return lower;
    }
    return regionPool(C.region);
  }
  function regionRank(name) {
    const club = teamOf(name);
    if (!club) return 99;
    const list = regionTeams(club.region).slice().sort((a, b) => b.req - a.req);
    return list.findIndex(t => t.name === name) + 1 || 99;
  }
  function aiRating(name) {
    const t = teamOf(name);
    if (!t) return 68 + rnd('regional|' + name, 0, 10);
    return ovrOf(t.req) + rnd(name + 'form', -2, 2);
  }

  function regionalFallbackNames(region, count, seed, existing) {
    const cities = REGION_CITIES[region] || REGION_CITIES.NA;
    const out = [];
    for (let i = 0; i < count; i++) {
      let name = pick(seed + 'city' + i, cities) + ' ' + pick(seed + 'suffix' + i, REGION_SUFFIXES);
      let k = 2;
      while (existing.includes(name) || out.includes(name)) {
        name = pick(seed + 'city' + i, cities) + ' ' + pick(seed + 'suffix' + (i + k), REGION_SUFFIXES) + ' ' + k;
        k++;
      }
      out.push(name);
    }
    return out;
  }

  function squadOf(team, seedBase) {
    if (!team) return [];
    const base = ovrOf(team.req);
    const names = (team.players || []).slice(0, 4);
    if (team.sub && names.length < 4) names.push(team.sub);
    const out = names.map((n, i) => {
      const jitter = rnd(seedBase + n, -2, 2);
      return makePlayer(seedBase + '|' + n, n, clamp(base + jitter, 45, 96), 19 + rnd(seedBase + n + 'age', 0, 5), team.name, { starter: i < 3 });
    });
    while (out.length < 3) {
      const n = pick(seedBase + 'gen' + out.length, AGENTS) + (out.length ? ' ' + out.length : '');
      out.push(makePlayer(seedBase + '|gen' + out.length, n, clamp(base - 5, 45, 94), 18 + rnd(seedBase + 'a' + out.length, 0, 6), team.name, { starter: true }));
    }
    return out;
  }

  function teamRating(starters) {
    const picked = (starters && starters.length ? starters : (C.players || []).filter(p => p.starter)).slice(0, 3);
    if (!picked.length) return 50;
    const avg = picked.reduce((s, p) => s + p.ovr, 0) / picked.length;
    const staff = C.staff && C.staff.analysis ? 0.25 : 0;
    const facility = C.facilities && C.facilities.performance ? 0.5 : 0;
    return +(avg + (C.coach ? C.coach.rating * 0.35 : 0) + C.chemistry / 110 + staff + facility).toFixed(1);
  }

  function wageBill() { return (C.players || []).concat(C.coach ? [C.coach] : []).reduce((s, p) => s + p.wage, 0); }
  function staffCost() {
    if (!C.staff) return 0;
    return Object.keys(C.staff).filter(k => C.staff[k]).reduce((s, k) => s + STAFF[k].cost, 0);
  }
  function upkeep() { return C.facilities && C.facilities.performance ? 540 : 0; }

  const STAFF = {
    analysis: { name: 'Analysis department', cost: 650, desc: '+0.25 team rating every series' },
    psychology: { name: 'Sports psychology', cost: 970, desc: '+1 chemistry a week' },
    development: { name: 'Player development', cost: 320, desc: 'Reserves train 25% faster' },
    health: { name: 'Health and conditioning', cost: 650, desc: 'Veterans decline 25% slower' },
    commercial: { name: 'Commercial department', cost: 540, desc: '+$1.5k income a week' }
  };

  function chemistryLabel(v) {
    if (v >= 90) return 'Perfect';
    if (v >= 75) return 'Strong';
    if (v >= 55) return 'Building';
    if (v >= 35) return 'Shaky';
    return 'Poor';
  }

  /* ------------------------------ calendar ------------------------------ */

  function buildEvents(region, season) {
    const cup = (i, day) => ({ id: 'cup' + i, name: CUPS[(i + season) % CUPS.length], type: 'cup', day, size: 8, prize: 32000, region });
    return [
      cup(1, 6),
      { id: 'inv1', name: 'Apex Gathering', type: 'inv', day: 19, size: 8, prize: 70000, region },
      { id: 'reg1', name: region + ' Regional 1', type: 'regional', day: 27, size: 16, prize: 110000, region },
      cup(2, 34),
      { id: 'reg2', name: region + ' Regional 2', type: 'regional', day: 48, size: 16, prize: 110000, region },
      { id: 'inv2', name: 'Prime Showdown', type: 'inv', day: 62, size: 8, prize: 70000, region },
      { id: 'reg3', name: region + ' Regional 3', type: 'regional', day: 76, size: 16, prize: 110000, region },
      { id: 'major1', name: 'Major 1', type: 'major', day: 90, size: 16, prize: 420000, region },
      cup(3, 104),
      { id: 'reg4', name: region + ' Regional 4', type: 'regional', day: 118, size: 16, prize: 130000, region },
      cup(4, 132),
      { id: 'reg5', name: region + ' Regional 5', type: 'regional', day: 146, size: 16, prize: 130000, region },
      { id: 'reg6', name: region + ' Regional 6', type: 'regional', day: 160, size: 16, prize: 130000, region },
      { id: 'major2', name: 'Major 2', type: 'major', day: 174, size: 16, prize: 460000, region },
      cup(5, 188),
      { id: 'worlds', name: 'World Championship', type: 'worlds', day: 205, size: 16, prize: 1200000, region }
    ].sort((a, b) => a.day - b.day);
  }

  function eventOn(day) { return (C.events || []).find(e => e.day === day) || null; }
  function nextEvent(day) {
    const d = day == null ? C.day : day;
    return (C.events || []).find(e => !e.played && e.day >= d) || null;
  }
  function eventPlayed(id) { const e = (C.events || []).find(x => x.id === id); return e && e.played; }
  function qualifiedFor(ev) {
    if (ev.type === 'major') return C.points >= (ev.id === 'major1' ? 34 : 86);
    if (ev.type === 'worlds') return C.points >= 150;
    return true;
  }

  /* ------------------------------ career creation ------------------------------ */

  function defaultSetup() {
    return {
      step: 'choose', mode: 'takeover', region: 'NA', team: null,
      manager: '', nat: 'us', diff: 'normal',
      found: { name: '', tag: '', color: 'hsl(18 85% 55%)' }
    };
  }

  function takeOver(teamName, opts) {
    const team = window.TEAM_BY_NAME.get(teamName);
    const seedBase = 'rlcs27|' + teamName;
    const players = squadOf(team, seedBase).map(p => ({ ...p, until: 2 + rnd(p.id + 'len', 0, 2) }));
    players.forEach((p, i) => { p.starter = i < 3; });
    const coach = team.coach ? makeCoach(seedBase + '|coach', team.coach, clamp(ovrOf(team.req) - 2, 55, 95)) : null;
    const diff = DIFFS[opts.diff] || DIFFS.normal;
    const wage = players.concat(coach ? [coach] : []).reduce((s, p) => s + p.wage, 0);
    const seasonBudget = Math.round((wage * 19 + 550000) * diff.budget / 100000) * 100000;
    const cash = Math.round(seasonBudget * 0.45 / 100000) * 100000 + seasonBudget;
    C = {
      version: VERSION, slot: opts.slot || 1, mode: 'takeover', season: 1, day: 0,
      manager: opts.manager || pick('mgr' + teamName, FIRST) + ' ' + pick('mgr2' + teamName, LAST),
      nat: opts.nat || 'us', diff: opts.diff || 'normal',
      org: team.name, region: team.region, club: null,
      cash, budget: seasonBudget, ceiling: Math.round(wage * 1.25 / 1000) * 1000,
      players, coach, staff: { analysis: true, psychology: true, development: false, health: false, commercial: false },
      facilities: { training: 3, performance: 0 },
      chemistry: 88, points: 0, seasonPoints: 0, reputation: 30,
      sponsor: { name: pick(teamName + 'sponsor', SPONSORS), weekly: Math.round(wage * 0.058 / 1000) * 1000, until: 2, goal: 'Qualify for 3 Majors', paid: 0 },
      training: freshTraining(),
      board: null, events: buildEvents(team.region, 1), match: null, ended: false,
      news: [], inbox: [], history: [], seasonStats: emptySeasonStats(), market: null, loans: [],
      archive: { events: [], seasons: [] },
      transfer: { in: 0, out: 0 },
      best: { regional: 99, major: false, worlds: 99 }
    };
    C.club = { name: team.name, short: team.short || team.name.slice(0, 2).toUpperCase(), color: team.color, region: team.region, req: team.req, real: true, slug: team.slug, domains: team.domains };
    slot = opts.slot || 1; C.slot = slot;
    C.board = makeBoard();
    C.market = buildMarket();
    C.news = [
      { day: 0, tag: 'Club', title: 'Welcome to ' + team.name, body: 'The board has set the season mandate and the first transfer window is open.' },
      { day: 0, tag: 'Transfer', title: 'Transfer window opens', body: 'Free agents and players under contract are available until ' + fmtDate(13) + '.' }
    ];
    C.inbox = [
      { day: 0, from: 'The Owner', title: 'Welcome to ' + team.name, body: 'You take over ' + team.name + '. The board has a mandate for the season; meet it and the club moves forward.', read: false },
      { day: 0, from: 'The Board', title: "The board's mandate for season 1", body: 'Three goals: ' + C.board.goals.map(g => g.label).join('; ') + '. Confidence starts at ' + C.board.confidence + '.', read: false }
    ];
    save(); view = 'hq';
    return C;
  }

  function foundClub(opts) {
    const diff = DIFFS[opts.diff] || DIFFS.normal;
    const seedBase = 'found|' + opts.found.name + '|' + opts.region;
    const usedNames = new Set();
    const players = [0, 1, 2].map(i => makePlayer(seedBase + '|' + i, uniqueAgentName(seedBase + 'n' + i, usedNames), 64 + rnd(seedBase + 'o' + i, -3, 5), 17 + rnd(seedBase + 'a' + i, 0, 7), opts.found.name, { starter: true, pot: 78 + rnd(seedBase + 'p' + i, 0, 14) }));
    const wage = players.reduce((s, p) => s + p.wage, 0);
    const seasonBudget = Math.round((wage * 16 + 500000) * diff.budget / 100000) * 100000;
    C = {
      version: VERSION, slot: opts.slot || 1, mode: 'found', season: 1, day: 0,
      manager: opts.manager || pick('mgrfound', FIRST) + ' ' + pick('mgrfound2', LAST),
      nat: opts.nat || 'us', diff: opts.diff || 'normal',
      org: opts.found.name, region: opts.region || 'NA', club: { name: opts.found.name, short: opts.found.tag || opts.found.name.slice(0, 2).toUpperCase(), color: opts.found.color || 'hsl(18 85% 55%)', region: opts.region || 'NA', custom: true, req: 1500 },
      cash: Math.round(seasonBudget * 0.55 / 100000) * 100000 + seasonBudget, budget: seasonBudget, ceiling: Math.round(wage * 1.35 / 1000) * 1000,
      players, coach: null, staff: { analysis: false, psychology: false, development: false, health: false, commercial: false },
      facilities: { training: 1, performance: 0 },
      chemistry: 34, points: 0, seasonPoints: 0, reputation: 10,
      sponsor: { name: pick(seedBase + 's', SPONSORS), weekly: Math.round(wage * 0.08 / 1000) * 1000, until: 2, goal: 'Reach a Regional top 8', paid: 0 },
      training: freshTraining(), board: null, events: buildEvents(opts.region || 'NA', 1), match: null, ended: false,
      news: [{ day: 0, tag: 'Club', title: opts.found.name + ' is born', body: 'A new club, three unknowns and a long road from the amateur scene to Worlds.' }],
      inbox: [{ day: 0, from: 'The Owners', title: 'Your club, your project', body: 'The owners will give you time. Build a roster and climb from the regional qualifiers.', read: false }],
      history: [], seasonStats: emptySeasonStats(), market: null, loans: [], transfer: { in: 0, out: 0 },
      archive: { events: [], seasons: [] },
      best: { regional: 99, major: false, worlds: 99 }
    };
    slot = opts.slot || 1; C.slot = slot;
    C.board = makeBoard();
    C.market = buildMarket();
    save(); view = 'hq';
    return C;
  }

  function uniqueAgentName(seed, used) {
    for (let i = 0; i < 40; i++) {
      const n = pick(seed + 'n' + i, AGENTS);
      if (!used.has(n)) { used.add(n); return n; }
    }
    let base = pick(seed, AGENTS), n = base, k = 2;
    while (used.has(n)) { n = base + ' ' + k; k++; }
    used.add(n);
    return n;
  }

  function freshTraining() {
    return { cycle: 1, day: 1, objective: 'evolve', focus: 'Mechanics', intensity: 'normal', scrims: 'even', cycleGain: 0, scrimCount: 0 };
  }
  function emptySeasonStats() { return { series: 0, wins: 0, games: 0, gameWins: 0, goals: 0, assists: 0, saves: 0, mvps: 0 }; }

  /* ------------------------------ board ------------------------------ */

  function makeBoard() {
    const rank = C.mode === 'found' ? 99 : regionRank(C.org);
    let classification;
    if (C.mode === 'found') classification = 'Reach a Regional top 8';
    else if (rank <= 2) classification = 'A Worlds top 4';
    else if (rank <= 6) classification = 'Reach a Major';
    else if (rank <= 10) classification = 'Reach a Regional final';
    else classification = 'Reach a Regional top 8';
    const keep = C.players.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 2).map(p => p.name);
    const elite = C.mode === 'takeover' && rank <= 2;
    return {
      confidence: C.mode === 'found' ? 70 : elite ? 75 : rank <= 6 ? 70 : 65,
      demand: elite ? 'High' : rank <= 10 ? 'Medium' : 'Patient',
      goals: [
        { id: 'classification', label: classification, kind: 'CLASSIFICATION', weight: 'WEIGHS MOST', met: false },
        { id: 'money', label: 'Keep net transfer spending within ' + money(Math.round(C.budget * 0.22 / 1000) * 1000), kind: 'MONEY', limit: Math.round(C.budget * 0.22 / 1000) * 1000, met: false },
        { id: 'squad', label: 'Keep ' + keep.join(' and ') + ' through the season', kind: 'SQUAD', keep, met: false }
      ],
      warned: false, ultimatum: false
    };
  }

  function boardProgress() {
    if (!C.board) return { label: '', pct: 0, text: '' };
    const cls = C.board.goals[0];
    if (cls.label === 'A Worlds top 4') {
      if (C.best.worlds < 99) {
        const p = C.best.worlds;
        return { label: cls.label, pct: p <= 4 ? 100 : 45, text: 'Worlds placement ' + ord(p) };
      }
      return { label: cls.label, pct: C.best.major ? 45 : 10, text: C.best.major ? 'A Major reached; Worlds still ahead' : 'Worlds still open' };
    }
    if (cls.label === 'Reach a Major') {
      const p = C.best.major ? 100 : Math.min(99, C.points);
      return { label: cls.label, pct: p, text: C.best.major ? 'Major reached' : C.points + ' season points' };
    }
    if (cls.label === 'Reach a Regional final') {
      const p = C.best.regional;
      return { label: cls.label, pct: p <= 2 ? 100 : p <= 4 ? 70 : p <= 8 ? 35 : 10, text: p < 99 ? 'Best: ' + ord(p) + ' at a regional' : 'No regional played yet' };
    }
    const p = C.best.regional;
    return { label: cls.label, pct: p <= 8 ? 100 : p <= 12 ? 50 : 10, text: p < 99 ? 'Best: ' + ord(p) + ' at a regional' : 'No regional played yet' };
  }

  function ord(n) {
    const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  /* ------------------------------ market ------------------------------ */

  function buildMarket() {
    const season = C.season;
    const free = [];
    const used = new Set((C.players || []).map(p => p.name).concat(C.coach ? [C.coach.name] : []));
    for (let i = 0; i < 30; i++) {
      let base = i < AGENTS.length ? AGENTS[i] : pick('fa' + season + '|' + i, SYL) + pick('fa2' + season + '|' + i, SUF);
      let name = base, suffix = 2;
      while (used.has(name)) { name = base + ' ' + suffix; suffix++; }
      used.add(name);
      const ovr = 74 + rnd('faovr' + season + '|' + i, 0, 12);
      const p = makePlayer('fa' + season + '|' + i + '|' + name, name, ovr, 17 + rnd('faage' + season + '|' + i, 0, 10), 'Free agent', { pot: ovr + rnd('fapot' + season + '|' + i, 0, 12) });
      p.wage = Math.round(p.wage * 1.05 / 100) * 100;
      p.until = 0;
      free.push(p);
    }
    free.forEach(p => { p.isCoach = false; });
    const signed = [];
    const all = window.TEAMS || [];
    all.filter(t => t.real && t.name !== C.org).forEach((t, ti) => {
      (t.players || []).slice(0, 3).forEach((n, i) => {
        if (!n || used.has(n)) return;
        used.add(n);
        const p = makePlayer('mkt|' + t.name + '|' + n, n, clamp(ovrOf(t.req) + rnd('mkt' + t.name + n, -2, 2), 50, 96), 17 + rnd('mktage' + t.name + n, 0, 10), t.name);
        p.until = C.season + 1 + rnd('mktuntil' + n, 0, 2);
        p.fee = valueOf(p.ovr);
        signed.push(p);
      });
    });
    const coaches = [];
    all.filter(t => t.real && t.coach && t.coach !== (C.coach && C.coach.name)).slice(0, 12).forEach((t, i) => {
      const c = makeCoach('coach|' + t.name, t.coach, clamp(ovrOf(t.req) - 2 + rnd('coachovr' + t.name, -3, 2), 55, 95));
      c.isCoach = true;
      if (!used.has(c.name)) { used.add(c.name); coaches.push(c); }
    });
    for (let i = 0; i < 4; i++) { const c = makeCoach('gencoach' + season + i, pick('cn' + i + season, FIRST) + ' ' + pick('cl' + i + season, LAST), 68 + rnd('co' + i + season, 0, 12)); c.isCoach = true; if (!used.has(c.name)) { used.add(c.name); coaches.push(c); } }
    return { free, signed, coaches, tab: 'free', q: '', region: C.region, sort: 'ovr' };
  }

  /* ------------------------------ save / load ------------------------------ */

  function storageKey(n) { return KEY + '-' + n; }
  function save() {
    if (!C) return;
    try {
      if (C.news.length > 80) C.news.length = 80;
      if (C.inbox.length > 80) C.inbox.length = 80;
      C.slot = slot;
      localStorage.setItem(storageKey(slot), JSON.stringify(C));
      localStorage.setItem(SLOT_KEY, String(slot));
    } catch (e) { if (window.showToast) window.showToast('Could not save the career in this browser.', 'warn'); }
  }
  function loadSlot(n) {
    try {
      const raw = localStorage.getItem(storageKey(n));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== VERSION) return null;
      return parsed;
    } catch (e) { return null; }
  }
  function openSlot(n) {
    const data = loadSlot(n);
    if (!data) return false;
    C = data; slot = n; view = 'hq'; setup = null; C.calOffset = 0;
    if (C.match && C.match.live && !Array.isArray(C.match.live.script)) C.match.live = null;
    const repaired = repairMarket();
    const archived = repairArchive();
    const nats = refreshNats();
    const pros = refreshPros();
    if (C.match && C.match.finished) C.match = null;
    else if (C.match && !C.match.finished) view = C.match.live ? 'live' : 'matchday';
    localStorage.setItem(SLOT_KEY, String(n));
    if (repaired || archived || nats || pros) save();
    if (C.ended || C.day >= SEASON_DAYS - 1) view = 'review';
    return true;
  }
  function repairMarket() {
    if (!C.market) return false;
    const used = new Set((C.players || []).map(p => p.name).concat(C.coach ? [C.coach.name] : []));
    const seen = new Set();
    let changed = false;
    ['free', 'signed', 'coaches'].forEach(k => {
      if (!Array.isArray(C.market[k])) { C.market[k] = []; changed = true; }
      const before = C.market[k].length;
      C.market[k] = C.market[k].filter(p => {
        if (!p || !p.name || used.has(p.name) || seen.has(p.name)) return false;
        seen.add(p.name);
        return true;
      });
      if (C.market[k].length !== before) changed = true;
    });
    return changed;
  }
  function slotInfo() {
    return [1, 2, 3].map(n => {
      const c = loadSlot(n);
      return c ? { n, org: c.org, season: c.season, day: c.day, manager: c.manager, mode: c.mode } : { n, empty: true };
    });
  }
  function deleteSlot(n) {
    localStorage.removeItem(storageKey(n));
    if (slot === n) { C = null; slot = null; }
  }
  function boot() {
    const last = Number(localStorage.getItem(SLOT_KEY) || 0);
    if (last && openSlot(last)) return;
    setup = defaultSetup();
  }

  /* ------------------------------ simulation ------------------------------ */

  function planStarters() {
    const starters = (C.players || []).filter(p => p.starter).slice(0, 3);
    if (starters.length < 3) {
      const rest = (C.players || []).filter(p => !p.starter).sort((a, b) => b.ovr - a.ovr);
      while (starters.length < 3 && rest.length) { const p = rest.shift(); p.starter = true; starters.push(p); }
    }
    return starters;
  }

  // Every club in the region, with the generated ones sampled across their whole rating range
  // (regionPool alone keeps only the 26 strongest generated clubs, which made every opponent a 90).
  function spreadPool() {
    const all = (window.TEAMS || []).filter(t => t.region === C.region);
    const real = all.filter(t => t.real).map(t => t.name);
    const gen = all.filter(t => !t.real).sort((a, b) => b.req - a.req);
    const step = Math.max(1, Math.floor(gen.length / 60));
    const spread = gen.filter((t, i) => i % step === 0).slice(0, 60).map(t => t.name);
    if (C.mode === 'found' && C.reputation < 40) {
      const lower = gen.filter(t => t.req <= 2280).slice(0, 40).map(t => t.name);
      if (lower.length >= 8) return lower;
    }
    return real.concat(spread);
  }

  function makeMatch(ev) {
    const size = ev.size;
    const rounds = size === 16 ? 4 : 3;
    let pool;
    if (ev.type === 'major' || ev.type === 'worlds') {
      pool = (window.TEAMS || []).filter(t => t.real).sort((a, b) => b.req - a.req).slice(0, 24).map(t => t.name);
    } else {
      pool = spreadPool();
    }
    pool = Array.from(new Set(pool.filter(n => n && n !== C.org)));
    if (pool.length < rounds) pool.push(...regionalFallbackNames(C.region, rounds - pool.length, ev.id, pool));
    // Opponents are chosen by how strong they should be for this event relative to your squad, so a cup is
    // easier than a regional, a regional easier than a major, and each round is a little harder than the last.
    const mine = teamRating(planStarters());
    const base = { cup: -9, inv: -6, regional: -7, major: -4, worlds: -2 }[ev.type] != null ? { cup: -9, inv: -6, regional: -7, major: -4, worlds: -2 }[ev.type] : -6;
    const tilt = C.diff === 'hard' ? 2 : C.diff === 'easy' ? -2 : 0;
    const used = new Set();
    const opponents = [];
    for (let r = 0; r < rounds; r++) {
      const target = mine + base + tilt + r * 3 + rnd(ev.id + 'o' + r, -15, 15) / 10;
      const choices = pool.filter(n => !used.has(n));
      if (!choices.length) break;
      let best = choices[0], bestGap = Infinity;
      choices.forEach(n => {
        const gap = Math.abs(aiRating(n) - target) + rnd(ev.id + 'p' + r + n, 0, 12) / 10;
        if (gap < bestGap) { bestGap = gap; best = n; }
      });
      used.add(best);
      opponents.push({ name: best, rating: aiRating(best) });
    }
    const styles = Object.keys(STYLES);
    opponents.forEach((o, i) => { o.style = STYLES[styles[rnd(ev.id + 's' + i, 0, styles.length - 1)]]; });
    let field = Array.from(new Set([C.org, ...opponents.map(o => o.name), ...pool])).slice(0, ev.size).map(name => ({ name, rating: name === C.org ? teamRating(planStarters()) : aiRating(name) }));
    if (!field.some(t => t.name === C.org)) field[field.length - 1] = { name: C.org, rating: teamRating(planStarters()) };
    field = field.sort((a, b) => b.rating - a.rating).slice(0, ev.size);
    field.forEach((t, i) => { t.seed = i + 1; });
    return { eventId: ev.id, round: 0, opponents, results: [], field, plan: { style: 'balanced', starters: planStarters().map(p => p.id) } };
  }

  function styleBonus(myStyle, oppStyle) {
    return (STYLES[myStyle] && STYLES[myStyle].vs[oppStyle.id]) || 0;
  }

  function seriesScore(win, loser) {
    const w = win ? 1 + Math.floor(Math.random() * 3) : Math.floor(Math.random() * 3);
    return [win ? w : Math.max(0, Math.floor(Math.random() * Math.min(w, 4))), win ? Math.max(0, Math.floor(Math.random() * Math.min(w, 4))) : w];
  }

  function simulateSeries(opp, ev, plan, quick) {
    const bo = ev.type === 'major' || ev.type === 'worlds' ? 7 : 5;
    const need = Math.ceil(bo / 2);
    const starters = (C.players || []).filter(p => plan.starters.includes(p.id)).slice(0, 3);
    const rating = teamRating(starters) + styleBonus(plan.style, opp.style) + (DIFFS[C.diff] ? (DIFFS[C.diff].tilt - 1) * 8 : 0);
    const tilt = C.diff === 'hard' ? -0.4 : C.diff === 'easy' ? 0.6 : 0;
    const oppR = opp.rating + rnd(ev.id + '|' + opp.name + '|' + C.day, -1, 1);
    let a = 0, b = 0;
    const games = [];
    const box = starters.map(p => ({ id: p.id, name: p.name, goals: 0, assists: 0, saves: 0, shots: 0, rating: 0 }));
    while (a < need && b < need) {
      const p = 1 / (1 + Math.exp(-(rating + tilt - oppR) / 5.5));
      const win = Math.random() < p;
      const wscore = 1 + Math.floor(Math.random() * 4);
      const lscore = Math.max(0, wscore - 1 - (Math.random() < 0.35 ? 1 : 0));
      const ot = Math.random() < 0.18;
      games.push({ a: win ? wscore : lscore, b: win ? lscore : wscore, ot, win });
      if (win) a++; else b++;
      // box score for this game: our goals must add up to the game score
      const scored = win ? wscore : lscore;
      for (let g = 0; g < scored; g++) {
        const scorer = weightedPlayer(starters, 'Offense');
        if (!scorer) break;
        const row = box.find(r => r.id === scorer.id);
        if (!row) continue;
        row.goals++;
        if (Math.random() < 0.58) {
          const helper = weightedPlayer(starters.filter(p => p.id !== scorer.id), 'Mechanics');
          const arow = helper ? box.find(r => r.id === helper.id) : null;
          if (arow) arow.assists++;
        }
      }
      for (const row of box) {
        const p = C.players.find(x => x.id === row.id);
        if (!p) continue;
        row.saves += Math.random() < 0.3 + p.attrs.Defense / 220 ? 1 + Math.floor(Math.random() * 2) : 0;
        row.shots += 1 + Math.floor(Math.random() * 4);
      }
    }
    const gameScore = games.reduce((s, g) => s + g.a + g.b, 0);
    box.forEach(row => {
      row.rating = +(6.2 + row.goals * 0.55 + row.assists * 0.3 + row.saves * 0.12 + (a > b ? 0.35 : -0.2) - Math.random() * 0.5).toFixed(1);
      row.rating = clamp(row.rating, 4.5, 10);
    });
    let mvp = box.slice().sort((x, y) => y.rating - x.rating)[0];
    if (a <= b) {
      const oppMvp = opponentPlayers(opp).slice().sort((x, y) => y.ovr - x.ovr)[0];
      if (oppMvp) mvp = { id: oppMvp.id, name: oppMvp.name, team: opp.name };
    } else if (mvp) mvp = { ...mvp, team: C.org };
    return { games, score: [a, b], won: a > b, box, mvp, gameScore, oppRating: oppR, rating };
  }

  function placementFor(size, round, won) {
    const rounds = size === 16 ? 4 : 3;
    if (won) return 1;
    if (round === 0) return size === 16 ? 9 : 5;
    if (round === 1) return size === 16 ? 5 : 3;
    if (round === 2) return size === 16 ? 3 : 2;
    return 2;
  }
  function pointsFor(ev, place) {
    const table = ev.size === 16 ? [0, 100, 70, 45, 28, 16, 10, 6, 3] : [0, 60, 40, 25, 12, 6];
    const base = table[place] || 2;
    return ev.type === 'cup' ? Math.round(base * 0.35) : ev.type === 'inv' ? Math.round(base * 0.6) : base;
  }
  function prizeFor(ev, place) {
    const factor = place === 1 ? 0.5 : place === 2 ? 0.26 : place === 3 ? 0.14 : place <= 5 ? 0.07 : place <= 9 ? 0.03 : 0.01;
    return Math.round(ev.prize * factor / 1000) * 100000 / 100000 * 1000;
  }

  /* ------------------------------ archive ------------------------------ */

  function archiveOf() {
    if (!C) return { events: [], seasons: [] };
    if (!C.archive || typeof C.archive !== 'object' || Array.isArray(C.archive)) C.archive = { events: [], seasons: [] };
    if (!Array.isArray(C.archive.events)) C.archive.events = [];
    if (!Array.isArray(C.archive.seasons)) C.archive.seasons = [];
    return C.archive;
  }

  function repairArchive() {
    if (!C) return false;
    let changed = false;
    if (!C.archive || typeof C.archive !== 'object' || Array.isArray(C.archive)) { C.archive = { events: [], seasons: [] }; changed = true; }
    if (!Array.isArray(C.archive.events)) { C.archive.events = []; changed = true; }
    if (!Array.isArray(C.archive.seasons)) { C.archive.seasons = []; changed = true; }
    return changed;
  }

  function archiveEvent(ev, place, prize) {
    if (!C || !ev) return;
    const a = archiveOf();
    if (a.events.some(r => r.season === C.season && r.club === C.org && r.eventId === ev.id)) return;
    a.events.push({
      season: C.season, club: C.org, eventId: ev.id, name: ev.name, type: ev.type,
      region: ev.region || C.region, placement: place, size: ev.size || null,
      prize: Math.round(prize || 0), day: C.day,
      confidence: Math.round(C.board ? C.board.confidence : 0)
    });
  }

  function archiveSeason() {
    if (!C) return null;
    const a = archiveOf();
    const done = a.seasons.find(s => s.season === C.season && s.club === C.org);
    if (done) return done;
    const evs = a.events.filter(r => r.season === C.season && r.club === C.org);
    const stats = C.seasonStats || {};
    const scorers = (C.players || []).slice().sort((x, y) => ((y.stats && y.stats.goals) || 0) - ((x.stats && x.stats.goals) || 0));
    const mvps = (C.players || []).slice().sort((x, y) => ((y.stats && y.stats.mvp) || 0) - ((x.stats && x.stats.mvp) || 0));
    const scorer = scorers[0], mvp = mvps[0];
    const goal = C.board && C.board.goals && C.board.goals[0] ? C.board.goals[0] : null;
    const rec = {
      season: C.season, club: C.org, region: C.region, mode: C.mode,
      trophies: evs.filter(r => r.placement === 1).length,
      finals: evs.filter(r => r.placement === 2).length,
      best: evs.length ? Math.min.apply(null, evs.map(r => r.placement)) : null,
      points: C.points || 0, prize: evs.reduce((s, r) => s + (r.prize || 0), 0),
      series: stats.series || 0, wins: stats.wins || 0, games: stats.games || 0, gameWins: stats.gameWins || 0,
      goals: stats.goals || 0, mvps: stats.mvps || 0,
      confidence: Math.round(C.board ? C.board.confidence : 0), ovr: teamRating(),
      boardGoal: goal ? goal.label : null, goalMet: goal ? !!goal.met : null,
      topScorer: scorer && scorer.stats && scorer.stats.goals ? { name: scorer.name, goals: scorer.stats.goals } : null,
      topMvp: mvp && mvp.stats && mvp.stats.mvp ? { name: mvp.name, mvp: mvp.stats.mvp } : null,
      ended: C.ended || null
    };
    a.seasons.push(rec);
    return rec;
  }

  function careerTotals() {
    const a = archiveOf();
    const rows = a.events.slice();
    if (C) (C.events || []).forEach(e => {
      if (!e.played || e.skipped || e.placement == null) return;
      if (rows.some(r => r.season === C.season && r.club === C.org && r.eventId === e.id)) return;
      rows.push({
        season: C.season, club: C.org, eventId: e.id, name: e.name, type: e.type,
        region: e.region || C.region, placement: e.placement, size: e.size || null,
        prize: e.award || 0, day: e.day, confidence: Math.round(C.board ? C.board.confidence : 0)
      });
    });
    let series = 0, wins = 0;
    a.seasons.forEach(s => { series += s.series || 0; wins += s.wins || 0; });
    const currentArchived = C && a.seasons.some(s => s.season === C.season && s.club === C.org);
    if (C && C.seasonStats && !currentArchived) { series += C.seasonStats.series || 0; wins += C.seasonStats.wins || 0; }
    const seasonSet = new Set(a.seasons.map(s => s.season));
    if (C) seasonSet.add(C.season);
    const trophies = rows.filter(r => r.placement === 1).length;
    const best = rows.length ? Math.min.apply(null, rows.map(r => r.placement)) : null;
    return {
      events: rows, seasonRows: a.seasons.slice(), seasons: seasonSet.size || (C ? 1 : 0),
      trophies, finals: rows.filter(r => r.placement === 2).length, best,
      prize: rows.reduce((s, r) => s + (r.prize || 0), 0),
      series, wins, winRate: series ? Math.round(wins / series * 100) : null
    };
  }

  function seasonRows() {
    const a = archiveOf();
    const rows = a.seasons.slice();
    if (C && !rows.some(s => s.season === C.season && s.club === C.org)) {
      const stats = C.seasonStats || {};
      const evs = (C.events || []).filter(e => e.played && !e.skipped && e.placement != null);
      const goal = C.board && C.board.goals && C.board.goals[0] ? C.board.goals[0] : null;
      rows.push({
        season: C.season, club: C.org, region: C.region, mode: C.mode, current: true,
        trophies: evs.filter(e => e.placement === 1).length, finals: evs.filter(e => e.placement === 2).length,
        best: evs.length ? Math.min.apply(null, evs.map(e => e.placement)) : null,
        points: C.points || 0, prize: evs.reduce((s, e) => s + (e.award || 0), 0),
        series: stats.series || 0, wins: stats.wins || 0, games: stats.games || 0, gameWins: stats.gameWins || 0,
        goals: stats.goals || 0, mvps: stats.mvps || 0,
        confidence: Math.round(C.board ? C.board.confidence : 0), ovr: teamRating(),
        boardGoal: goal ? goal.label : null, goalMet: goal ? !!goal.met : null,
        topScorer: null, topMvp: null, ended: C.ended || null
      });
    }
    return rows.sort((x, y) => y.season - x.season);
  }

  function finishEvent(place, ev, won) {
    const points = pointsFor(ev, place);
    const prize = prizeFor(ev, place);
    C.points += points;
    C.cash += prize;
    if (ev.type === 'regional') C.best.regional = Math.min(C.best.regional, place);
    if (ev.type === 'major') C.best.major = true;
    if (ev.type === 'worlds') C.best.worlds = Math.min(C.best.worlds, place);
    const delta = place === 1 ? 8 : place === 2 ? 5 : place <= 4 ? 3 : place <= 8 ? 1 : -3;
    C.board.confidence = clamp(C.board.confidence + delta, 0, 100);
    if (C.board.confidence < 40 && !C.board.warned) {
      C.board.warned = true;
      C.inbox.unshift({ day: C.day, from: 'The Board', title: 'The board is warning you', body: 'Confidence has fallen to ' + Math.round(C.board.confidence) + '. Meet the mandate or the next review will decide your future.', read: false });
    }
    if (C.board.confidence < 25 && C.board.warned && !C.board.ultimatum) {
      C.board.ultimatum = true;
      C.inbox.unshift({ day: C.day, from: 'The Board', title: 'Ultimatum', body: 'The board has set an ultimatum. At the end of the season it will review your position.', read: false });
    }
    ev.played = true;
    ev.placement = place;
    ev.points = points;
    ev.award = prize;
    archiveEvent(ev, place, prize);
    C.match = null;
    const title = ev.name + ': ' + (place === 1 ? 'champions' : 'finished ' + ord(place));
    C.news.unshift({ day: C.day, tag: ev.type === 'worlds' ? 'Worlds' : ev.type === 'major' ? 'Major' : 'Event', title, body: (place === 1 ? 'A trophy for ' + C.org + '.' : C.org + ' exit at ' + ord(place) + '.') + ' Prize ' + fullMoney(prize) + ', ' + points + ' points.' });
    C.inbox.unshift({ day: C.day, from: 'The Board', title: title, body: 'Prize money ' + fullMoney(prize) + '. Confidence ' + (delta >= 0 ? '+' : '') + delta + '.', read: false });
    if (place === 1) C.reputation = clamp(C.reputation + 6, 0, 100);
    view = 'hq';
    save();
    if (window.showToast) window.showToast(place === 1 ? ev.name + ' won!' : ev.name + ': ' + ord(place), place === 1 ? 'success' : 'info');
  }

  function startEvent(ev) {
    if (!ev || ev.played) return;
    if (C.match && !C.match.finished) {
      if (C.match.eventId === ev.id) { view = C.match.live ? 'live' : 'matchday'; draw(); }
      else if (window.showToast) window.showToast('Finish the current event first.', 'warn');
      return;
    }
    if (C.match && C.match.finished) C.match = null;
    if (!qualifiedFor(ev)) {
      ev.played = true;
      ev.skipped = true;
      C.news.unshift({ day: C.day, tag: 'Event', title: 'Did not qualify for ' + ev.name, body: 'Not enough season points. The squad watches from home.' });
      view = 'hq';
      save(); draw();
      if (window.showToast) window.showToast('Did not qualify for ' + ev.name + '.', 'warn');
      return;
    }
    C.match = makeMatch(ev);
    view = 'matchday';
    save();
    draw();
  }

  function recordSeries(res) {
    C.seasonStats.series += 1;
    C.seasonStats.games += res.games.length;
    C.seasonStats.gameWins += res.score[0];
    C.seasonStats.goals += res.box.reduce((s, b) => s + b.goals, 0);
    C.seasonStats.assists += res.box.reduce((s, b) => s + b.assists, 0);
    C.seasonStats.saves += res.box.reduce((s, b) => s + b.saves, 0);
    if (res.won) C.seasonStats.wins += 1;
    for (const row of res.box) {
      const p = C.players.find(x => x.id === row.id);
      if (!p) continue;
      p.stats.series++;
      p.stats.games += res.games.length;
      p.stats.goals += row.goals;
      p.stats.assists += row.assists;
      p.stats.saves += row.saves;
      p.stats.shots = (p.stats.shots || 0) + (row.shots || 0);
      if (res.won) p.stats.wins = (p.stats.wins || 0) + 1;
      p.stats.gameWins = (p.stats.gameWins || 0) + res.score[0];
      const evNow = C.match && C.events ? C.events.find(e => e.id === C.match.eventId) : null;
      (p.recent = p.recent || []).unshift({ season: C.season, day: C.day, event: evNow ? evNow.name : '', opp: res.opponent, won: !!res.won, score: [res.score[0], res.score[1]], goals: row.goals, assists: row.assists, saves: row.saves, shots: row.shots || 0, rating: row.rating, mvp: !!(res.mvp && res.mvp.id === p.id) });
      p.recent.length = Math.min(p.recent.length, 12);
      p.stats.rating = +((p.stats.rating * (p.stats.games - res.games.length) + row.rating * res.games.length) / Math.max(1, p.stats.games)).toFixed(2);
      if (res.mvp && res.mvp.id === p.id && res.won) { p.stats.mvp++; C.seasonStats.mvps++; }
    }
  }

  function startersFor(plan) {
    const ids = (plan && plan.starters) || [];
    const out = (C.players || []).filter(p => ids.includes(p.id)).slice(0, 3);
    if (out.length < 3) {
      const rest = (C.players || []).filter(p => !out.includes(p)).sort((a, b) => b.ovr - a.ovr);
      while (out.length < 3 && rest.length) out.push(rest.shift());
    }
    return out;
  }

  function eventById(id) { return (C.events || []).find(e => e.id === id) || null; }

  function opponentPlayers(opp) {
    const team = teamOf(opp.name) || { name: opp.name, req: 2170 + ((opp.rating || 75) - 74) / 0.0149, players: [] };
    return squadOf(team, 'live|' + opp.name).slice(0, 3);
  }

  function weightedPlayer(players, key) {
    if (!players || !players.length) return null;
    const weight = p => Math.max(10, (p.attrs && p.attrs[key]) || 60);
    const total = players.reduce((s, p) => s + weight(p), 0);
    let n = Math.random() * total;
    for (const p of players) { n -= weight(p); if (n <= 0) return p; }
    return players[players.length - 1];
  }

  function buildLiveGame(game, ourPlayers, oppPlayers) {
    const teams = [];
    for (let i = 0; i < game.a; i++) teams.push(0);
    for (let i = 0; i < game.b; i++) teams.push(1);
    for (let i = teams.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = teams[i]; teams[i] = teams[j]; teams[j] = t; }
    const times = teams.map(() => 8 + Math.floor(Math.random() * 282)).sort((a, b) => a - b);
    const score = [0, 0];
    const events = [];
    teams.forEach((team, i) => {
      const roster = team === 0 ? ourPlayers : oppPlayers;
      const scorer = weightedPlayer(roster, 'Offense');
      let assist = null;
      if (roster.length > 1 && Math.random() < 0.62) {
        const helper = weightedPlayer(roster.filter(p => p !== scorer), 'Mechanics');
        if (helper) assist = helper.name;
      }
      score[team]++;
      events.push({ elapsed: times[i], clock: 300 - times[i], team, type: 'GOAL', player: scorer ? scorer.name : 'Unknown', assist, score: [score[0], score[1]] });
    });
    for (let i = 0; i < 4; i++) {
      const team = Math.random() < 0.5 ? 0 : 1;
      const roster = team === 0 ? ourPlayers : oppPlayers;
      const p = weightedPlayer(roster, Math.random() < 0.5 ? 'Defense' : 'Offense');
      const elapsed = 6 + Math.floor(Math.random() * 288);
      events.push({ elapsed, clock: 300 - elapsed, team, type: Math.random() < 0.5 ? 'SAVE' : 'SHOT', player: p ? p.name : 'Unknown', assist: null, score: null });
    }
    events.sort((a, b) => a.elapsed - b.elapsed);
    return { a: game.a, b: game.b, ot: !!game.ot, win: !!game.win, events };
  }

  function buildLiveBoxes(script, ourPlayers, oppPlayers, won) {
    const empty = players => players.map(p => ({ id: p.id, name: p.name, goals: 0, assists: 0, saves: 0, shots: 0, rating: 0 }));
    const box = empty(ourPlayers);
    const oppBox = empty(oppPlayers);
    const games = [];
    const rate = rows => rows.forEach(r => { r.rating = clamp(+(6.0 + r.goals * 0.62 + r.assists * 0.3 + r.saves * 0.1 + r.shots * 0.02 + (won ? 0.35 : -0.15) - Math.random() * 0.4).toFixed(1), 4.5, 10); });
    script.forEach(g => {
      const gb = empty(ourPlayers);
      const go = empty(oppPlayers);
      g.events.forEach(e => {
        const rows = e.team === 0 ? gb : go;
        const row = rows.find(r => r.name === e.player);
        if (!row) return;
        if (e.type === 'GOAL') { row.goals++; if (e.assist) { const a = rows.find(r => r.name === e.assist); if (a) a.assists++; } }
        else if (e.type === 'SAVE') row.saves++;
        else if (e.type === 'SHOT') row.shots++;
      });
      gb.forEach(r => { r.shots += 1 + Math.floor(Math.random() * 3); if (g.b && Math.random() < 0.55) r.saves++; });
      go.forEach(r => { r.shots += 1 + Math.floor(Math.random() * 3); if (g.a && Math.random() < 0.55) r.saves++; });
      rate(gb); rate(go);
      games.push({ box: gb, oppBox: go });
      gb.forEach((r, i) => { const t = box[i]; t.goals += r.goals; t.assists += r.assists; t.saves += r.saves; t.shots += r.shots; t.rating += r.rating; });
      go.forEach((r, i) => { const t = oppBox[i]; t.goals += r.goals; t.assists += r.assists; t.saves += r.saves; t.shots += r.shots; t.rating += r.rating; });
    });
    const denom = Math.max(1, script.length);
    box.forEach(r => { r.rating = +(r.rating / denom).toFixed(1); });
    oppBox.forEach(r => { r.rating = +(r.rating / denom).toFixed(1); });
    return { box, oppBox, games };
  }

  function buildLiveSeries(opp, ev, plan) {
    const res = simulateSeries(opp, ev, plan, false);
    const ourPlayers = startersFor(plan);
    const oppPlayers = opponentPlayers(opp);
    const script = res.games.map(g => buildLiveGame(g, ourPlayers, oppPlayers));
    const boxes = buildLiveBoxes(script, ourPlayers, oppPlayers, res.won);
    const mvpRow = (res.won ? boxes.box : boxes.oppBox).slice().sort((a, b) => b.rating - a.rating)[0] || null;
    const mvp = mvpRow ? { ...mvpRow, team: res.won ? C.org : opp.name } : null;
    const bo = ev.type === 'major' || ev.type === 'worlds' ? 7 : 5;
    return {
      bo, need: Math.ceil(bo / 2), a: 0, b: 0, index: 0, nextEvent: 0, elapsed: 0, clock: 300,
      score: [0, 0], feed: [], games: [], script,
      box: boxes.box, oppBox: boxes.oppBox, gameBoxes: boxes.games,
      ourRoster: ourPlayers.map(p => ({ id: p.id, name: p.name, ovr: p.ovr })),
      oppRoster: oppPlayers.map(p => ({ name: p.name, ovr: p.ovr })),
      result: { ...res, box: boxes.box, mvp },
      speed: 1, paused: false, done: false, phase: 'play', hold: 0, breakT: 0, saveT: 0, boxTab: -1
    };
  }

  function startLiveSeries() {
    if (!C.match || C.match.finished) return;
    if (C.match.live) { view = 'live'; save(); draw(); return; }
    const ev = eventById(C.match.eventId);
    const opp = C.match.opponents[C.match.round];
    const starters = startersFor(C.match.plan);
    if (!ev || !opp || starters.length < 3) return;
    C.match.plan.starters = starters.map(p => p.id);
    C.match.live = buildLiveSeries(opp, ev, C.match.plan);
    view = 'live';
    save(); draw();
  }

  function startNextLiveGame(L) {
    L.index++;
    L.score = [0, 0]; L.elapsed = 0; L.clock = 300; L.feed = []; L.nextEvent = 0;
    L.phase = 'play'; L.breakT = 0; L.hold = 0;
  }

  function tickLive(realDt) {
    if (!C || !C.match || !C.match.live) return false;
    const L = C.match.live;
    if (L.done || L.paused) return false;
    if (L.hold > 0) { L.hold = Math.max(0, L.hold - realDt); return true; }
    if (L.breakT > 0) { L.breakT -= realDt; if (L.breakT <= 0) startNextLiveGame(L); return true; }
    const game = L.script[L.index];
    if (!game) { finishLiveSeries(); return true; }
    const step = Math.min(0.3, Math.max(0, realDt)) * (L.speed || 1) * 16;
    L.elapsed = Math.min(300, L.elapsed + step);
    L.clock = Math.max(0, 300 - L.elapsed);
    L.saveT = (L.saveT || 0) + Math.min(0.3, Math.max(0, realDt));
    if (L.saveT >= 2) { L.saveT = 0; save(); }
    while (L.nextEvent < game.events.length && game.events[L.nextEvent].elapsed <= L.elapsed) {
      const e = game.events[L.nextEvent++];
      if (e.type === 'GOAL') { L.score[e.team]++; L.hold = 0.85; }
      L.feed.unshift({ ...e, score: e.type === 'GOAL' ? [L.score[0], L.score[1]] : null });
    }
    if (L.elapsed >= 300 && L.nextEvent >= game.events.length) {
      const won = L.score[0] > L.score[1];
      L.games.push({ a: L.score[0], b: L.score[1], ot: !!game.ot, win: won });
      if (won) L.a++; else L.b++;
      if (L.a >= L.need || L.b >= L.need) { finishLiveSeries(); return true; }
      L.phase = 'break'; L.breakT = 1.6;
      save();
    }
    return true;
  }

  function finishLiveSeries() {
    const L = C.match && C.match.live;
    if (!L || L.done) return;
    const ev = eventById(C.match.eventId);
    const opp = C.match.opponents[C.match.round];
    if (!ev || !opp) return;
    L.done = true; L.phase = 'done';
    const games = L.result.games.map((g, i) => L.games[i] ? { ...L.games[i] } : { ...g });
    const res = { ...L.result, games, score: [L.a, L.b], won: L.a > L.b, box: L.box, mvp: L.result.mvp };
    C.match.results.push({ opponent: opp.name, ...res });
    recordSeries({ ...res, opponent: opp.name });
    C.match.last = { ...res, opponent: opp.name };
    L.result = res;
    save(); draw();
  }

  function skipLiveSeries() {
    const L = C.match && C.match.live;
    if (!L || L.done) return;
    L.games = L.result.games.map(g => ({ ...g }));
    L.a = L.result.score[0]; L.b = L.result.score[1];
    L.index = Math.max(0, L.games.length - 1);
    const last = L.games[L.index];
    L.score = last ? [last.a, last.b] : [0, 0];
    L.feed = [];
    finishLiveSeries();
  }

  function continueLive() {
    if (!C.match || !C.match.live || !C.match.live.done) return;
    const ev = eventById(C.match.eventId);
    const res = C.match.last;
    if (!ev || !res) return;
    if (res.won && C.match.round + 1 < C.match.opponents.length) {
      C.match.round++;
      C.match.plan = { style: C.match.plan.style, starters: C.match.plan.starters.slice() };
      C.match.live = null;
      startLiveSeries();
      return;
    }
    const place = res.won ? 1 : placementFor(ev.size, C.match.round, false);
    const last = C.match.last;
    C.match.live = null;
    finishEvent(place, ev, place === 1);
    C.match = { eventId: ev.id, round: 0, opponents: [], results: [], plan: { style: 'balanced', starters: [] }, finished: true, last, placement: place };
    view = 'matchday'; save(); draw();
  }

  function simToEndLive() {
    if (!C.match || !C.match.live) return;
    if (!C.match.live.done) skipLiveSeries();
    const ev = eventById(C.match.eventId);
    const res = C.match.last;
    if (!ev || !res) return;
    if (!res.won || C.match.round + 1 >= C.match.opponents.length) { continueLive(); return; }
    C.match.round++;
    C.match.live = null;
    C.match.plan = { style: C.match.plan.style, starters: C.match.plan.starters.slice() };
    quickSimEvent(ev, C.match);
  }

  function playSeries() {
    startLiveSeries();
  }

  function quickSimEvent(ev, current) {
    if (!ev || ev.played) return;
    if (C.match && C.match.live) {
      if (window.showToast) window.showToast('Finish the live series first.', 'warn');
      return;
    }
    if (!qualifiedFor(ev)) { ev.played = true; ev.skipped = true; save(); draw(); return; }
    if (C.match && !C.match.finished && C.match.eventId !== ev.id) {
      if (window.showToast) window.showToast('Finish the current event first.', 'warn');
      return;
    }
    const match = current && current.eventId === ev.id ? current : makeMatch(ev);
    match.live = null;
    match.results = match.results || [];
    match.round = match.round || 0;
    let place = ev.size === 16 ? 9 : 5;
    let last = match.last || null;
    while (match.round < match.opponents.length) {
      const opp = match.opponents[match.round];
      const res = simulateSeries(opp, ev, match.plan, true);
      match.results.push({ opponent: opp.name, ...res });
      recordSeries({ ...res, opponent: opp.name });
      last = { ...res, opponent: opp.name };
      if (!res.won) { place = placementFor(ev.size, match.round, false); break; }
      if (match.round + 1 >= match.opponents.length) { place = 1; break; }
      match.round++;
      match.plan = { style: match.plan.style, starters: match.plan.starters.slice() };
    }
    C.match = match;
    finishEvent(place, ev, place === 1);
    C.match = { eventId: ev.id, round: 0, opponents: [], results: match.results, plan: match.plan, finished: true, last, placement: place };
    view = 'matchday';
    save(); draw();
  }

  function skipToNextStop() {
    if (C.ended) return;
    if (C.match && C.match.live) { view = 'live'; draw(); return; }
    if (C.match && !C.match.finished) { view = 'matchday'; draw(); return; }
    const ev = nextEvent(C.day);
    const stop = ev ? ev.day : SEASON_DAYS - 1;
    advance(stop - C.day);
    if (C.match && C.match.finished) C.match = null;
    if (!C.match) {
      const due = eventOn(C.day);
      if (due && !due.played) { startEvent(due); return; }
    }
    if (C.match) { view = 'matchday'; draw(); }
    else draw();
  }

  function playNext() {
    if (C.ended) return;
    if (C.match && C.match.live) { view = 'live'; draw(); return; }
    if (C.match && !C.match.finished) { view = 'matchday'; draw(); return; }
    const ev = nextEvent(C.day);
    if (!ev) { advance(SEASON_DAYS - 1 - C.day); return; }
    advance(ev.day - C.day);
    if (C.match && C.match.finished) C.match = null;
    const again = nextEvent(C.day);
    if (again && again.day === C.day) startEvent(again);
    else draw();
  }

  /* ------------------------------ time ------------------------------ */

  function daysToNext(p) {
    const g = trainingGain(p);
    if (g <= 0) return 999;
    return Math.max(1, Math.ceil((1 - p.prog) / g));
  }

  function trainingGain(p) {
    const t = C.training;
    const age = p.age <= 20 ? 0.075 : p.age <= 23 ? 0.05 : p.age <= 25 ? 0.028 : p.age <= 27 ? 0.012 : -0.02;
    const obj = t.objective === 'evolve' ? 1.2 : t.objective === 'chemistry' ? 0.75 : 0.6;
    const intensity = t.intensity === 'hard' ? 1.3 : t.intensity === 'light' ? 0.7 : 1;
    const coach = 1 + (C.coach ? C.coach.bonus : 0);
    const facility = (1 + (C.facilities.training - 1) * 0.1) * (C.facilities.performance ? 1.15 : 1);
    const health = age < 0 && C.staff && C.staff.health ? 0.75 : 1;
    return (age * health / 7) * obj * intensity * coach * facility;
  }

  function applyTrainingDay() {
    const t = C.training;
    if (!t) return;
    let gain = 0;
    for (const p of C.players) {
      const g = trainingGain(p);
      gain += g;
      p.prog += g * (!p.starter && C.staff && C.staff.development ? 1.25 : 1);
      if (p.prog >= 1 && p.ovr < p.pot) {
        p.ovr = Math.min(p.pot, p.ovr + 1);
        ATTRS.forEach(a => { p.attrs[a] = clamp(p.attrs[a] + (a === t.focus ? 1 : 0), 35, 99); });
        p.prog = 0;
      } else if (p.prog <= -1 && p.ovr > 40) {
        p.ovr--;
        ATTRS.forEach(a => { p.attrs[a] = clamp(p.attrs[a] - 0.4, 35, 99); });
        p.prog = 0;
      }
    }
    t.cycleGain += gain;
    t.day++;
    if (t.day % 7 === 0) {
      const focus = t.focus;
      C.players.forEach(p => {
        p.attrs[focus] = clamp(p.attrs[focus] + 0.25, 35, 99);
        p.ovr = Math.max(p.ovr, meanAttr(p) < p.ovr ? p.ovr : meanAttr(p));
      });
      const scrim = t.scrims === 'heavy' ? 2 : t.scrims === 'even' ? 1 : 0.35;
      C.chemistry = clamp(C.chemistry + (t.objective === 'chemistry' ? 2 : 0.4) + scrim + (C.staff && C.staff.psychology ? 1 : 0), 0, 100);
      if (t.objective === 'recovery') C.players.forEach(p => { p.morale = clamp(p.morale + 2, 0, 100); });
      else if (t.intensity === 'hard') C.players.forEach(p => { p.morale = clamp(p.morale - 1, 0, 100); });
    }
    if (t.day > 28) endTrainingCycle();
  }

  function endTrainingCycle() {
    const gain = C.training.cycleGain;
    C.players.forEach(p => {
      p.ovr = Math.max(40, Math.min(p.pot, p.ovr));
      if (p.real || p.proStats) {
        // Researched pros keep their real attribute shape; training only shifts it toward the new overall.
        const shift = Math.round(p.ovr - meanAttr(p));
        ATTRS.forEach(a => { p.attrs[a] = clamp(Math.round(p.attrs[a] + shift), 35, 99); });
        p.archetype = p.role || p.archetype || 'All-Round';
      } else {
        p.attrs = attrsFor(p.id + 'cycle' + C.season + C.training.cycle, p.ovr);
        p.archetype = archetypeOf(p);
      }
    });
    C.news.unshift({ day: C.day, tag: 'Training', title: 'Cycle ' + C.training.cycle + ' report', body: 'The squad gained ' + gain.toFixed(2) + ' OVR. ' + (C.training.objective === 'chemistry' ? 'Chemistry is ' + Math.round(C.chemistry) + '%.' : 'The next cycle is planned.') });
    if (C.training.cycle >= 8) {
      C.training = freshTraining();
      C.training.cycle = 8;
    } else {
      C.training = { ...freshTraining(), cycle: C.training.cycle + 1 };
    }
  }

  function weeklyIncome() {
    return (C.sponsor ? C.sponsor.weekly : 0) + (C.staff && C.staff.commercial ? 1500 : 0);
  }

  function payday() {
    const income = weeklyIncome();
    const loans = (C.loans || []).reduce((s, l) => s + (l.weekly || 0), 0);
    const wages = wageBill() + staffCost() + upkeep() + loans;
    C.cash += income - wages;
    if (C.sponsor) C.sponsor.paid++;
    if (C.cash < 0) emergencyLoan();
  }

  function emergencyLoan() {
    const maxLoans = DIFFS[C.diff] ? DIFFS[C.diff].loans : 2;
    if ((C.loans || []).length >= maxLoans) { C.ended = 'bankrupt'; return; }
    const need = Math.ceil((-C.cash + 500000) / 100000) * 100000;
    C.cash += need;
    C.loans.push({ amount: need, left: C.diff === 'hard' ? 24 : C.diff === 'easy' ? 64 : 48, weekly: Math.round(need / (C.diff === 'hard' ? 24 : C.diff === 'easy' ? 64 : 48)) });
    C.news.unshift({ day: C.day, tag: 'Finance', title: 'Emergency loan taken', body: fullMoney(need) + ' from the bank. Repay it within ' + C.loans[C.loans.length - 1].left + ' weeks.' });
  }

  function advance(days) {
    if (!C || C.ended) return;
    if (C.match && C.match.live) { view = 'live'; draw(); return; }
    if (C.match && !C.match.finished) { view = 'matchday'; draw(); return; }
    const due = eventOn(C.day);
    if (due && !due.played) { view = 'matchday'; startEvent(due); return; }
    days = Math.max(0, Math.min(days, SEASON_DAYS - C.day));
    for (let i = 0; i < days; i++) {
      if (C.ended) break;
      C.day++;
      const t = C.training;
      if (t) applyTrainingDay();
      if (C.day % 7 === 0) {
        payday();
        if (C.loans.length) {
          C.loans.forEach(l => { l.left--; });
          C.loans = C.loans.filter(l => l.left > 0);
        }
      }
      const ev = eventOn(C.day);
      if (ev && !ev.played) break;
      if (C.day >= SEASON_DAYS - 1) break;
    }
    if (C.day >= SEASON_DAYS - 1 && !C.ended) { view = 'review'; seasonReview(); }
    if (C.ended) view = 'review';
    save();
    draw();
  }

  /* ------------------------------ season ------------------------------ */

  function seasonReview() {
    const b = C.board;
    if (!b) return null;
    const done = (C.history || []).find(h => h.season === C.season);
    if (done) return done;
    const goal = b.goals[0].label;
    const cls = goal === 'A Worlds top 4' ? C.best.worlds <= 4
      : goal === 'Reach a Major' ? !!C.best.major
      : goal === 'Reach a Regional final' ? C.best.regional <= 2
      : C.best.regional <= 8;
    const money = (C.transfer.in - C.transfer.out) <= b.goals[1].limit;
    const squad = b.goals[2].keep.every(n => C.players.some(p => p.name === n));
    const effects = [];
    let conf = b.confidence;
    if (cls) { conf += 14; effects.push('Classification met: +14 confidence'); }
    else { conf -= 28; effects.push('Classification missed: −28 confidence'); }
    if (money) { conf += 6; effects.push('Money goal met: +6 confidence'); }
    else { conf -= 9; effects.push('Money goal missed: −9 confidence'); }
    if (squad) { conf += 6; effects.push('Squad goal met: +6 confidence'); }
    else { conf -= 9; effects.push('Squad goal missed: −9 confidence'); }
    conf = clamp(conf, 0, 100);
    b.confidence = conf;
    b.goals[0].met = cls; b.goals[1].met = money; b.goals[2].met = squad;
    const prize = cls ? Math.round(C.budget * 0.17) : 0;
    const squadPrize = squad ? Math.round(C.budget * 0.064) : 0;
    const budgetDelta = (cls ? 0.05 : -0.05) + (money ? 0.05 : -0.05);
    C.cash += prize + squadPrize;
    const wasWarned = !!b.warned;
    const sacked = conf < 25 && C.mode === 'takeover' && C.season >= 2 && wasWarned;
    if (conf < 25 && !wasWarned) effects.push('Warning issued: the board expects a response next season');
    const result = { season: C.season, cls, money, squad, conf, effects, prize, squadPrize, budgetDelta, sacked };
    C.history.push(result);
    if (result.sacked) C.ended = 'sacked';
    C.board.warned = conf < 40;
    C.board.ultimatum = conf < 25;
    archiveSeason();
    return result;
  }

  function logPlayer(p, text) {
    if (!p) return;
    (p.log = p.log || []).unshift({ season: C.season, day: C.day, text });
    p.log.length = Math.min(p.log.length, 30);
  }

  function nextSeason() {
    if (!C) return;
    const review = C.history[C.history.length - 1] || null;
    if (C.ended) return;
    const oldConfidence = C.board ? C.board.confidence : 70;
    C.season++;
    C.day = 0;
    C.points = 0;
    C.seasonPoints = 0;
    C.match = null;
    C.training = freshTraining();
    C.events = buildEvents(C.region, C.season);
    C.best = { regional: 99, major: false, worlds: 99 };
    C.seasonStats = emptySeasonStats();
    C.transfer = { in: 0, out: 0 };
    C.players.forEach(p => {
      (p.career = p.career || []).push({ season: C.season - 1, club: C.org, age: p.age, ovr: p.ovr, pot: p.pot, wage: p.wage, series: p.stats.series, games: p.stats.games, goals: p.stats.goals, assists: p.stats.assists, saves: p.stats.saves, shots: p.stats.shots || 0, mvp: p.stats.mvp, rating: p.stats.rating, wins: p.stats.wins || 0, gameWins: p.stats.gameWins || 0 });
      const ovrBefore = p.ovr;
      p.age++;
      const growth = p.age <= 20 ? 2 : p.age <= 23 ? 1 : p.age <= 26 ? 0 : -1;
      p.ovr = clamp(p.ovr + growth, 40, 99);
      p.pot = clamp(Math.max(p.pot, p.ovr), 40, 99);
      if (p.real || p.proStats) {
        const shift = Math.round(p.ovr - meanAttr(p));
        ATTRS.forEach(a => { p.attrs[a] = clamp(Math.round(p.attrs[a] + shift), 35, 99); });
        p.archetype = p.role || p.archetype || 'All-Round';
      } else {
        p.attrs = attrsFor(p.id + 'season' + C.season, p.ovr);
        p.archetype = archetypeOf(p);
      }
      p.stats = { series: 0, games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvp: 0, rating: 0, wins: 0, gameWins: 0 };
      p.until = p.until || C.season;
      if (p.ovr !== ovrBefore) logPlayer(p, 'Season ' + C.season + ': overall ' + (p.ovr > ovrBefore ? 'rose' : 'fell') + ' from ' + ovrBefore + ' to ' + p.ovr);
    });
    const replacementRating = clamp(teamRating() - 2, 55, 94);
    const keep = C.players.filter(p => p.until >= C.season);
    const left = C.players.filter(p => p.until < C.season);
    if (left.length) C.news.unshift({ day: 0, tag: 'Squad', title: left.map(p => p.name).join(', ') + ' left the club', body: 'Their contracts expired. The assistant manager will look for replacements.' });
    C.players = keep;
    const usedNames = new Set(C.players.map(p => p.name));
    while (C.players.length < 3) {
      const seed = 'repl' + C.season + C.players.length;
      const p = makePlayer(seed, uniqueAgentName(seed, usedNames), replacementRating, 18 + rnd(seed + 'age', 0, 7), 'Free agent', { starter: true, until: C.season + 1 });
      C.players.push(p);
      C.news.unshift({ day: 0, tag: 'Squad', title: p.name + ' joins the club', body: 'A free-agent replacement, ' + p.ovr + ' overall.' });
    }
    C.players.forEach((p, i) => { p.starter = i < 3; });
    const diff = DIFFS[C.diff] || DIFFS.normal;
    const lastReview = C.history[C.history.length - 1];
    const delta = lastReview && lastReview.season === C.season - 1 ? (lastReview.budgetDelta || 0) : 0;
    const base = Math.round((wageBill() * 19 + 550000) * diff.budget * (1 + delta));
    C.budget = Math.round(base * (0.9 + C.board.confidence / 500) / 100000) * 100000;
    C.cash += C.budget;
    C.ceiling = Math.round(wageBill() * 1.25 / 1000) * 1000;
    C.board = makeBoard();
    C.board.confidence = oldConfidence;
    C.board.warned = oldConfidence < 40;
    C.board.ultimatum = oldConfidence < 25;
    C.sponsor = { name: pick('sponsor' + C.season, SPONSORS), weekly: Math.round(wageBill() * 0.058 / 1000) * 1000, until: C.season + 1, goal: 'Qualify for 3 Majors', paid: 0 };
    C.market = buildMarket();
    C.inbox.unshift({ day: 0, from: 'The Board', title: 'Season ' + C.season + ' begins', body: 'New mandate: ' + C.board.goals.map(g => g.label).join('; ') + '.' });
    view = 'hq';
    save();
    draw();
  }

  /* ------------------------------ actions ------------------------------ */

  let profileId = null, profileBack = 'squad', profileTab = 'overview', profileStack = [];
  function setView(v) {
    if (C && C.match && C.match.live && v !== 'live' && v !== 'profile') {
      if (window.showToast) window.showToast('Finish the live series first.', 'warn');
      return;
    }
    if (v === 'hq' && C && C.match && C.match.finished) C.match = null;
    view = v;
    draw();
  }
  function setSetup(patch) { setup = Object.assign(setup || defaultSetup(), patch); draw(); }

  function chooseTeam(name) {
    setup.team = name;
    setup.step = 'team';
    draw();
  }
  function freeSlot() { return [1, 2, 3].find(n => !loadSlot(n)) || 0; }
  function beginTakeover() {
    if (!setup.team) return;
    const n = setup.slot || freeSlot();
    if (!n) { if (window.showToast) window.showToast('All three save slots are full. Delete a save first.', 'warn'); return; }
    takeOver(setup.team, { manager: setup.manager, nat: setup.nat, diff: setup.diff, slot: n });
    view = 'hq'; draw();
  }
  function beginFound() {
    if (!setup.found.name.trim()) { if (window.showToast) window.showToast('Give the club a name.', 'warn'); return; }
    const n = setup.slot || freeSlot();
    if (!n) { if (window.showToast) window.showToast('All three save slots are full. Delete a save first.', 'warn'); return; }
    foundClub({ found: setup.found, manager: setup.manager, nat: setup.nat, diff: setup.diff, region: setup.region || 'NA', slot: n });
    view = 'hq'; draw();
  }

  function toggleStarter(id) {
    const p = C.players.find(x => x.id === id);
    if (!p) return;
    const starters = C.players.filter(x => x.starter);
    if (p.starter) {
      if (starters.length <= MIN_START) { if (window.showToast) window.showToast('You need three starters.', 'warn'); return; }
      p.starter = false;
    } else {
      if (starters.length >= 3) {
        const drop = starters.slice().sort((a, b) => a.ovr - b.ovr)[0];
        drop.starter = false;
      }
      p.starter = true;
    }
    save(); draw();
  }

  function transferWindowOpen() { return C.day <= 13 || (C.day >= 112 && C.day <= 125); }
  function ensureStarters() {
    if (!C || C.players.length < 3) return;
    while (C.players.filter(p => p.starter).length < 3) {
      const next = C.players.filter(p => !p.starter).sort((a, b) => b.ovr - a.ovr)[0];
      if (!next) break;
      next.starter = true;
    }
  }

  // Short researched bio for the offer modal: role, real per-game stats and season-by-season history.
  function proBioHtml(p) {
    if (!p || (!p.real && !p.proStats && !(Array.isArray(p.history) && p.history.length))) return '';
    const tags = Array.isArray(p.tags) ? p.tags : [];
    const st = p.proStats;
    const num = (v, d) => Number.isFinite(Number(v)) ? Number(v).toFixed(d == null ? 2 : d) : '—';
    const lines = [];
    if (st && st.games) {
      lines.push(num(st.goalsPerGame) + ' goals · ' + num(st.assistsPerGame) + ' assists · ' + num(st.savesPerGame) + ' saves per game');
      lines.push(num(st.shootingPct, 1) + '% shooting · ' + num(st.rating) + ' rating · ' + st.games + ' games');
    }
    const history = (Array.isArray(p.history) ? p.history : []).slice(0, 5);
    return '<div class="card-note" style="margin:6px 0 10px">' +
      '<b>' + esc(p.role || p.archetype || 'All-Round') + '</b>' + (tags.length ? ' · ' + tags.map(t => esc(t)).join(' · ') : '') +
      (lines.length ? '<br>' + lines.join('<br>') : '<br>No public match stats; ratings follow the overall.') +
      (history.length ? '<br><b>Career</b><br>' + history.map(h => esc(h.season) + ' · ' + esc(h.team) + ' · ' + (h.overall != null ? h.overall : '—') + (h.estimated ? ' est.' : '')).join('<br>') : '') +
      '</div>';
  }

  function offerFor(p) {
    if (!transferWindowOpen() && !p.isCoach) { if (window.showToast) window.showToast('The transfer window is closed.', 'warn'); return; }
    const isCoach = !!p.isCoach;
    const fee = p.fee || 0;
    if (isCoach && C.coach) { if (window.showToast) window.showToast('You already have a head coach.', 'warn'); return; }
    if (!isCoach && C.players.length >= MAX_SQUAD) { if (window.showToast) window.showToast('Your squad is full (' + MAX_SQUAD + ').', 'warn'); return; }
    if (!isCoach && C.players.some(x => x.name === p.name)) { if (window.showToast) window.showToast('That player is already at the club.', 'warn'); return; }
    const wage = Math.round((p.wage || wageFor(p.ovr)) * (p.morale < 40 ? 1.15 : 1) / 100) * 100;
    if (window.openModal) {
      window.openModal({
        title: (isCoach ? 'Hire ' : 'Sign ') + p.name,
        html: '<p class="card-note">' + p.ovr + ' overall · ' + (p.age || '—') + 'y · ' + esc(p.archetype || 'Coach') + ' · ' + esc(p.origin || 'Free agent') + '.<br>' +
          (fee ? 'Fee ' + fullMoney(fee) + '. ' : 'No transfer fee. ') + 'Cash ' + fullMoney(C.cash) + '.</p>' +
          proBioHtml(p) +
          '<label class="card-note">Weekly wage ($)</label><input id="rdWage" class="input" inputmode="numeric" value="' + wage + '" />' +
          '<label class="card-note" style="margin-top:8px">Contract length</label><select id="rdYears" class="input"><option value="1">1 season</option><option value="2" selected>2 seasons</option><option value="3">3 seasons</option></select>',
        buttons: [
          { label: 'Cancel', onClick: window.closeModal },
          { label: isCoach ? 'Hire' : 'Sign', class: 'btn-primary', onClick: () => confirmSign(p, fee) }
        ]
      });
    }
  }

  function confirmSign(p, fee) {
    const wage = Math.round(Number((document.getElementById('rdWage') || {}).value) || 0);
    const years = Number((document.getElementById('rdYears') || {}).value) || 2;
    if (window.closeModal) window.closeModal();
    if (!transferWindowOpen() && !p.isCoach) { if (window.showToast) window.showToast('The transfer window is closed.', 'warn'); return; }
    if (fee > C.cash) { if (window.showToast) window.showToast('You cannot afford the ' + fullMoney(fee) + ' fee.', 'warn'); return; }
    if (wage < p.wage * 0.95) { if (window.showToast) window.showToast(p.name + ' wants about ' + fullMoney(p.wage) + ' a week.', 'warn'); return; }
    if (p.isCoach) {
      if (C.coach) { if (window.showToast) window.showToast('You already have a coach.', 'warn'); return; }
      C.coach = { ...p, isCoach: true, wage, until: C.season + years - 1 };
      delete C.coach.isCoach;
    } else {
      if (C.players.length >= MAX_SQUAD) { if (window.showToast) window.showToast('Your squad is full (' + MAX_SQUAD + ').', 'warn'); return; }
      C.players.push({ ...p, wage, until: C.season + years - 1, starter: C.players.filter(x => x.starter).length < 3, fee: 0, origin: C.org, joined: { season: C.season, day: C.day, from: p.origin || 'Free agent', fee } });
      logPlayer(C.players[C.players.length - 1], 'Signed from ' + (p.origin || 'free agency') + (fee ? ' for ' + fullMoney(fee) : ' on a free') + ', ' + fullMoney(wage) + ' a week until season ' + (C.season + years - 1));
    }
          C.cash -= fee;
    if (fee) C.transfer.in += fee;
    ensureStarters();
    C.market.free = C.market.free.filter(x => x.id !== p.id);
    C.market.signed = C.market.signed.filter(x => x.id !== p.id);
    C.market.coaches = C.market.coaches.filter(x => x.id !== p.id);
    C.news.unshift({ day: C.day, tag: 'Transfer', title: p.name + (fee ? ' signs for ' + fullMoney(fee) : ' joins on a free'), body: (p.isCoach ? 'The new head coach. ' : '') + fullMoney(wage) + ' a week until season ' + (C.season + years - 1) + '.' });
    C.ceiling = Math.max(C.ceiling, Math.round(wageBill() * 1.2 / 1000) * 1000);
    save(); draw();
    if (window.showToast) window.showToast(p.name + ' signed.', 'success');
  }

  function renew(id) {
    const p = C.players.find(x => x.id === id) || (C.coach && C.coach.id === id ? C.coach : null);
    if (!p) return;
    const ask = Math.round(Math.max(p.wage, wageFor(p.ovr)) * (p.morale < 40 ? 1.12 : 1) / 100) * 100;
    if (window.openModal) window.openModal({
      title: 'Renew ' + p.name,
      html: '<p class="card-note">Currently ' + fullMoney(p.wage) + ' a week until season ' + p.until + '. He wants about ' + fullMoney(ask) + '.</p>' +
        '<label class="card-note">Weekly wage ($)</label><input id="rdWage" class="input" inputmode="numeric" value="' + ask + '" />' +
        '<label class="card-note" style="margin-top:8px">Contract length</label><select id="rdYears" class="input"><option value="1">1 season</option><option value="2" selected>2 seasons</option><option value="3">3 seasons</option></select>',
      buttons: [{ label: 'Cancel', onClick: window.closeModal }, { label: 'Offer', class: 'btn-primary', onClick: () => {
        const wage = Math.round(Number((document.getElementById('rdWage') || {}).value) || 0);
        const years = Number((document.getElementById('rdYears') || {}).value) || 2;
        if (window.closeModal) window.closeModal();
        if (wage < ask * 0.95) { if (window.showToast) window.showToast(p.name + ' wants about ' + fullMoney(ask) + ' a week.', 'warn'); return; }
        p.wage = wage; p.until = Math.max(p.until, C.season) + years; logPlayer(p, 'Contract renewed: ' + fullMoney(wage) + ' a week until season ' + p.until); save(); draw();
        if (window.showToast) window.showToast(p.name + ' signed until season ' + p.until + '.', 'success');
      } }]
    });
  }

  function release(id) {
    if (C.match && !C.match.finished) { if (window.showToast) window.showToast('Finish the current matchday first.', 'warn'); return; }
    const p = C.players.find(x => x.id === id);
    if (!p) return;
    if (C.players.length <= MIN_START) { if (window.showToast) window.showToast('You need at least three players.', 'warn'); return; }
    const cost = Math.round(p.wage * Math.max(1, p.until - C.season) / 100) * 100 * 2;
    if (window.openModal) window.openModal({
      title: 'Release ' + p.name + '?',
      html: '<p class="card-note">The pay-off costs ' + fullMoney(cost) + ' from the cash balance.</p>',
      buttons: [{ label: 'Keep', onClick: window.closeModal }, { label: 'Release', class: 'btn-primary', onClick: () => {
        if (window.closeModal) window.closeModal();
        if (cost > C.cash) { if (window.showToast) window.showToast('You cannot afford the pay-off.', 'warn'); return; }
        C.cash -= cost;
        C.players = C.players.filter(x => x.id !== id);
        ensureStarters();
        C.news.unshift({ day: C.day, tag: 'Squad', title: p.name + ' released', body: 'The club paid ' + fullMoney(cost) + ' to end the contract.' });
        save(); draw();
      } }]
    });
  }

  function sell(id) {
    if (C.match && !C.match.finished) { if (window.showToast) window.showToast('Finish the current matchday first.', 'warn'); return; }
    if (!transferWindowOpen()) { if (window.showToast) window.showToast('The transfer window is closed.', 'warn'); return; }
    const p = C.players.find(x => x.id === id);
    if (!p) return;
    if (C.players.length <= 3) { if (window.showToast) window.showToast('You need at least three players.', 'warn'); return; }
    const fee = Math.round(valueOf(p.ovr) * (0.8 + rnd(p.id + 'sell' + C.season, 0, 30) / 100) / 1000) * 1000;
    if (window.openModal) window.openModal({
      title: 'Sell ' + p.name + '?',
      html: '<p class="card-note">An offer of <b>' + fullMoney(fee) + '</b> is on the table.</p>',
      buttons: [{ label: 'Keep', onClick: window.closeModal }, { label: 'Accept', class: 'btn-primary', onClick: () => {
        if (window.closeModal) window.closeModal();
        C.cash += fee; C.transfer.out += fee;
        C.players = C.players.filter(x => x.id !== id);
        ensureStarters();
        C.news.unshift({ day: C.day, tag: 'Transfer', title: p.name + ' sold for ' + fullMoney(fee), body: 'The money goes into the club cash.' });
        save(); draw();
      } }]
    });
  }

  function toggleStaff(key) {
    C.staff[key] = !C.staff[key];
    save(); draw();
  }
  function upgradePerformance() {
    if (C.facilities.performance) return;
    const cost = 90000;
    if (C.cash < cost) { if (window.showToast) window.showToast('Not enough cash for the performance centre.', 'warn'); return; }
    C.cash -= cost; C.facilities.performance = 1;
    C.news.unshift({ day: C.day, tag: 'Club', title: 'Performance centre built', body: 'The board signs the flagship project. +15% training.' });
    save(); draw();
  }
  function requestLoan() {
    const max = Math.round(C.budget * 0.2 / 100000) * 100000;
    if (C.loans.length >= (DIFFS[C.diff] ? DIFFS[C.diff].loans : 2)) { if (window.showToast) window.showToast('No more loans available on this difficulty.', 'warn'); return; }
    C.cash += max;
    C.loans.push({ amount: max, left: C.diff === 'hard' ? 24 : C.diff === 'easy' ? 64 : 48, weekly: Math.round(max / (C.diff === 'hard' ? 24 : C.diff === 'easy' ? 64 : 48)) });
    C.news.unshift({ day: C.day, tag: 'Finance', title: 'Bank loan taken', body: fullMoney(max) + ' borrowed.' });
    save(); draw();
  }

  function setTraining(field, value) { C.training[field] = value; save(); draw(); }
  function setPlanStyle(style) {
    if (!C.match) return;
    if (C.match.live) { if (window.showToast) window.showToast('The plan is locked while the series is underway.', 'warn'); return; }
    C.match.plan.style = style; save(); draw();
  }
  function setPlanStarter(id) {
    if (!C.match) return;
    if (C.match.live) { if (window.showToast) window.showToast('The plan is locked while the series is underway.', 'warn'); return; }
    const list = C.match.plan.starters;
    if (list.includes(id)) {
      if (list.length <= 3) { if (window.showToast) window.showToast('Pick three starters.', 'warn'); return; }
      C.match.plan.starters = list.filter(x => x !== id);
    } else {
      if (list.length >= 3) list.shift();
      list.push(id);
    }
    save(); draw();
  }

  function markRead(i) {
    if (C.inbox[i]) { C.inbox[i].read = true; save(); draw(); }
  }

  function exportSave() {
    if (!C) return;
    const data = JSON.stringify(C, null, 2);
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      a.download = 'road-to-worlds-' + String(C.org || 'career').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-s' + C.season + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      if (window.showToast) window.showToast('Backup downloaded.', 'success');
    } catch (e) { if (window.showToast) window.showToast('Could not create the backup file.', 'warn'); }
  }
  function importSave() {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = () => {
      const f = input.files && input.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const warn = m => { if (window.showToast) window.showToast(m, 'warn'); };
        let data;
        try { data = JSON.parse(String(r.result)); } catch (e) { return warn('That file is not a valid backup.'); }
        if (!data || data.version !== VERSION || !Array.isArray(data.players) || !data.org || !data.market) return warn('That file is not a Road to Worlds career.');
        let n = [1, 2, 3].find(i => !loadSlot(i));
        if (!n) return warn('All three save slots are full. Delete one first.');
        data.slot = n;
        try { localStorage.setItem(storageKey(n), JSON.stringify(data)); } catch (e) { return warn('Could not store the career in this browser.'); }
        if (window.showToast) window.showToast('Imported into slot ' + n + '.', 'success');
        if (openSlot(n)) draw(); else warn('The imported career could not be opened.');
      };
      r.readAsText(f);
    };
    input.click();
  }

  function quit() { save(); C = null; slot = null; setup = defaultSetup(); view = 'hq'; draw(); }

  function action(el) {
    const act = el.dataset.act;
    if (!act) return;
    if (act === 'setup-mode') { setSetup({ mode: el.dataset.mode, step: el.dataset.mode === 'found' ? 'found' : 'takeover' }); return; }
    if (act === 'setup-region') { setSetup({ region: el.dataset.id, team: null }); return; }
    if (act === 'setup-team') { chooseTeam(el.dataset.name); return; }
    if (act === 'setup-next') {
      if (setup.mode === 'found') {
        const nameEl = document.getElementById('rdClub');
        const tagEl = document.getElementById('rdTag');
        const regEl = document.getElementById('rdRegion');
        const colEl = document.getElementById('rdColor');
        setup.found = {
          name: (nameEl ? nameEl.value : '').trim() || 'New Club',
          tag: ((tagEl ? tagEl.value : '') || 'NEW').trim().toUpperCase().slice(0, 3),
          color: colEl ? colEl.value : 'hsl(18 85% 55%)'
        };
        if (regEl) setup.region = regEl.value;
      }
      setup.step = 'details';
      draw();
      return;
    }
    if (act === 'setup-back') { setup.step = setup.mode === 'found' ? 'choose' : 'takeover'; draw(); return; }
    if (act === 'setup-start') {
      const name = (document.getElementById('rdManager') || {}).value || '';
      const nat = (document.getElementById('rdNat') || {}).value || 'us';
      const diff = (document.querySelector('input[name="rdDiff"]:checked') || {}).value || 'normal';
      setup.manager = name.trim(); setup.nat = nat; setup.diff = diff;
      if (setup.mode === 'found') beginFound(); else beginTakeover();
      return;
    }
    if (act === 'slot-open') { if (openSlot(Number(el.dataset.slot))) { draw(); } return; }
    if (act === 'slot-delete') {
      const n = Number(el.dataset.slot);
      if (window.confirm && !window.confirm('Delete save slot ' + n + '? This cannot be undone.')) return;
      deleteSlot(n); setup = setup || defaultSetup(); draw(); return;
    }
    if (act === 'go') { if (el.dataset.view === 'calendar') C.calOffset = 0; setView(el.dataset.view); return; }
    if (act === 'cal-month') { C.calOffset = (C.calOffset || 0) + (Number(el.dataset.n) || 0); draw(); return; }
    if (act === 'back-hq') { if (C.match && C.match.finished) C.match = null; setView('hq'); return; }
    if (act === 'exit') { quit(); return; }
    if (act === 'day') { advance(1); return; }
    if (act === 'jump') { advance(Number(el.dataset.n) || 0); return; }
    if (act === 'skip') { skipToNextStop(); return; }
    if (act === 'play') { playNext(); return; }
    if (act === 'event-start') { const ev = C.events.find(e => e.id === el.dataset.id); startEvent(ev); return; }
    if (act === 'event-quick') { const ev = C.events.find(e => e.id === el.dataset.id); quickSimEvent(ev); return; }
    if (act === 'series-play') { playSeries(); return; }
    if (act === 'series-sim') { const ev = C.events.find(e => e.id === (C.match && C.match.eventId)); if (ev) quickSimEvent(ev, C.match); return; }
    if (act === 'live-pause') { if (C.match && C.match.live) { C.match.live.paused = !C.match.live.paused; save(); draw(); } return; }
    if (act === 'live-speed') { if (C.match && C.match.live) { C.match.live.speed = Number(el.dataset.speed) || 1; save(); draw(); } return; }
    if (act === 'live-skip') { skipLiveSeries(); return; }
    if (act === 'live-sim-end') { simToEndLive(); return; }
    if (act === 'live-continue') { continueLive(); return; }
    if (act === 'live-box') { if (C.match && C.match.live) { C.match.live.boxTab = Number(el.dataset.i); save(); draw(); } return; }
    if (act === 'live-player') { if (C.match && C.match.live) { C.match.live.playerTab = Number(el.dataset.i) || 0; save(); draw(); } return; }
    if (act === 'style') { setPlanStyle(el.dataset.id); return; }
    if (act === 'starter') { setPlanStarter(el.dataset.id); return; }
    if (act === 'squad-start') { toggleStarter(el.dataset.id); return; }
    if (act === 'offer') {
      const id = el.dataset.id;
      const p = C.market.free.find(x => x.id === id) || C.market.signed.find(x => x.id === id) || C.market.coaches.find(x => x.id === id);
      if (p) offerFor(p);
      return;
    }
    if (act === 'profile') {
      if (view === 'profile') { if (profileId && profileId !== el.dataset.id) profileStack.push(profileId); }
      else { profileStack = []; profileBack = view; }
      profileId = el.dataset.id; profileTab = 'overview'; setView('profile'); return;
    }
    if (act === 'profile-back') {
      if (profileStack.length) { profileId = profileStack.pop(); profileTab = 'overview'; draw(); return; }
      setView(profileBack || 'squad'); return;
    }
    if (act === 'ptab') { profileTab = el.dataset.tab || 'overview'; draw(); return; }
    if (act === 'renew') { renew(el.dataset.id); return; }
    if (act === 'release') { release(el.dataset.id); return; }
    if (act === 'sell') { sell(el.dataset.id); return; }
    if (act === 'market-tab') { C.market.tab = el.dataset.tab; draw(); return; }
    if (act === 'market-region') { C.market.region = el.dataset.id; draw(); return; }
    if (act === 'market-sort') { C.market.sort = el.dataset.id; draw(); return; }
    if (act === 'train') { setTraining(el.dataset.field, el.dataset.id); return; }
    if (act === 'staff') { toggleStaff(el.dataset.id); return; }
    if (act === 'upgrade') { upgradePerformance(); return; }
    if (act === 'loan') { requestLoan(); return; }
    if (act === 'advance-season') { nextSeason(); return; }
    if (act === 'export') { exportSave(); return; }
    if (act === 'import') { importSave(); return; }
    if (act === 'inbox') {
      const i = Number(el.dataset.i);
      const m = C.inbox[i];
      if (!m) return;
      m.read = true;
      save();
      if (window.openModal) window.openModal({ title: m.title, html: '<p class="card-note">' + esc(m.from) + ' · ' + fmtDate(m.day) + '</p><p>' + esc(m.body) + '</p>', buttons: [{ label: 'Close', class: 'btn-primary', onClick: () => { window.closeModal(); draw(); } }] });
      return;
    }
    if (act === 'full-feed') { view = 'inbox'; draw(); return; }
    if (act === 'new-career') { C = null; setup = defaultSetup(); draw(); return; }
  }

  function draw() {
    if (window.RD && typeof window.RD.paint === 'function') window.RD.paint();
  }

  window.RD = {
    get C() { return C; }, get view() { return view; }, get setup() { return setup; }, get slot() { return slot; },
    set view(v) { view = v; },
    get profileId() { return profileId; }, set profileId(v) { profileId = v; }, get profileTab() { return profileTab; }, get profileDepth() { return profileStack.length; }, get profileBack() { return profileBack; },
    set slot(v) { slot = v; },
    REGIONS, DIFFS, STYLES, ATTRS, NATIONS, STAFF, CUPS, SPONSORS, SEASON_DAYS, MAX_SQUAD,
    helpers: { esc, money, fullMoney, fmtDate, fmtMonth, dateOf, dow, dayIndexFromMonthStart, monthLength, ord, clamp, hash, rnd, pick, crest, regionName, teamOf, regionTeams, regionPool, regionRank, ovrOf, wageFor, valueOf, teamRating, wageBill, staffCost, weeklyIncome, upkeep, statusOf, chemistryLabel, boardProgress, nextEvent, qualifiedFor, pointsFor, prizeFor, daysToNext, squadOf, archiveOf, careerTotals, seasonRows, archiveSeason },
    action, draw, save, boot, slotInfo, openSlot, startEvent, playSeries, quickSimEvent, advance, playNext, skipToNextStop, nextSeason, seasonReview, tickLive,
    setView, setSetup, chooseTeam, setTraining, toggleStaff, upgradePerformance, requestLoan, exportSave, quit, markRead,
    getTeamRating: teamRating
  };
  boot();
})();
