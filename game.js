'use strict';

/* ============================== DATA ============================== */

const SAVE_KEY = 'rl-career-save-v1';

const RANKS = [
  { name: 'Bronze I', min: 0, color: '#cd7f32' },
  { name: 'Bronze II', min: 120, color: '#cd7f32' },
  { name: 'Bronze III', min: 240, color: '#cd7f32' },
  { name: 'Silver I', min: 360, color: '#c8d2de' },
  { name: 'Silver II', min: 480, color: '#c8d2de' },
  { name: 'Silver III', min: 600, color: '#c8d2de' },
  { name: 'Gold I', min: 720, color: '#ffd54a' },
  { name: 'Gold II', min: 840, color: '#ffd54a' },
  { name: 'Gold III', min: 960, color: '#ffd54a' },
  { name: 'Platinum I', min: 1080, color: '#7fe3ff' },
  { name: 'Platinum II', min: 1200, color: '#7fe3ff' },
  { name: 'Platinum III', min: 1320, color: '#7fe3ff' },
  { name: 'Diamond I', min: 1440, color: '#5aa9ff' },
  { name: 'Diamond II', min: 1560, color: '#5aa9ff' },
  { name: 'Diamond III', min: 1680, color: '#5aa9ff' },
  { name: 'Champion I', min: 1800, color: '#b06bff' },
  { name: 'Champion II', min: 1920, color: '#b06bff' },
  { name: 'Champion III', min: 2040, color: '#b06bff' },
  { name: 'Grand Champion I', min: 2160, color: '#ff5fa2' },
  { name: 'Grand Champion II', min: 2280, color: '#ff5fa2' },
  { name: 'Grand Champion III', min: 2400, color: '#ff5fa2' },
  { name: 'Supersonic Legend', min: 2520, color: '#ff8a3d' },
  { name: 'Pro League', min: 2760, color: '#ff4b4b' },
  { name: 'RLCS Challenger', min: 3000, color: '#ff2e88' },
  { name: 'RLCS Pro', min: 3300, color: '#ffd700' },
  { name: 'World Champion', min: 3700, color: '#fff36b' }
];

const ATTRS = [
  { key: 'speed', label: 'Speed', icon: '⚡', desc: 'Boost routes, rotations and ground speed.' },
  { key: 'aerial', label: 'Aerial', icon: '🛩️', desc: 'Air control, double jumps and aerial shots.' },
  { key: 'shooting', label: 'Shooting', icon: '🎯', desc: 'Power, placement and finishing ability.' },
  { key: 'defense', label: 'Defense', icon: '🛡️', desc: 'Saves, clears and defensive positioning.' },
  { key: 'boost', label: 'Boost Mgmt', icon: '⛽', desc: 'Pad pickup routes and boost conservation.' },
  { key: 'teamwork', label: 'Teamwork', icon: '🤝', desc: 'Rotations, passes and communication.' }
];

const DRILLS = [
  { id: 'freeplay', name: 'Free Play', icon: '🏟️', attr: null, gain: 1, energy: 15, xp: 25, level: 1, desc: 'General practice. Small gains across every attribute.' },
  { id: 'aerial', name: 'Aerial Package', icon: '🛩️', attr: 'aerial', gain: 3, energy: 20, xp: 35, level: 1, desc: 'Air control drills and high aerial finishes.' },
  { id: 'shooting', name: 'Shooting Range', icon: '🎯', attr: 'shooting', gain: 3, energy: 20, xp: 35, level: 1, desc: 'Repetition on power shots and placement.' },
  { id: 'defense', name: 'Defense Drill', icon: '🛡️', attr: 'defense', gain: 3, energy: 20, xp: 35, level: 2, desc: 'Save positioning, backboard reads and clears.' },
  { id: 'boost', name: 'Boost Pad Run', icon: '⛽', attr: 'boost', gain: 3, energy: 18, xp: 30, level: 3, desc: 'Optimize your path around the small pads.' },
  { id: 'scrims', name: 'Team Scrims', icon: '🤝', attr: 'teamwork', gain: 4, energy: 25, xp: 50, level: 5, desc: 'Practice rotations and passing with a squad.' }
];

const PLAYLISTS = [
  {
    id: 'duel', name: '1v1 Duel', icon: '⚔️', energy: 18, mmrBase: 30, diff: 1.15,
    desc: 'No teammates to hide behind. Pure mechanics and decision making.',
    weights: { speed: 0.22, aerial: 0.18, shooting: 0.30, defense: 0.10, boost: 0.18, teamwork: 0.02 }
  },
  {
    id: 'doubles', name: '2v2 Doubles', icon: '👥', energy: 20, mmrBase: 26, diff: 1.0,
    desc: 'Fast, chaotic and rotation-heavy. Teamwork starts to matter.',
    weights: { speed: 0.15, aerial: 0.15, shooting: 0.20, defense: 0.15, boost: 0.15, teamwork: 0.20 }
  },
  {
    id: 'standard', name: '3v3 Standard', icon: '🦓', energy: 22, mmrBase: 24, diff: 0.95,
    desc: 'The full team game. Rotations, chemistry and smart passes win matches.',
    weights: { speed: 0.12, aerial: 0.13, shooting: 0.18, defense: 0.17, boost: 0.15, teamwork: 0.25 }
  },
  {
    id: 'tournament', name: 'Tournament', icon: '🏆', energy: 30, mmrBase: 38, diff: 1.3,
    desc: 'High stakes bracket play. Biggest MMR and credit rewards, toughest opponents.',
    tournament: true,
    weights: { speed: 0.13, aerial: 0.14, shooting: 0.19, defense: 0.16, boost: 0.15, teamwork: 0.23 }
  }
];

// Teams live in teams.js (about 6,000 of them, Diamond and up).
const FREE_AGENT = { name: 'Free Agent', short: 'FA', req: 0, roster: 0, salary: 0, color: '#5d6b85', desc: 'You are currently unsigned.' };
const MAX_FRIENDS = 12;

function clubByName(name) {
  return name === 'Free Agent' ? FREE_AGENT : TEAM_BY_NAME.get(name);
}

const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Blood', icon: '🥅', desc: 'Win your first match.', check: s => s.wins >= 1 },
  { id: 'silver', name: 'Silver Bound', icon: '🥈', desc: 'Reach Silver I.', check: s => rankIndex(s.mmr) >= 3 },
  { id: 'gold', name: 'Gold Rush', icon: '🥇', desc: 'Reach Gold I.', check: s => rankIndex(s.mmr) >= 6 },
  { id: 'platinum', name: 'Platinum Player', icon: '💎', desc: 'Reach Platinum I.', check: s => rankIndex(s.mmr) >= 9 },
  { id: 'diamond', name: 'Diamond Hands', icon: '🔷', desc: 'Reach Diamond I.', check: s => rankIndex(s.mmr) >= 12 },
  { id: 'champion', name: 'Champion Material', icon: '👑', desc: 'Reach Champion I.', check: s => rankIndex(s.mmr) >= 15 },
  { id: 'gc', name: 'Grand Champion', icon: '🌟', desc: 'Reach Grand Champion I.', check: s => rankIndex(s.mmr) >= 18 },
  { id: 'ssl', name: 'Supersonic', icon: '🚀', desc: 'Reach Supersonic Legend.', check: s => rankIndex(s.mmr) >= 21 },
  { id: 'pro', name: 'Going Pro', icon: '🏅', desc: 'Reach Pro League.', check: s => rankIndex(s.mmr) >= 22 },
  { id: 'worldchamp', name: 'World Champion', icon: '🌍', desc: 'Reach the World Champion rank.', check: s => rankIndex(s.mmr) >= 25 },
  { id: 'century', name: 'Century Club', icon: '🎯', desc: 'Score 100 career goals.', check: s => s.goals >= 100 },
  { id: 'tourney', name: 'Cup Winner', icon: '🏆', desc: 'Win a tournament.', check: s => s.tournamentWins >= 1 },
  { id: 'signed', name: 'Club Player', icon: '🛡️', desc: 'Sign with any club.', check: s => s.team !== 'Free Agent' },
  { id: 'level10', name: 'Veteran', icon: '⭐', desc: 'Reach level 10.', check: s => s.level >= 10 },
  { id: 'trainer', name: 'Grind Set', icon: '🏋️', desc: 'Complete 25 training sessions.', check: s => s.trainingCount >= 25 }
];

const ROLES = {
  striker: { name: 'Striker', perks: '+shooting, +aerial, +speed' },
  midfielder: { name: 'Midfielder', perks: '+teamwork, +boost, +speed' },
  defender: { name: 'Defender', perks: '+defense, +teamwork, +aerial' },
  allrounder: { name: 'All-Rounder', perks: 'balanced boost to all stats' }
};

const ROLE_BONUSES = {
  striker: { shooting: 6, aerial: 3, speed: 2 },
  midfielder: { teamwork: 6, boost: 4, speed: 2 },
  defender: { defense: 6, teamwork: 3, aerial: 2 },
  allrounder: { speed: 2, aerial: 2, shooting: 2, defense: 2, boost: 2, teamwork: 2 }
};

const BOT_NAMES = [
  'KickoffKing', 'BoostBandit', 'AerialAce', 'FlipReset', 'SonicStriker', 'PADCollector',
  'DemoDemon', 'BackboardHero', 'ZeroSecond', 'CeilingShot', 'TurboToast', 'WallRider',
  'NoseDive', 'QuickChat', 'GrandLancer', 'RocketRogue', 'MidfieldMaya', 'DoubleJumpDan',
  'SupersonicSam', 'ShadowDef', 'ClubCrusher', 'PassMaster', 'NitroNora', 'GhostGoalie'
];

/* ============================== UTILS ============================== */

const $ = selector => document.querySelector(selector);

function esc(value) {
  return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(num, min, max) {
  return Math.min(max, Math.max(min, num));
}

function formatNum(num) {
  return Math.round(num).toLocaleString();
}

function rankIndex(mmr) {
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (mmr >= RANKS[i].min) index = i;
  }
  return index;
}

function rankInfo(mmr) {
  const index = rankIndex(mmr);
  const current = RANKS[index];
  return {
    ...current,
    index,
    next: RANKS[index + 1] || null
  };
}

function rankColor(mmr) {
  return rankInfo(mmr).color;
}

function careerTier(mmr) {
  if (mmr < 360) return 'bronze';
  if (mmr < 720) return 'silver';
  if (mmr < 1080) return 'gold';
  if (mmr < 1440) return 'platinum';
  if (mmr < 1800) return 'diamond';
  if (mmr < 2160) return 'champion';
  if (mmr < 2520) return 'grandchampion';
  if (mmr < 2760) return 'ssl';
  return 'pro';
}

function xpNeeded(level) {
  return 100 + level * 60;
}

function overall(state) {
  const values = ATTRS.map(a => state.attributes[a.key]);
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function roleBonus(state, key) {
  return (ROLE_BONUSES[state.role] || {})[key] || 0;
}

/* ---- team and squad rules ----
   Teams recruit from Diamond I. Below that you can play 1v1 and tournaments, or queue 2v2 / 3v3 with friends you have added. */
function clubRelease(target) {
  if (target.team === 'Free Agent') return '';
  const club = clubByName(target.team);
  if (!club) {
    target.team = 'Free Agent';
    target.chemistry = 0;
    return 'The old amateur clubs have closed. You are a free agent again.';
  }
  if (target.mmr < DIAMOND_MIN) {
    const name = target.team;
    target.team = 'Free Agent';
    target.chemistry = 0;
    return name + ' released you after you dropped below Diamond.';
  }
  return '';
}

function friendsNeeded(playlist) {
  return playlist.id === 'doubles' ? 1 : playlist.id === 'standard' ? 2 : 0;
}

function botOffset(index) {
  return (index - 11) * 95;
}

function botMmr(name, offset) {
  const noise = ((name.charCodeAt(0) * 7 + name.length * 13) % 190) - 95;
  return clamp(Math.round(state.mmr + offset + noise), 0, 3800);
}

function friendMmr(friend) {
  return botMmr(friend.name, friend.offset);
}

function squadFriends(playlist) {
  return state.friends.slice().sort((a, b) => friendMmr(b) - friendMmr(a)).slice(0, friendsNeeded(playlist));
}

/** Empty string when the playlist can be queued, otherwise why not. */
function squadGate(playlist) {
  const need = friendsNeeded(playlist);
  if (!need || state.mmr >= DIAMOND_MIN || state.friends.length >= need) return '';
  const missing = need - state.friends.length;
  return 'Below Diamond you can only queue ' + playlist.name + ' with friends you have added. Add ' + missing + ' more friend' + (missing === 1 ? '' : 's') + '.';
}

function playsWithFriends(playlist) {
  return state.team === 'Free Agent' && state.mmr < DIAMOND_MIN && friendsNeeded(playlist) > 0;
}

function playlistPower(state, playlist) {
  let power = 0;
  ATTRS.forEach(attr => {
    power += (state.attributes[attr.key] + roleBonus(state, attr.key)) * (playlist.weights[attr.key] || 0);
  });
  if (state.team !== 'Free Agent') {
    const club = clubByName(state.team);
    if (club) power += club.roster * 0.22 + state.chemistry * 0.12;
  } else if (playsWithFriends(playlist)) {
    const squad = squadFriends(playlist);
    if (squad.length) power += squad.reduce((sum, f) => sum + friendMmr(f), 0) / squad.length * 0.012 + state.chemistry * 0.12;
  }
  power += (state.morale - 50) * 0.06;
  return power;
}

function opponentPower(state, playlist) {
  return 26 + state.mmr / 26 + playlist.diff * 6 + randInt(-7, 7);
}

/* ============================== STATE ============================== */

function defaultState() {
  const state = {
    name: 'Rookie',
    role: 'allrounder',
    mmr: 0,
    xp: 0,
    level: 1,
    skillPoints: 0,
    credits: 500,
    energy: 100,
    morale: 70,
    week: 1,
    season: 1,
    day: 0,
    team: 'Free Agent',
    chemistry: 0,
    attributes: { speed: 30, aerial: 26, shooting: 30, defense: 26, boost: 26, teamwork: 28 },
    wins: 0,
    losses: 0,
    goals: 0,
    assists: 0,
    saves: 0,
    mvp: 0,
    tournamentWins: 0,
    trainingCount: 0,
    achievements: [],
    history: [],
    friends: [],
    league: null,
    garage: JSON.parse(JSON.stringify(Play2D.DEFAULT_GARAGE)),
    contract: null
  };
  state.contract = generateContract(state);
  return state;
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    const loaded = {
      ...base,
      ...parsed,
      attributes: { ...base.attributes, ...(parsed.attributes || {}) },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      friends: Array.isArray(parsed.friends) ? parsed.friends.filter(f => f && typeof f.name === 'string').slice(0, MAX_FRIENDS) : [],
      contract: parsed.contract || base.contract,
      day: Number.isFinite(parsed.day) ? parsed.day : ((parsed.season || 1) - 1) * 280 + ((parsed.week || 1) - 1) * 7,
      league: null,
      garage: parsed.garage && Array.isArray(parsed.garage.owned)
        ? { owned: Array.from(new Set(base.garage.owned.concat(parsed.garage.owned))), equipped: { ...base.garage.equipped, ...(parsed.garage.equipped || {}) } }
        : base.garage
    };
    window.bootNotice = clubRelease(loaded); // shown once the page is up
    return loaded;
  } catch (error) {
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (error) {
    showToast('Could not save progress in this browser.', 'warn');
  }
}

let state = loadState();

/* One backup file for both careers. Keys and shapes stay the same as before. */
const CLUB_SLOT_KEY = 'rtp-career-slot';
const CLUB_KEY_PREFIX = 'rtp-career-v1-';

function readClubSave() {
  try {
    // Ask the club career to persist its current state before we read it.
    if (window.RD && window.RD.C && typeof window.RD.save === 'function') window.RD.save();
    const slot = Number(localStorage.getItem(CLUB_SLOT_KEY) || 0);
    if (!slot) return null;
    const raw = localStorage.getItem(CLUB_KEY_PREFIX + slot);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? { slot, data } : null;
  } catch (error) {
    return null;
  }
}

function buildBackup() {
  const club = readClubSave();
  return {
    kind: 'road-to-pro-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    player: state,
    club: club ? { slot: club.slot, data: club.data } : null
  };
}

function isClubSave(data) {
  return !!data && typeof data === 'object' && data.version != null &&
    Array.isArray(data.players) && !!data.org && !!data.market;
}

// Accepts the new one-file backup, an old player save, or an old club save.
function restoreBackup(parsed) {
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid');
  if (parsed.kind === 'road-to-pro-backup') {
    const parts = [];
    if (parsed.player && typeof parsed.player === 'object') {
      localStorage.setItem(SAVE_KEY, JSON.stringify(parsed.player));
      state = loadState();
      parts.push('the player career');
    }
    if (parsed.club && parsed.club.data && isClubSave(parsed.club.data)) {
      const wanted = Number(parsed.club.slot);
      const slot = wanted >= 1 && wanted <= 3 ? wanted : 1;
      localStorage.setItem(CLUB_KEY_PREFIX + slot, JSON.stringify(parsed.club.data));
      localStorage.setItem(CLUB_SLOT_KEY, String(slot));
      parts.push('the club career (slot ' + slot + ')');
      if (window.RD) {
        try { if (window.RD.openSlot) window.RD.openSlot(slot); } catch (error) { /* page without a club view */ }
        try { if (window.RD.draw) window.RD.draw(); } catch (error) { /* ignore */ }
      }
    }
    if (!parts.length) throw new Error('Empty');
    return 'Restored ' + parts.join(' and ') + '.';
  }
  if (isClubSave(parsed)) {
    // An old club-only backup goes into the first free slot, like the club page does.
    let slot = [1, 2, 3].find(n => !localStorage.getItem(CLUB_KEY_PREFIX + n));
    if (!slot) throw new Error('Full');
    localStorage.setItem(CLUB_KEY_PREFIX + slot, JSON.stringify({ ...parsed, slot }));
    localStorage.setItem(CLUB_SLOT_KEY, String(slot));
    if (window.RD) {
      try { if (window.RD.openSlot) window.RD.openSlot(slot); } catch (error) { /* ignore */ }
    }
    return 'Restored the club career into slot ' + slot + '.';
  }
  if (typeof parsed.name === 'string' || parsed.attributes || parsed.mmr != null) {
    localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
    state = loadState();
    return 'Restored the player career.';
  }
  throw new Error('Invalid');
}

let currentTab = document.body.dataset.page || 'career';
// Every top-level tab is its own page: a folder with an index.html, so the URL has no .html on the end
// (/player, /clubs, … on any static host, Vercel included).
const PAGE_FILES = {
  hub: '/', career: '/career', dashboard: '/player', training: '/training', matches: '/matches',
  clubs: '/clubs', garage: '/garage', friends: '/friends', leaderboard: '/leaderboard',
  database: '/database', achievements: '/achievements', settings: '/settings'
};
// Sends the browser to that tab's page; returns false when we are already on it.
function goTab(tab) {
  const file = PAGE_FILES[tab];
  if (!file || tab === currentTab) return false;
  location.href = file;
  return true;
}
let playerOnboardShown = false;
let modalButtons = [];
let modalClosable = true;
let modalReturnFocus = null;

/* ============================== GAME LOGIC ============================== */

function addXp(target, amount) {
  target.xp += amount;
  while (target.xp >= xpNeeded(target.level)) {
    target.xp -= xpNeeded(target.level);
    target.level++;
    target.skillPoints++;
    target.credits += 150;
    target.energy = clamp(target.energy + 25, 0, 100);
    showToast('Level ' + target.level + '! +1 skill point, +150 credits', 'success');
  }
}

function advanceWeek() { advanceDays(1); }

// time moves in days; a season is 40 weeks. Matches, training and rest each take a day.
function advanceDays(n) {
  for (let i = 0; i < n; i++) {
    state.day++;
    if (state.day % 7 === 0 && state.team !== 'Free Agent') {
      const club = clubByName(state.team);
      if (club) state.credits += club.salary;
    }
    state.energy = clamp(state.energy + 6, 0, 100);
    const season = Math.floor(state.day / 280) + 1;
    state.week = Math.floor((state.day % 280) / 7) + 1;
    if (season !== state.season) {
      state.season = season;
      showToast('Season ' + season + ' has begun!', 'info');
    }
  }
}

function generateContract(target) {
  const level = target.level || 1;
  const currentRank = rankIndex(target.mmr || 0);
  const kinds = ['wins', 'goals', 'rank'];
  if (currentRank >= 12) kinds.push('tournament');
  const kind = kinds[randInt(0, kinds.length - 1)];

  let title;
  let desc;
  let goal;

  if (kind === 'wins') {
    goal = randInt(3, 5) + Math.floor(level / 3);
    title = 'Win Streak Deal';
    desc = 'Win ' + goal + ' matches';
  } else if (kind === 'goals') {
    goal = randInt(8, 14) + level * 2;
    title = 'Goal Scorer Deal';
    desc = 'Score ' + goal + ' goals';
  } else if (kind === 'rank') {
    goal = Math.min(currentRank + 2, RANKS.length - 1);
    title = 'Promotion Bonus';
    desc = 'Reach ' + RANKS[goal].name;
  } else {
    goal = 1;
    title = 'Cup Contender';
    desc = 'Win a tournament';
  }

  const scale = 1 + level * 0.15 + currentRank * 0.05;
  return {
    kind,
    title,
    desc,
    target: goal,
    progress: 0,
    claimed: false,
    reward: {
      credits: Math.round((180 + randInt(0, 120)) * scale),
      xp: Math.round((120 + randInt(0, 80)) * scale)
    }
  };
}

function updateContract(data) {
  const contract = state.contract;
  if (!contract || contract.claimed || contract.progress >= contract.target) return;

  if (contract.kind === 'wins' && data.win) contract.progress++;
  if (contract.kind === 'goals') contract.progress += data.goals;
  if (contract.kind === 'tournament' && data.tournament && data.win) contract.progress++;
  if (contract.kind === 'rank' && rankIndex(state.mmr) >= contract.target) contract.progress = contract.target;

  contract.progress = Math.min(contract.progress, contract.target);
}

function claimContract() {
  const contract = state.contract;
  if (!contract || contract.claimed || contract.progress < contract.target) return;
  state.credits += contract.reward.credits;
  addXp(state, contract.reward.xp);
  showToast('Contract complete: +' + contract.reward.credits + ' credits, +' + contract.reward.xp + ' XP', 'success');
  state.contract = generateContract(state);
  saveState();
  render();
}

function checkAchievements() {
  const unlocked = [];
  ACHIEVEMENTS.forEach(achievement => {
    if (!state.achievements.includes(achievement.id) && achievement.check(state)) {
      state.achievements.push(achievement.id);
      unlocked.push(achievement);
    }
  });
  unlocked.forEach(achievement => {
    showToast('Achievement unlocked: ' + achievement.name, 'success');
  });
  return unlocked;
}

function playMatch(playlistId) {
  const playlist = PLAYLISTS.find(p => p.id === playlistId);
  if (!playlist) return;
  if (state.energy < playlist.energy) { showToast('Not enough energy. Use Rest to recover.', 'warn'); return; }
  const gate = squadGate(playlist);
  if (gate) { showToast(gate, 'warn'); return; }
  const mode = playlist.id === 'duel' ? 1 : playlist.id === 'doubles' ? 2 : 3;
  const difficulty = clamp(0.12 + state.mmr / 3600 * 0.78 + (playlist.diff - 1) * 0.12, 0.08, 0.97);
  Play2D.start({
    mode, difficulty, attrs: state.attributes, cosmetics: state.garage.equipped, name: state.name, role: state.role,
    skill: clamp(0.18 + (Object.values(state.attributes).reduce((a, b) => a + b, 0) / 6) / 100 * 0.8 + Math.min(state.chemistry, 100) / 1000, 0.1, 0.95),
    onFinish: result => simulateMatch(playlistId, result)
  });
}

function simulateMatch(playlistId, played) {
  const playlist = PLAYLISTS.find(p => p.id === playlistId);
  if (!playlist) return;

  if (state.energy < playlist.energy) {
    showToast('Not enough energy. Use Rest to recover.', 'warn');
    return;
  }
  const gate = squadGate(playlist);
  if (gate) {
    showToast(gate, 'warn');
    return;
  }

  const myPower = playlistPower(state, playlist);
  const theirPower = opponentPower(state, playlist);
  const winChance = 1 / (1 + Math.exp(-(myPower - theirPower) / 13));
  let won, yourScore, theirScore, goals, assists, saves;
  if (played) {
    ({ won, yourScore, theirScore, goals, assists, saves } = played);
  } else {
    won = Math.random() < winChance;
    const powerGap = Math.abs(myPower - theirPower);
    const winnerScore = clamp(1 + Math.floor(powerGap / 11) + randInt(0, 3), 1, 8);
    const loserScore = randInt(0, Math.max(0, winnerScore - 1));
    yourScore = won ? winnerScore : loserScore;
    theirScore = won ? loserScore : winnerScore;
    const goalChance = clamp(0.28 + state.attributes.shooting / 220 + (won ? 0.18 : 0), 0.2, 0.9);
    goals = 0;
    for (let i = 0; i < yourScore; i++) {
      if (Math.random() < goalChance) goals++;
    }
    if (!won) goals = Math.min(goals, yourScore);
    if (won && goals === 0 && Math.random() < 0.55) goals = 1;
    assists = randInt(0, clamp(winnerScore, 0, 4));
    saves = clamp(Math.round(state.attributes.defense / 14) + randInt(0, 3) + (won ? 0 : 2), 0, 12);
  }

  let mmrDelta = won
    ? Math.round(playlist.mmrBase * (1 + (1 - winChance) * 0.7))
    : -Math.round(playlist.mmrBase * (0.65 + winChance * 0.55));
  if (playlist.tournament) mmrDelta = Math.round(mmrDelta * 1.35);
  mmrDelta = clamp(mmrDelta, -60, 65);

  const oldRank = rankIndex(state.mmr);
  state.mmr = Math.max(0, state.mmr + mmrDelta);
  const newRank = rankIndex(state.mmr);
  const released = clubRelease(state);
  if (released) showToast(released, 'warn');

  const xpGain = 35 + (won ? 45 : 15) + goals * 12 + (playlist.tournament ? 55 : 0);
  const creditGain = 18 + (won ? 38 : 8) + goals * 6 + (playlist.tournament ? 60 : 0);

  state.energy = clamp(state.energy - playlist.energy, 0, 100);
  state.morale = clamp(state.morale + (won ? 4 : -3), 0, 100);
  state.wins += won ? 1 : 0;
  state.losses += won ? 0 : 1;
  state.goals += goals;
  state.assists += assists;
  state.saves += saves;
  if (won && goals >= 2 && Math.random() < 0.6) state.mvp++;
  if (playlist.tournament && won) state.tournamentWins++;
  if (state.team !== 'Free Agent' || playsWithFriends(playlist)) {
    state.chemistry = clamp(state.chemistry + (won ? 3 : -2), 0, 100);
  }

  advanceWeek();
  addXp(state, xpGain);
  state.credits += creditGain;
  updateContract({ win: won, goals, tournament: !!playlist.tournament });
  checkAchievements();

  const commentary = [
    'Kickoff whistle blows and both teams push forward.',
    won
      ? 'You find space on the flank and thread a pass through the defense.'
      : 'The opposition catches you out of position on a quick counter-attack.',
    goals > 0
      ? 'You get on the scoresheet with ' + goals + ' goal' + (goals === 1 ? '' : 's') + '.'
      : 'You create chances but cannot find the back of the net.',
    'Your keeper comes up with ' + saves + ' crucial save' + (saves === 1 ? '' : 's') + '.',
    won ? 'Final whistle — the crowd erupts!' : 'Final whistle — a tough result to swallow.'
  ];

  state.history.unshift({
    won,
    playlist: playlist.name,
    score: yourScore + ' - ' + theirScore,
    goals,
    assists,
    saves,
    mmrDelta,
    week: state.week,
    season: state.season
  });
  state.history = state.history.slice(0, 25);

  saveState();
  render();

  showMatchModal({
    playlist,
    won,
    yourScore,
    theirScore,
    goals,
    assists,
    saves,
    mmrDelta,
    xpGain,
    creditGain,
    commentary,
    rankUp: newRank > oldRank,
    oldRankName: RANKS[oldRank].name,
    newRankName: RANKS[newRank].name
  });
}

function train(drillId) {
  const drill = DRILLS.find(d => d.id === drillId);
  if (!drill) return;

  if (state.level < drill.level) {
    showToast('Requires level ' + drill.level + '.', 'warn');
    return;
  }
  if (state.energy < drill.energy) {
    showToast('Not enough energy for this drill.', 'warn');
    return;
  }

  const keys = drill.attr ? [drill.attr] : ATTRS.map(a => a.key);
  const gains = [];
  keys.forEach(key => {
    const attr = ATTRS.find(a => a.key === key);
    const effectiveness = 1 - Math.max(0, state.attributes[key] - 80) / 70;
    const gain = Math.max(1, Math.round(drill.gain * effectiveness));
    const before = state.attributes[key];
    state.attributes[key] = Math.min(99, before + gain);
    gains.push(attr.label + ' +' + (state.attributes[key] - before));
  });

  state.energy = clamp(state.energy - drill.energy, 0, 100);
  state.morale = clamp(state.morale + 2, 0, 100);
  state.trainingCount++;
  advanceWeek();
  addXp(state, drill.xp);
  checkAchievements();
  saveState();
  render();
  showToast(drill.name + ' complete — ' + gains.join(', '), 'success');
}

function spendPoint(key) {
  if (state.skillPoints <= 0) return;
  if (state.attributes[key] >= 99) return;
  const attr = ATTRS.find(a => a.key === key);
  state.skillPoints--;
  state.attributes[key] = Math.min(99, state.attributes[key] + 3);
  saveState();
  render();
  showToast(attr.label + ' upgraded to ' + state.attributes[key], 'success');
}

function rest() {
  if (state.energy >= 100) {
    showToast('Already fully rested.', 'info');
    return;
  }
  state.energy = clamp(state.energy + 40, 0, 100);
  state.morale = clamp(state.morale + 1, 0, 100);
  advanceWeek();
  saveState();
  render();
  showToast('You took a week off. Energy restored.', 'success');
}

function joinClub(clubName) {
  const club = clubByName(clubName);
  if (!club || club.name === 'Free Agent') return;
  if (state.mmr < club.req) {
    showToast('Requires ' + club.req + ' MMR to sign.', 'warn');
    return;
  }
  if (state.team === club.name) return;

  state.team = club.name;
  state.chemistry = 35;
  state.credits += club.signBonus || 0;
  checkAchievements();
  saveState();
  render();
  showToast('Signed with ' + club.name + '! Signing bonus: ' + (club.signBonus || 0) + ' credits.', 'success');
}

function addFriend(name) {
  const index = BOT_NAMES.indexOf(name);
  if (index < 0 || state.friends.some(f => f.name === name)) return;
  if (state.friends.length >= MAX_FRIENDS) {
    showToast('Your friends list is full (' + MAX_FRIENDS + ').', 'warn');
    return;
  }
  state.friends.push({ name, offset: botOffset(index) });
  saveState();
  render();
  showToast(name + ' is now your friend.', 'success');
}

function removeFriend(name) {
  state.friends = state.friends.filter(f => f.name !== name);
  saveState();
  render();
  showToast(name + ' removed from your friends.', 'info');
}

// Real pro profile from pro-players.js: a map keyed by name, or a list of profiles.
function proProfile(name) {
  const db = window.PRO_PLAYERS;
  if (!db) return null;
  const list = Array.isArray(db) ? db : (Array.isArray(db.players) ? db.players : null);
  if (list) return list.find(p => p && p.name === name) || null;
  return Object.prototype.hasOwnProperty.call(db, name) ? db[name] : null;
}

function leaderboardRows() {
  const rows = BOT_NAMES.map((name, index) => ({ name, mmr: botMmr(name, botOffset(index)), you: false }));
  // every player on the RLCS 2027 rosters; rating follows their team's strength with a small personal spread
  (window.TEAMS || []).filter(t => t.real && t.players).forEach(t => {
    t.players.forEach(p => {
      const spread = (hashStr(p + '|' + t.name) % 121) - 60;
      rows.push({ name: p, mmr: clamp(t.req + spread, 0, 3800), you: false, pro: true, team: t.name, profile: proProfile(p) });
    });
  });
  rows.push({ name: state.name + ' (You)', mmr: state.mmr, you: true });
  rows.sort((a, b) => b.mmr - a.mmr);
  return rows;
}

let proCountry = {}; // optional player countries file; empty until one is published
// small flag image (flag emoji do not render on Windows); empty when the country is unknown
function flagOf(name) {
  const profile = proProfile(name);
  const c = String((profile && profile.country) || proCountry[name] || (window.PRO_NATS && window.PRO_NATS[name]) || '').toLowerCase();
  if (!/^[a-z]{2}$/.test(c)) return '';
  if (typeof window.rtpFlagHtml === 'function') return window.rtpFlagHtml(c, 'flag');
  return '<span class="rtp-flag flag" role="img" aria-label="' + c.toUpperCase() + '" title="' + c.toUpperCase() + '">' + c.toUpperCase() + '</span>';
}
window.flagOf = flagOf;
let proMmr = {}; // optional real MMR from tools/fetch-pro-data.mjs
fetch('/assets/pro-mmr.json?v=' + encodeURIComponent((window.PRO_PLAYERS_META && window.PRO_PLAYERS_META.version) || '2')).then(r => r.ok ? r.json() : {}).then(j => { proMmr = j || {}; if (Object.keys(proMmr).length && currentTab === 'leaderboard') render(); }).catch(() => {});
const lbView = { filter: 'all', q: '', page: 0 };
const LB_PAGE = 50;

function lbFiltered() {
  const q = lbView.q.trim().toLowerCase();
  return leaderboardRows().map((row, i) => ({ ...row, pos: i + 1 })).filter(row => {
    if (lbView.filter === 'pros' && !row.pro) return false;
    if (lbView.filter === 'players' && (row.pro || row.you)) return false;
    return !q || row.name.toLowerCase().includes(q) || (row.team && row.team.toLowerCase().includes(q));
  });
}

function showProProfile(name) {
  const p = proProfile(name);
  if (!p) return;
  const st = p.stats;
  const tags = Array.isArray(p.tags) && p.tags.length ? ' · ' + p.tags.map(t => esc(t)).join(' · ') : '';
  const role = p.role || 'All-Round';
  const facts = [];
  if (p.ovr) facts.push(p.ovr + ' OVR');
  if (p.pot) facts.push('POT ' + p.pot);
  if (p.age) facts.push(p.age + 'y');
  if (p.country) facts.push(String(p.country).toUpperCase());
  const f2 = (v, d) => Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '—';
  const statLine = st
    ? '<p class="card-note">' + [
        (st.games || 0) + ' career games',
        f2(st.goalsPerGame, 2) + ' G',
        f2(st.assistsPerGame, 2) + ' A',
        f2(st.savesPerGame, 2) + ' SV per game',
        f2(st.shootingPct, 1) + '% shots',
        f2(st.rating, 2) + ' rating'
      ].join(' · ') + '</p>' +
      '<p class="card-note">Last-man index ' + st.lastManIndex + '/100 · open-net index ' + st.openNetIndex + '/100</p>'
    : '<p class="card-note">No public match stats for this player.</p>';
  const history = Array.isArray(p.history) && p.history.length
    ? p.history.map(h => '<div style="display:flex;gap:10px;justify-content:space-between;border-top:1px solid rgba(255,255,255,.08);padding:5px 0"><span>' + esc(h.season) + '</span><b style="flex:1;text-align:left;margin-left:10px">' + esc(h.team) + '</b><span>' + esc(h.overall != null ? h.overall : '—') + (h.estimated ? ' est.' : '') + '</span></div>').join('')
    : '<p class="card-note">No public season history.</p>';
  openModal({
    title: p.name + (p.team ? ' · ' + p.team : ''),
    html: '<p class="card-note"><b>' + esc(role) + '</b>' + tags + (facts.length ? ' · ' + facts.join(' · ') : '') + '</p>' +
      statLine +
      '<h3 class="card-title" style="margin:14px 0 4px">RLCS career</h3>' + history,
    buttons: [{ label: 'Close', class: 'btn-primary', onClick: closeModal }]
  });
}

function refreshLeaderboard() {
  const list = lbFiltered();
  const pages = Math.max(1, Math.ceil(list.length / LB_PAGE));
  lbView.page = clamp(lbView.page, 0, pages - 1);
  const slice = list.slice(lbView.page * LB_PAGE, (lbView.page + 1) * LB_PAGE);
  $('#lbBody').innerHTML = slice.map(row =>
    '<tr class="' + (row.you ? 'you' : '') + '">' +
      '<td class="pos">' + row.pos + '</td>' +
      '<td>' + (row.pro ? flagOf(row.name) + '<button class="lb-pro" data-pro="' + esc(row.name) + '" style="background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;text-align:left;text-decoration:underline;text-underline-offset:2px">' + esc(row.name) + '</button>' : esc(row.name)) + (row.you ? ' <span class="tag cyan">YOU</span>' : '') + (row.pro ? ' <span class="tag gold">PRO</span>' : '') +
        (row.profile && row.profile.role ? ' <span class="tag">' + esc(row.profile.role) + '</span>' : '') +
        (row.profile && row.profile.ovr ? ' <span class="card-note">' + Math.round(row.profile.ovr) + ' OVR</span>' : '') + '</td>' +
      '<td>' + (row.team ? esc(row.team) : '') + '</td>' +
      '<td><div class="rank-cell"><span class="rank-chip" style="background:' + rankColor(row.mmr) + '"></span>' + esc(rankInfo(row.mmr).name) + '</div></td>' +
      '<td class="num">' + formatNum(row.mmr) + '</td>' +
      (Object.keys(proMmr).length ? '<td class="num">' + (row.pro && proMmr[row.name] ? formatNum(proMmr[row.name].mmr) : 'Unknown') + '</td>' : '') +
      '<td class="num">' + (row.you || row.pro ? '' : (state.friends.some(f => f.name === row.name)
        ? '<span class="card-note">Friends</span>'
        : '<button class="btn btn-sm" data-action="addFriend" data-name="' + esc(row.name) + '">Add friend</button>')) + '</td>' +
    '</tr>').join('') || '<tr><td colspan="7"><div class="empty">No player matches that search.</div></td></tr>';
  $('#lbCount').textContent = list.length + ' players';
  $('#lbPager').innerHTML = '<button class="btn btn-sm" data-action="lbPage" data-dir="-1"' + (lbView.page === 0 ? ' disabled' : '') + '>Previous</button>' +
    '<span class="card-note">Page ' + (lbView.page + 1) + ' of ' + pages + '</span>' +
    '<button class="btn btn-sm" data-action="lbPage" data-dir="1"' + (lbView.page >= pages - 1 ? ' disabled' : '') + '>Next</button>';
}

/* ============================== MODALS & TOASTS ============================== */

let toastTimer = 0;

function showToast(message, type) {
  const wrap = $('#toastWrap');
  if (!wrap) return;
  const toast = document.createElement('div');
  toast.className = 'toast ' + (type || 'info');
  toast.textContent = message;
  wrap.appendChild(toast);
  toastTimer++;
  const thisTimer = toastTimer;
  window.setTimeout(() => {
    toast.remove();
  }, 4200);
  void thisTimer;
}

function modalFocusables() {
  const root = $('#modal');
  if (!root) return [];
  return Array.from(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
    .filter(el => !el.disabled && el.offsetParent !== null);
}

function openModal(options) {
  const buttons = options.buttons || [];
  const wasOpen = !$('#modalBackdrop').classList.contains('hidden');
  if (!wasOpen) modalReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modalButtons = buttons;
  modalClosable = options.closable !== false;

  const buttonsHtml = buttons.length
    ? '<div class="modal-foot">' + buttons.map((button, index) =>
        '<button class="btn ' + esc(button.class || '') + '" data-modal-btn="' + index + '">' + esc(button.label) + '</button>'
      ).join('') + '</div>'
    : '';

  $('#modal').innerHTML =
    '<div class="modal-head">' +
      '<div class="modal-title">' + esc(options.title) + '</div>' +
      (modalClosable ? '<button class="modal-close" data-action="closeModal" aria-label="Close">✕</button>' : '') +
    '</div>' +
    '<div class="modal-body">' + options.html + '</div>' +
    buttonsHtml;

  // Give the dialog a name, then move focus into it.
  const title = $('#modal .modal-title');
  if (title) { title.id = 'modalTitle'; $('#modal').setAttribute('aria-labelledby', 'modalTitle'); }
  $('#modalBackdrop').classList.remove('hidden');
  const items = modalFocusables();
  const firstField = items.find(el => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
  const target = firstField || items[0] || $('#modal');
  if (target === $('#modal')) $('#modal').setAttribute('tabindex', '-1');
  try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
}

function closeModal() {
  $('#modalBackdrop').classList.add('hidden');
  modalButtons = [];
  modalClosable = true;
  const back = modalReturnFocus;
  modalReturnFocus = null;
  if (back && document.contains(back) && typeof back.focus === 'function') {
    try { back.focus({ preventScroll: true }); } catch (error) { back.focus(); }
  }
}

function showOnboarding() {
  playerOnboardShown = true;
  const roleOptions = Object.keys(ROLES).map(key =>
    '<option value="' + key + '"' + (state.role === key ? ' selected' : '') + '>' +
    esc(ROLES[key].name) + ' — ' + esc(ROLES[key].perks) +
    '</option>'
  ).join('');

  openModal({
    title: 'Welcome to the club',
    closable: false,
    html:
      '<p class="card-desc">You are a raw Bronze rookie with a rocket-powered dream. Train, play matches, climb the ranks and eventually sign with a pro club. Every match matters.</p>' +
      '<div class="field" style="margin-top:18px"><label>Player name</label>' +
      '<input class="input" id="onbName" maxlength="16" value="' + esc(state.name) + '" placeholder="Enter your name" /></div>' +
      '<div class="field"><label>Play style</label><select class="select" id="onbRole">' + roleOptions + '</select></div>' +
      '<p class="card-note">Tip: Free Play and 1v1s are great early ways to build mechanical skill.</p>',
    buttons: [{
      label: 'Start career',
      class: 'btn-primary',
      onClick: () => {
        const nameInput = $('#onbName');
        const roleInput = $('#onbRole');
        state.name = (nameInput && nameInput.value.trim().slice(0, 16)) || 'Rookie';
        state.role = (roleInput && roleInput.value) || 'allrounder';
        saveState();
        closeModal();
        render();
        showToast('Career started. Good luck out there, ' + state.name + '!', 'success');
      }
    }]
  });
}

function showMatchModal(match) {
  const rankUpHtml = match.rankUp
    ? '<div class="rankup"><div class="rankup-title">PROMOTED!</div>' +
      '<div style="color:var(--muted);font-size:12px">' + esc(match.oldRankName) + ' → <strong style="color:var(--gold)">' + esc(match.newRankName) + '</strong></div></div>'
    : '';

  const rewardHtml =
    '<div class="reward-grid">' +
      '<div class="reward"><div class="reward-label">MMR</div><div class="reward-value" style="color:' + (match.mmrDelta >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (match.mmrDelta >= 0 ? '+' : '') + match.mmrDelta + '</div></div>' +
      '<div class="reward"><div class="reward-label">XP</div><div class="reward-value">+' + match.xpGain + '</div></div>' +
      '<div class="reward"><div class="reward-label">Credits</div><div class="reward-value">+' + match.creditGain + '</div></div>' +
      '<div class="reward"><div class="reward-label">Goals</div><div class="reward-value">' + match.goals + '</div></div>' +
    '</div>';

  const commentaryHtml = '<div class="commentary">' + match.commentary.map(line => '<p>' + esc(line) + '</p>').join('') + '</div>';

  openModal({
    title: esc(match.playlist.name),
    html:
      rankUpHtml +
      '<div class="result-banner' + (match.won ? '' : ' loss') + '">' +
        '<div class="result-title">' + (match.won ? 'Victory' : 'Defeat') + '</div>' +
        '<div class="result-score">' + match.yourScore + ' — ' + match.theirScore + '</div>' +
        '<div class="result-sub">' + match.assists + ' assists · ' + match.saves + ' saves · Season ' + state.season + ', Week ' + state.week + '</div>' +
      '</div>' +
      rewardHtml +
      '<div class="card-title" style="font-size:15px">Match Commentary</div>' +
      commentaryHtml,
    buttons: [
      { label: 'Continue', class: 'btn-primary', onClick: closeModal },
      { label: 'Play again', onClick: () => { closeModal(); simulateMatch(match.playlist.id); } }
    ]
  });
}

/* ============================== RENDERING ============================== */

function renderHeader() {
  const rank = rankInfo(state.mmr);
  const chips = [
    { label: 'Rank', value: rank.name, color: rank.color },
    { label: 'MMR', value: formatNum(state.mmr) },
    { label: 'Level', value: String(state.level) },
    { label: 'Credits', value: formatNum(state.credits) },
    { label: 'Energy', value: state.energy + '/100' },
    { label: 'Club', value: state.team }
  ];

  $('#headerStats').innerHTML = chips.map(chip =>
    '<div class="hstat">' +
      '<div class="hstat-label">' + esc(chip.label) + '</div>' +
      '<div class="hstat-value"' + (chip.color ? ' style="color:' + chip.color + '"' : '') + '>' + esc(chip.value) + '</div>' +
    '</div>'
  ).join('');

  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.tab === currentTab);
  });
}

/* ---------- pro calendar: scheduled RLCS matches, standings, news ---------- */
const SEASON_START = Date.UTC(2027, 0, 4); // a Monday
const LEAGUES = [
  { id: 'EU', name: 'Europe', regions: ['EU'], dow: 4 },
  { id: 'NA', name: 'North America', regions: ['NA'], dow: 5 },
  { id: 'MENA', name: 'MENA', regions: ['MENA'], dow: 3 },
  { id: 'SAM', name: 'South America', regions: ['SAM'], dow: 6 },
  { id: 'INTL', name: 'Oceania, APAC & Africa', regions: ['OCE', 'APAC', 'SSA'], dow: 2 }
];
let dashTab = 'calendar';
let newsIdx = 0;
let calView = { month: null, selected: null, league: 'EU' };
let simTimer = 0;

function hashStr(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function dateOf(day) { return new Date(SEASON_START + day * 86400000); }
function fmtDate(day, long) {
  return dateOf(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
}
const leagueTeams = {};
function teamsOf(league) {
  if (!leagueTeams[league.id]) {
    leagueTeams[league.id] = (window.TEAMS || []).filter(t => t.real && league.regions.includes(t.region)).map(t => t.name).sort();
  }
  return leagueTeams[league.id];
}
// team rating; the managed club's rating follows its roster from the day a signing takes effect (past results never change)
function reqOf(name, day) {
  const t = TEAM_BY_NAME.get(name), base = t ? t.req : 2000;
  return window.Manager && window.Manager.reqAt && day != null ? window.Manager.reqAt(name, day, base) : base;
}

// series between two teams: first to 3 wins, decided by team rating with a seeded roll per game
function seriesResult(a, b, seed, day) {
  const p = 1 / (1 + Math.exp(-(reqOf(a, day) - reqOf(b, day)) / 380));
  let sa = 0, sb = 0, g = 0;
  while (sa < 3 && sb < 3) {
    const roll = (hashStr(seed + '|' + g++) % 10000) / 10000;
    if (roll < p) sa++; else sb++;
  }
  return [sa, sb];
}

// the round-robin pairs a league plays on a given matchday (circle method)
function roundPairs(teams, round) {
  const list = teams.slice();
  if (list.length % 2) list.push(null);
  const n = list.length, rounds = n - 1, r = round % rounds;
  const rest = list.slice(1);
  const arr = [list[0]].concat(rest.slice(rest.length - r), rest.slice(0, rest.length - r));
  const pairs = [];
  for (let i = 0; i < n / 2; i++) if (arr[i] && arr[n - 1 - i]) pairs.push([arr[i], arr[n - 1 - i]]);
  return pairs;
}

function proMatchesOn(day) {
  if (day < 0) return [];
  const d = day % 280, week = Math.floor(d / 7), dow = d % 7, season = Math.floor(day / 280) + 1;
  const out = [];
  LEAGUES.forEach(league => {
    if (league.dow !== dow) return;
    const teams = teamsOf(league);
    if (teams.length < 2) return;
    roundPairs(teams, week).forEach(([a, b]) => {
      const [sa, sb] = seriesResult(a, b, season + '|' + week + '|' + a + '|' + b, day);
      out.push({ league: league.id, a, b, sa, sb, played: day <= state.day });
    });
  });
  return out;
}

function standingsFor(leagueId) {
  const league = LEAGUES.find(l => l.id === leagueId) || LEAGUES[0];
  const rows = new Map(teamsOf(league).map(n => [n, { name: n, pld: 0, w: 0, l: 0, gw: 0, gl: 0 }]));
  const seasonStart = Math.floor(state.day / 280) * 280;
  for (let day = seasonStart; day <= state.day; day++) {
    if (day % 7 !== league.dow) continue;
    proMatchesOn(day).filter(m => m.league === league.id).forEach(m => {
      const ra = rows.get(m.a), rb = rows.get(m.b);
      ra.pld++; rb.pld++; ra.gw += m.sa; ra.gl += m.sb; rb.gw += m.sb; rb.gl += m.sa;
      if (m.sa > m.sb) { ra.w++; rb.l++; } else { rb.w++; ra.l++; }
    });
  }
  return [...rows.values()].sort((x, y) => y.w - x.w || (y.gw - y.gl) - (x.gw - x.gl) || (x.name < y.name ? -1 : 1));
}

function smallCrest(name, size) {
  const team = TEAM_BY_NAME.get(name);
  return team ? '<span class="mini-crest" style="width:' + size + 'px;height:' + size + 'px">' + crestSvg(team, size) + '</span>' : '';
}

function stopSim() { if (simTimer) { clearInterval(simTimer); simTimer = 0; } }
function jumpDays(n) { advanceDays(n); saveState(); render(); }
function toggleSim() {
  if (simTimer) { stopSim(); render(); return; }
  simTimer = setInterval(() => { advanceDays(1); saveState(); render(); }, 450);
  render();
}

function matchRows(list) {
  if (!list.length) return '<div class="cal-empty">No pro matches on this day.</div>';
  return '<div class="cal-list">' + list.map(m =>
    '<div class="cal-match"><span class="cm-tag">' + m.league + '</span>' +
    '<span class="cm-team">' + smallCrest(m.a, 18) + esc(m.a) + '</span>' +
    '<span class="cm-score">' + (m.played ? m.sa + ' – ' + m.sb : 'vs') + '</span>' +
    '<span class="cm-team r">' + esc(m.b) + smallCrest(m.b, 18) + '</span></div>').join('') + '</div>';
}

function calendarHtml() {
  const today = dateOf(state.day);
  if (calView.month === null) calView.month = today.getUTCFullYear() * 12 + today.getUTCMonth();
  const year = Math.floor(calView.month / 12), month = calView.month % 12;
  const first = Date.UTC(year, month, 1);
  const startDow = (new Date(first).getUTCDay() + 6) % 7; // Monday first
  const dim = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthName = new Date(first).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const firstDay = Math.round((first - SEASON_START) / 86400000);
  let cells = '';
  for (let i = 0; i < startDow; i++) cells += '<div class="mc-cell blank"></div>';
  for (let d = 1; d <= dim; d++) {
    const day = firstDay + d - 1;
    const list = day >= 0 ? proMatchesOn(day) : [];
    const cls = ['mc-cell'];
    if (day === state.day) cls.push('today');
    if (day < state.day) cls.push('past');
    if (state.day >= 0 && day === calView.selected) cls.push('sel');
    const leagues = [...new Set(list.map(m => m.league))];
    cells += '<button class="' + cls.join(' ') + '" data-action="calDay" data-day="' + day + '"' + (day < 0 ? ' disabled' : '') + '>' +
      '<span class="mc-num">' + d + '</span>' +
      (list.length ? '<span class="mc-ev">' + leagues.join(' ') + '</span>' : '') + '</button>';
  }
  const sel = calView.selected !== null ? calView.selected : state.day;
  const sim = !!simTimer;
  return '<div class="cal-head"><div class="cal-title">' + monthName + '</div>' +
    '<div class="cal-nav"><button class="btn btn-sm" data-action="calMonth" data-dir="-1" aria-label="Previous month">‹</button><button class="btn btn-sm" data-action="calMonth" data-dir="1" aria-label="Next month">›</button></div></div>' +
    '<button class="cal-today" data-action="simToggle">' + esc(fmtDate(state.day, true)) + ' · Season ' + state.season + ', week ' + state.week + (sim ? ' · simming, click to stop' : ' · click to sim') + '</button>' +
    '<div class="mc-grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => '<div class="mc-dow">' + w + '</div>').join('') + cells + '</div>' +
    '<div class="cal-day-title">' + esc(fmtDate(sel)) + '</div>' + matchRows(proMatchesOn(sel)) +
    '<div class="cal-actions">' +
      [[1, '+1 day'], [3, '+3 days'], [7, '+1 week'], [30, '+1 month']].map(x => '<button class="btn btn-sm" data-action="jump" data-n="' + x[0] + '">' + x[1] + '</button>').join('') +
      '<button class="btn btn-sm ' + (sim ? '' : 'btn-primary') + '" data-action="simToggle">' + (sim ? 'Stop' : 'Sim') + '</button></div>';
}

function standingsHtml() {
  const rows = standingsFor(calView.league);
  const opts = LEAGUES.map(l => '<option value="' + l.id + '"' + (calView.league === l.id ? ' selected' : '') + '>' + esc(l.name) + '</option>').join('');
  return '<div class="cal-head"><div class="cal-title">Standings</div><select class="select" id="stLeague" aria-label="Region">' + opts + '</select></div>' +
    '<div class="cal-sub" style="padding:0 20px">Season ' + state.season + ' regular season, series won and lost.</div>' +
    '<div class="stand-scroll"><table class="stand"><thead><tr><th></th><th></th><th>Team</th><th>PLD</th><th>W</th><th>L</th><th>GD</th></tr></thead><tbody>' +
    rows.map((r, i) => '<tr><td>' + (i + 1) + '</td><td>' + smallCrest(r.name, 22) + '</td><td>' + esc(r.name) + '</td><td>' + r.pld + '</td><td>' + r.w + '</td><td>' + r.l + '</td><td>' + (r.gw - r.gl > 0 ? '+' : '') + (r.gw - r.gl) + '</td></tr>').join('') +
    '</tbody></table></div>';
}

function lastMatchday() {
  for (let d = state.day; d >= Math.max(0, state.day - 7); d--) { const l = proMatchesOn(d); if (l.length) return { day: d, list: l }; }
  return null;
}
function nextMatchday() {
  for (let d = state.day + 1; d <= state.day + 8; d++) { const l = proMatchesOn(d); if (l.length) return { day: d, list: l }; }
  return null;
}

function newsItems() {
  const items = [];
  const last = state.history[0];
  if (last) {
    items.push({
      tag: 'You',
      title: (last.won ? 'You win ' : 'You lose ') + last.score + ' in ' + last.playlist,
      body: (last.mmrDelta >= 0 ? '+' : '') + last.mmrDelta + ' MMR. ' + (last.won ? 'The momentum is with you.' : 'Back to training.'),
      team: null
    });
  }
  const prev = lastMatchday();
  if (prev) {
    const list = prev.list.filter(m => m.played).slice().sort((x, y) => Math.abs(reqOf(y.a) - reqOf(y.b)) - Math.abs(reqOf(x.a) - reqOf(x.b)));
    const upset = list.find(m => (m.sa > m.sb) === (reqOf(m.a) < reqOf(m.b)));
    const top = list.slice().sort((x, y) => (reqOf(y.a) + reqOf(y.b)) - (reqOf(x.a) + reqOf(x.b)))[0];
    const pick = upset || top;
    if (pick) {
      const winner = pick.sa > pick.sb ? pick.a : pick.b, loser = winner === pick.a ? pick.b : pick.a;
      items.push({
        tag: pick.league,
        title: winner + (upset ? ' upset ' : ' beat ') + loser + ' ' + Math.max(pick.sa, pick.sb) + '-' + Math.min(pick.sa, pick.sb),
        body: fmtDate(prev.day) + ' · ' + prev.list.length + ' match' + (prev.list.length === 1 ? '' : 'es') + ' played in ' + LEAGUES.find(l => l.id === pick.league).name + '.',
        team: winner
      });
    }
  }
  const nxt = nextMatchday();
  if (nxt) {
    const big = nxt.list.slice().sort((x, y) => (reqOf(y.a) + reqOf(y.b)) - (reqOf(x.a) + reqOf(x.b)))[0];
    items.push({ tag: big.league, title: 'Next up: ' + big.a + ' vs ' + big.b, body: fmtDate(nxt.day) + ' · ' + nxt.list.length + ' matches in ' + LEAGUES.find(l => l.id === big.league).name + '.', team: big.a });
  }
  const lg = LEAGUES[hashStr(state.season + '|' + state.week) % LEAGUES.length];
  const st = standingsFor(lg.id);
  if (st[0] && st[0].pld) items.push({ tag: lg.id, title: st[0].name + ' lead ' + lg.name, body: st[0].w + ' series won, ' + st[0].l + ' lost this season.', team: st[0].name });
  const pros = (window.TEAMS || []).filter(t => t.real && t.players && t.players.length);
  if (pros.length) {
    const pick = pros[hashStr(state.season + '|' + state.week) % pros.length];
    items.push({ tag: 'RLCS', title: pick.name + ' line up with ' + pick.players.join(', '), body: pick.region + (pick.coach ? ' · coach ' + pick.coach : '') + (pick.sub ? ' · sub ' + pick.sub : '') + '.', team: pick.name });
  }
  const rank = rankInfo(state.mmr);
  if (rank.next) items.push({ tag: 'Career', title: formatNum(rank.next.min - state.mmr) + ' MMR to ' + rank.next.name, body: 'You are currently ' + rank.name + '.', team: null });
  return items;
}

function newsHtml() {
  const items = newsItems();
  newsIdx = ((newsIdx % items.length) + items.length) % items.length;
  const it = items[newsIdx];
  const team = it.team ? TEAM_BY_NAME.get(it.team) : null;
  return '<section class="news">' +
    '<div class="news-art">' + (team ? '<span class="news-crest">' + crestSvg(team, 150) + '</span>' : '<span class="news-mark">' + esc(it.tag) + '</span>') + '</div>' +
    '<div class="news-bar"><span class="news-tag">' + esc(it.tag) + '</span> ' + esc(it.title) + '</div>' +
    '<div class="news-body">' + esc(it.body) + '</div>' +
    '<div class="news-dots">' + items.map((_, i) => '<button class="news-dot' + (i === newsIdx ? ' on' : '') + '" data-action="news" data-i="' + i + '" aria-label="Story ' + (i + 1) + '"></button>').join('') + '</div>' +
  '</section>';
}

function centralHtml() {
  return '<div class="central">' +
    '<section class="cal-panel"><div class="cal-tabs">' +
      '<button class="cal-tab' + (dashTab === 'calendar' ? ' on' : '') + '" data-action="dashTab" data-view="calendar">Calendar</button>' +
      '<button class="cal-tab' + (dashTab === 'standings' ? ' on' : '') + '" data-action="dashTab" data-view="standings">Standings</button>' +
    '</div>' + (dashTab === 'standings' ? standingsHtml() : calendarHtml()) + '</section>' +
    newsHtml() +
  '</div>';
}

function renderDashboard() {
  const rank = rankInfo(state.mmr);
  const next = rank.next;
  const progress = next ? clamp((state.mmr - rank.min) / (next.min - rank.min) * 100, 0, 100) : 100;
  const played = state.wins + state.losses;
  const winRate = played ? Math.round(state.wins / played * 100) : 0;
  const club = clubByName(state.team);
  const goal = state.contract;
  const goalProgress = goal ? clamp(goal.progress / goal.target * 100, 0, 100) : 0;

  const ladderStart = Math.max(0, rank.index - 2);
  const ladderHtml = RANKS.slice(ladderStart, ladderStart + 7).map((rung, offset) => {
    const absolute = ladderStart + offset;
    const cls = absolute === rank.index ? ' current' : (absolute < rank.index ? ' passed' : '');
    return '<div class="rung' + cls + '">' +
      '<span class="rung-dot" style="color:' + rung.color + '"></span>' +
      '<span class="rung-name">' + esc(rung.name) + '</span>' +
      '<span class="rung-mmr">' + formatNum(rung.min) + '</span>' +
    '</div>';
  }).join('');

  const historyHtml = state.history.length
    ? state.history.slice(0, 5).map(match =>
        '<div class="match-row">' +
          '<div class="result-pill ' + (match.won ? 'win' : 'loss') + '">' + (match.won ? 'W' : 'L') + '</div>' +
          '<div class="match-main"><div class="match-name">' + esc(match.playlist) + '</div>' +
          '<div class="match-meta">S' + match.season + ' · W' + match.week + ' · ' + match.goals + ' goals · ' + match.assists + ' assists</div></div>' +
          '<div class="match-score">' + esc(match.score) + '</div>' +
          '<div class="mmr-delta ' + (match.mmrDelta >= 0 ? 'pos' : 'neg') + '">' + (match.mmrDelta >= 0 ? '+' : '') + match.mmrDelta + '</div>' +
        '</div>'
      ).join('')
    : '<div class="empty">No matches played yet. Hit the pitch to start your career.</div>';

  const contractHtml = goal
    ? '<div class="contract-body">' +
        '<div class="contract-top"><div><div class="contract-name">' + esc(goal.title) + '</div>' +
        '<div class="contract-desc">' + esc(goal.desc) + '</div></div>' +
        '<div class="reward-tag">+' + formatNum(goal.reward.credits) + ' ¢</div></div>' +
        '<div class="contract-goal"><span>Progress</span><span>' + goal.progress + ' / ' + goal.target + '</span></div>' +
        '<div class="progress"><div class="progress-fill" style="width:' + goalProgress + '%"></div></div>' +
        '<div style="margin-top:14px">' +
          (goal.progress >= goal.target
            ? '<button class="btn btn-primary btn-block" data-action="claim">Claim reward · +' + goal.reward.xp + ' XP</button>'
            : '<button class="btn btn-block" disabled>In progress</button>') +
        '</div>' +
      '</div>'
    : '<div class="empty">No active contract.</div>';

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Career dashboard</h1>' +
    '<div class="page-sub">' + esc(fmtDate(state.day, true)) + ' · Season ' + state.season + ', week ' + state.week + ' of 40 · ' + esc(state.name) + ' · ' + esc((ROLES[state.role] || ROLES.allrounder).name) + '</div></div>' +
    '<div class="card-note">Overall rating <strong style="color:var(--cyan);font-size:18px">' + overall(state) + '</strong></div></div>' +

    '<section class="hero">' +
      '<div><div class="hero-label">Current Rank</div>' +
      '<div class="hero-rank" style="color:' + rank.color + '">' + esc(rank.name) + '</div>' +
      '<div class="hero-mmr"><strong>' + formatNum(state.mmr) + ' MMR</strong> · ' + (next ? esc(next.name) + ' at ' + formatNum(next.min) : 'Top rank reached') + '</div>' +
      '<div class="progress"><div class="progress-fill" style="width:' + progress + '%"></div></div>' +
      '<div class="progress-labels"><span>' + esc(rank.name) + '</span><span>' + (next ? esc(next.name) : 'MAX') + '</span></div>' +
      '</div>' +
      '<div class="hero-side">' +
        '<div class="hero-chip"><div class="hero-chip-label">Club</div><div class="hero-chip-value">' + esc(state.team) + '</div></div>' +
        '<div class="hero-chip"><div class="hero-chip-label">Chemistry</div><div class="hero-chip-value">' + state.chemistry + '%</div></div>' +
        '<div class="hero-chip"><div class="hero-chip-label">Morale</div><div class="hero-chip-value">' + state.morale + '%</div></div>' +
        '<div class="hero-chip"><div class="hero-chip-label">Skill Points</div><div class="hero-chip-value">' + state.skillPoints + '</div></div>' +
      '</div>' +
    '</section>' +

    centralHtml() +

    '<div class="stat-grid">' +
      '<div class="stat"><div class="stat-label">Record</div><div class="stat-value">' + state.wins + ' – ' + state.losses + '</div><div class="stat-foot">' + winRate + '% win rate</div></div>' +
      '<div class="stat"><div class="stat-label">Goals</div><div class="stat-value">' + state.goals + '</div><div class="stat-foot">' + state.assists + ' assists</div></div>' +
      '<div class="stat"><div class="stat-label">Saves</div><div class="stat-value">' + state.saves + '</div><div class="stat-foot">' + state.mvp + ' MVP awards</div></div>' +
      '<div class="stat"><div class="stat-label">Next Level</div><div class="stat-value">' + state.xp + ' / ' + xpNeeded(state.level) + '</div><div class="stat-foot">XP to level ' + (state.level + 1) + '</div></div>' +
    '</div>' +

    '<div class="quick-actions">' +
      '<button class="quick" data-action="train" data-id="freeplay"><div class="quick-name">Free Play</div><div class="quick-desc">Quick general practice</div></button>' +
      '<button class="quick" data-action="play" data-id="duel"><div class="quick-name">1v1 Duel</div><div class="quick-desc">Prove yourself solo</div></button>' +
      '<button class="quick" data-action="play" data-id="standard"><div class="quick-name">3v3 Standard</div><div class="quick-desc">Full team match</div></button>' +
      '<button class="quick" data-action="play" data-id="tournament"><div class="quick-name">Tournament</div><div class="quick-desc">High-risk, high-reward</div></button>' +
    '</div>' +

    '<div class="two-col">' +
      '<div class="card"><div class="card-head"><div class="card-title">Career ladder</div><div class="card-note">Bronze → Pro</div></div><div class="ladder">' + ladderHtml + '</div></div>' +
      '<div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><div class="card-title">Active contract</div>' +
        '<span class="tag gold">' + esc(goal ? goal.kind : '') + '</span></div>' + contractHtml + '</div>' +
        '<div class="card"><div class="card-head"><div class="card-title">Recent results</div><div class="card-note">Last 5 matches</div></div>' + historyHtml + '</div>' +
      '</div>' +
    '</div>' +

    '<div class="card" style="margin-top:16px"><div class="card-pad card-note">Current club: <strong style="color:' + (club ? club.color : 'var(--text)') + '">' + esc(state.team) + '</strong>' +
    (club && club.name !== 'Free Agent' ? ' · Weekly salary: ' + club.salary + ' credits · Roster rating: ' + club.roster : '') +
    ' · Achievements unlocked: ' + state.achievements.length + '/' + ACHIEVEMENTS.length + '</div></div>';
  const stLeague = $('#stLeague');
  if (stLeague) stLeague.addEventListener('change', event => { calView.league = event.target.value; render(); });
}

function renderTraining() {
  const attrsHtml = ATTRS.map(attr => {
    const value = state.attributes[attr.key];
    return '<div class="attr-card">' +
      '<div class="attr-top">' +
      '<span class="attr-name">' + esc(attr.label) + '</span>' +
      '<span class="attr-value">' + value + '</span></div>' +
      '<div class="attr-desc">' + esc(attr.desc) + '</div>' +
      '<div class="attr-bottom"><div class="progress"><div class="progress-fill" style="width:' + value + '%"></div></div>' +
      '<button class="btn btn-sm" data-action="spend" data-key="' + attr.key + '"' +
      (state.skillPoints <= 0 || value >= 99 ? ' disabled' : '') + '>+3</button></div>' +
    '</div>';
  }).join('');

  const drillsHtml = DRILLS.map(drill => {
    const locked = state.level < drill.level;
    const tired = state.energy < drill.energy;
    return '<div class="drill-card">' +
      '<div class="card-title-lg">' + esc(drill.name) + '</div>' +
      '<div class="card-desc">' + esc(drill.desc) + '</div>' +
      '<div class="card-meta">' +
        '<span class="tag cyan">' + (drill.attr ? esc(ATTRS.find(a => a.key === drill.attr).label) : 'All stats') + '</span>' +
        '<span class="tag">+' + drill.xp + ' XP</span>' +
        '<span class="tag">- ' + drill.energy + ' energy</span>' +
        (locked ? '<span class="tag red">Level ' + drill.level + '</span>' : '') +
      '</div>' +
      '<button class="btn btn-primary btn-block" data-action="' + (tired && !locked ? 'rest' : 'train') + '" data-id="' + drill.id + '"' + (locked ? ' disabled' : '') + '>' +
      (locked ? 'Locked' : (tired ? 'Rest, +40 energy' : 'Start drill')) + '</button>' +
    '</div>';
  }).join('');

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Training ground</h1>' +
    '<div class="page-sub">Build your mechanics. Training advances the week by 1.</div></div>' +
    '<div class="card-note">Energy <strong style="color:var(--orange);font-size:18px">' + state.energy + '/100</strong></div></div>' +

    (state.skillPoints > 0
      ? '<div class="notice"><div><strong>' + state.skillPoints + ' skill point' + (state.skillPoints === 1 ? '' : 's') + ' available</strong>' +
        '<div class="notice-sub">Spend them below for an instant +3 to any attribute.</div></div></div>'
      : '') +

    '<div class="card" style="margin-bottom:16px"><div class="card-head"><div class="card-title">Player attributes</div>' +
    '<div class="card-note">Overall ' + overall(state) + '</div></div>' +
    '<div class="card-pad three-col" style="padding:14px">' + attrsHtml + '</div></div>' +

    '<div class="page-head" style="margin-top:22px"><div><h1 class="page-title" style="font-size:24px">Drills</h1>' +
    '<div class="page-sub">Consistent practice is how Bronze players become pros.</div></div></div>' +
    '<div class="three-col">' + drillsHtml + '</div>';
}

function renderMatches() {
  const cards = PLAYLISTS.map(playlist => {
    const tired = state.energy < playlist.energy;
    const gate = squadGate(playlist);
    const need = friendsNeeded(playlist);
    return '<div class="playlist-card">' +
      '<div class="card-title-lg">' + esc(playlist.name) + '</div>' +
      '<div class="card-desc">' + esc(playlist.desc) + '</div>' +
      '<div class="card-meta">' +
        '<span class="tag cyan">±' + playlist.mmrBase + ' base MMR</span>' +
        '<span class="tag">- ' + playlist.energy + ' energy</span>' +
        (playlist.tournament ? '<span class="tag gold">1.35× rewards</span>' : '') +
        (need && state.mmr < DIAMOND_MIN ? '<span class="tag ' + (gate ? 'red' : 'green') + '">' + need + ' friend' + (need === 1 ? '' : 's') + ' needed</span>' : '') +
      '</div>' +
      (gate
        ? '<button class="btn btn-block" data-action="goto" data-tab="friends">Add friends to queue</button>'
        : '<button class="btn ' + (playlist.tournament ? 'btn-orange' : 'btn-primary') + ' btn-block" data-action="' + (tired ? 'rest' : 'play') + '" data-id="' + playlist.id + '"' + '>' +
          (tired ? 'Rest, +40 energy' : 'Play match') + '</button>' +
        (tired ? '' : '<button class="btn btn-sm btn-block" style="margin-top:8px" data-action="sim" data-id="' + playlist.id + '">Quick sim</button>')) +
    '</div>';
  }).join('');

  const historyHtml = state.history.length
    ? state.history.slice(0, 10).map(match =>
        '<div class="match-row"><div class="result-pill ' + (match.won ? 'win' : 'loss') + '">' + (match.won ? 'W' : 'L') + '</div>' +
        '<div class="match-main"><div class="match-name">' + esc(match.playlist) + '</div>' +
        '<div class="match-meta">' + match.goals + ' goals · ' + match.assists + ' assists · ' + match.saves + ' saves</div></div>' +
        '<div class="match-score">' + esc(match.score) + '</div>' +
        '<div class="mmr-delta ' + (match.mmrDelta >= 0 ? 'pos' : 'neg') + '">' + (match.mmrDelta >= 0 ? '+' : '') + match.mmrDelta + '</div></div>'
      ).join('')
    : '<div class="empty">Your match history will appear here.</div>';

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Matchmaking</h1>' +
    '<div class="page-sub">Every result moves your MMR. Win to climb, lose to slide.</div></div>' +
    '<div class="card-note">Win rate: ' + (state.wins + state.losses ? Math.round(state.wins / (state.wins + state.losses) * 100) : 0) + '%</div></div>' +
    (state.mmr < DIAMOND_MIN
      ? '<div class="notice"><div><strong>Teams recruit from Diamond I</strong><div class="notice-sub">Until then you can play 1v1, enter tournaments, or queue doubles and standard with friends you have added.</div></div></div>'
      : '') +
    '<div class="viewer-card">' +
      '<div class="viewer-copy">' +
        '<div class="viewer-kicker">Match center</div>' +
        '<div class="viewer-title">Watch in 3D</div>' +
        '<div class="viewer-desc">A fully simulated match at your current skill level. Bronze rookies whiff; pros don\'t.</div>' +
      '</div>' +
      '<button class="btn btn-primary" data-action="watch3d">Open viewer</button>' +
    '</div>' +
    '<div class="three-col">' + cards + '</div>' +
    '<div class="card" style="margin-top:18px"><div class="card-head"><div class="card-title">Match history</div>' +
    '<div class="card-note">Last 10 results</div></div>' + historyHtml + '</div>';
}

const CLUB_PAGE = 24;
let clubView = { tier: '', q: '', page: 0 };

function clubMatches() {
  const q = clubView.q.trim().toLowerCase();
  let list = TEAMS.filter(team => {
    if (clubView.tier === 'available') { if (team.req > state.mmr) return false; }
    else if (clubView.tier === 'funny') { if (!team.funny) return false; }
    else if (clubView.tier === 'real') { if (!team.real) return false; }
    else if (clubView.tier && clubView.tier !== 'all' && team.tier !== clubView.tier) return false;
    return !q || team.name.toLowerCase().includes(q) || team.short.toLowerCase() === q || team.region.toLowerCase() === q ||
      (team.players && team.players.some(p => p.toLowerCase().includes(q)));
  });
  if (clubView.tier === 'available' || clubView.tier === 'real') list = list.slice().reverse(); // strongest team first
  return list;
}

const logoCache = {};

// Real logo sources, in order: a file you drop into assets/logos/, then the club's own site icon, then the generated crest.
function logoCandidates(slug, domains) {
  const list = ['png', 'svg', 'webp'].map(ext => '/assets/logos/' + slug + '.' + ext);
  domains.forEach(d => list.push('https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&size=128&url=' + encodeURIComponent('https://' + d)));
  return list;
}

function applyLogos() {
  document.querySelectorAll('.crest[data-slug]').forEach(el => {
    const slug = el.dataset.slug;
    if (!slug) return;
    if (el.querySelector('img[src^="/assets/logos/"]')) return; // a downloaded badge is already showing
    const known = logoCache[slug];
    if (known === 'pending') return;
    if (known) { if (known !== 'none') el.innerHTML = '<img src="' + known + '" alt="">'; return; }
    logoCache[slug] = 'pending';
    const urls = logoCandidates(slug, (el.dataset.domains || '').split(',').filter(Boolean));
    const next = i => {
      if (i >= urls.length) { logoCache[slug] = 'none'; return; }
      const img = new Image();
      img.onload = () => {
        // site icons are tiny when a site has none; ignore anything under 32px
        if (i >= 3 && img.naturalWidth < 32) { next(i + 1); return; }
        logoCache[slug] = urls[i];
        document.querySelectorAll('.crest[data-slug="' + slug + '"]').forEach(e => { e.innerHTML = '<img src="' + urls[i] + '" alt="">'; });
      };
      img.onerror = () => next(i + 1);
      img.src = urls[i];
    };
    next(0);
  });
}

function rosterHtml(club) {
  if (!club.real) return '';
  const extra = [club.coach ? 'Coach ' + esc(club.coach) : '', club.sub ? 'Sub ' + esc(club.sub) : ''].filter(Boolean).join(' · ');
  return '<div class="roster">' +
    (club.players.length ? '<div class="roster-line">' + club.players.map(n => flagOf(n) + esc(n)).join(' · ') + '</div>' : '<div class="card-note">No roster listed</div>') +
    (extra ? '<div class="card-note">' + extra + '</div>' : '') + '</div>';
}

function clubCard(club) {
  const eligible = state.mmr >= club.req;
  const current = state.team === club.name;
  return '<div class="club-card' + (current ? ' current' : '') + '">' +
    '<div class="club-row">' +
      '<span class="crest" data-slug="' + (club.real ? club.slug : '') + '" data-domains="' + (club.domains || []).join(',') + '">' + crestSvg(club, 56) + '</span>' +
      '<div style="flex:1"><div class="card-title-lg" style="margin-top:0">' + esc(club.name) + '</div>' +
      '<div class="card-note">' + esc(club.desc) + '</div></div>' +
    '</div>' + rosterHtml(club) +
    '<div class="card-meta" style="margin-top:14px">' +
      '<span class="tag ' + (eligible ? 'green' : 'red') + '">' + formatNum(club.req) + ' MMR required</span>' +
      '<span class="tag">' + esc(club.region) + '</span>' +
      '<span class="tag cyan">Roster ' + club.roster + '</span>' +
      '<span class="tag">' + club.salary + ' ¢/week</span>' +
      '<span class="tag gold">' + formatNum(club.signBonus || 0) + ' ¢ signing</span>' +
    '</div>' +
    '<button class="btn ' + (current ? '' : 'btn-primary') + ' btn-block" data-action="join" data-team="' + esc(club.name) + '"' +
    (!eligible || current ? ' disabled' : '') + '>' +
    (current ? 'Your club' : (eligible ? 'Sign with club' : 'Locked')) + '</button>' +
  '</div>';
}

function refreshClubList() {
  const list = clubMatches();
  const pages = Math.max(1, Math.ceil(list.length / CLUB_PAGE));
  clubView.page = clamp(clubView.page, 0, pages - 1);
  const slice = list.slice(clubView.page * CLUB_PAGE, (clubView.page + 1) * CLUB_PAGE);
  const target = $('#clubList');
  if (!target) return;
  target.innerHTML = slice.length
    ? slice.map(clubCard).join('')
    : '<div class="empty" style="grid-column:1/-1">' + (clubView.tier === 'available' ? 'No team will sign you yet. Teams recruit from Diamond I (' + formatNum(DIAMOND_MIN) + ' MMR).' : 'No team matches that search.') + '</div>';
  applyLogos();
  $('#clubCount').textContent = formatNum(list.length) + ' team' + (list.length === 1 ? '' : 's');
  $('#clubPager').innerHTML =
    '<button class="btn btn-sm" data-action="clubPage" data-dir="-1"' + (clubView.page === 0 ? ' disabled' : '') + '>Previous</button>' +
    '<span class="card-note">Page ' + (clubView.page + 1) + ' of ' + pages + '</span>' +
    '<button class="btn btn-sm" data-action="clubPage" data-dir="1"' + (clubView.page >= pages - 1 ? ' disabled' : '') + '>Next</button>';
}

function renderClubs() {
  if (!clubView.tier) clubView.tier = state.mmr >= DIAMOND_MIN ? 'available' : 'diamond';
  const currentClub = clubByName(state.team);
  const options = [['available', 'Teams I can join'], ['real', 'Real pro teams'], ['all', 'All teams']]
    .concat(TEAM_TIERS.map(t => [t.id, t.label]), [['funny', 'Funny names']])
    .map(o => '<option value="' + o[0] + '"' + (clubView.tier === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('');

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Clubs &amp; contracts</h1>' +
    '<div class="page-sub">' + formatNum(TEAMS.length) + ' teams recruit from Diamond I upward. Signing boosts your team power and pays a weekly salary.</div></div>' +
    '<div class="card-note">Current MMR <strong style="color:var(--cyan);font-size:18px">' + formatNum(state.mmr) + '</strong></div></div>' +
    (state.mmr < DIAMOND_MIN
      ? '<div class="notice"><div><strong>No team will sign you yet</strong><div class="notice-sub">You need ' + formatNum(DIAMOND_MIN - state.mmr) + ' more MMR to reach Diamond I. Until then, play 1v1 and tournaments, or add friends to queue doubles and standard.</div></div></div>'
      : '') +
    (currentClub && currentClub.name !== 'Free Agent'
      ? '<div class="notice club-notice" style="--notice-accent:' + currentClub.color + '">' +
        '<div><strong>Playing for ' + esc(currentClub.name) + '</strong>' +
        '<div class="notice-sub">Chemistry ' + state.chemistry + '% · Weekly salary ' + currentClub.salary + ' credits · Roster rating ' + currentClub.roster + '</div></div></div>'
      : '') +
    '<div class="club-controls">' +
      '<select class="select" id="clubTier" aria-label="Rank tier">' + options + '</select>' +
      '<input class="input" id="clubSearch" type="search" placeholder="Search team, player, tag or region (EU, NA...)" value="' + esc(clubView.q) + '" aria-label="Search teams">' +
      '<span class="card-note" id="clubCount"></span>' +
    '</div>' +
    (clubView.tier === 'real'
      ? '<div class="card-note" style="margin:-6px 0 14px">Rosters as of ' + ROSTERS_AS_OF + '. Every team competing in RLCS 2027; former teams are not included.</div>'
      : '') +
    '<div class="three-col" id="clubList"></div>' +
    '<div class="pager" id="clubPager"></div>';

  $('#clubTier').addEventListener('change', event => { clubView.tier = event.target.value; clubView.page = 0; refreshClubList(); });
  $('#clubSearch').addEventListener('input', event => { clubView.q = event.target.value; clubView.page = 0; refreshClubList(); });
  refreshClubList();
}

function renderFriends() {
  const mine = state.friends.map(f => ({ ...f, mmr: friendMmr(f) })).sort((a, b) => b.mmr - a.mmr);
  const names = new Set(state.friends.map(f => f.name));
  const suggestions = BOT_NAMES.map((name, index) => ({ name, offset: botOffset(index), mmr: botMmr(name, botOffset(index)) }))
    .filter(p => !names.has(p.name))
    .sort((a, b) => Math.abs(a.mmr - state.mmr) - Math.abs(b.mmr - state.mmr));
  const row = (p, mine) =>
    '<tr><td>' + esc(p.name) + '</td>' +
    '<td><div class="rank-cell"><span class="rank-chip" style="background:' + rankColor(p.mmr) + '"></span>' + esc(rankInfo(p.mmr).name) + '</div></td>' +
    '<td class="num">' + formatNum(p.mmr) + '</td>' +
    '<td class="num"><button class="btn btn-sm" data-action="' + (mine ? 'removeFriend' : 'addFriend') + '" data-name="' + esc(p.name) + '">' + (mine ? 'Remove' : 'Add friend') + '</button></td></tr>';
  const table = (rows, empty, mineList) => rows.length
    ? '<div class="table-wrap"><table><thead><tr><th>Player</th><th>Rank</th><th>MMR</th><th></th></tr></thead><tbody>' + rows.map(r => row(r, mineList)).join('') + '</tbody></table></div>'
    : '<div class="empty">' + empty + '</div>';
  const below = state.mmr < DIAMOND_MIN;

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Friends</h1>' +
    '<div class="page-sub">' + (below
      ? 'Below Diamond you cannot sign for a team. Queue doubles with 1 friend and standard with 2, or enter tournaments.'
      : 'Teams are open to you now. Friends still work as a squad if you are between clubs.') + '</div></div>' +
    '<div class="card-note">' + state.friends.length + ' of ' + MAX_FRIENDS + ' friends</div></div>' +
    '<div class="card"><div class="card-head"><div class="card-title">Your friends</div><div class="card-note">Your best friends make up your squad</div></div>' +
      table(mine, 'You have not added anyone yet. Pick a few from the list below.', true) + '</div>' +
    '<div class="card" style="margin-top:18px"><div class="card-head"><div class="card-title">Players near your rank</div><div class="card-note">Closest first</div></div>' +
      table(suggestions, 'Everyone is already your friend.', false) + '</div>';
}

/* ---------- garage: unlocks and cosmetics ---------- */
function buyItem(id) {
  const it = Play2D.item(id);
  if (!it || state.garage.owned.includes(id)) return;
  if (state.mmr < it.mmr) { showToast('Reach ' + rankInfo(it.mmr).name + ' to unlock this.', 'warn'); return; }
  if (state.credits < it.price) { showToast('Not enough credits.', 'warn'); return; }
  state.credits -= it.price;
  state.garage.owned.push(id);
  state.garage.equipped[it.kind] = id;
  saveState();
  render();
  showToast(it.name + ' bought and equipped.', 'success');
}

function equipItem(id) {
  const it = Play2D.item(id);
  if (!it || !state.garage.owned.includes(id)) return;
  state.garage.equipped[it.kind] = id;
  saveState();
  render();
}

function renderGarage() {
  const groups = [['body', 'Car body'], ['color', 'Paint'], ['trail', 'Boost trail'], ['goal', 'Goal explosion']];
  const eq = state.garage.equipped;
  const card = it => {
    const owned = state.garage.owned.includes(it.id);
    const on = eq[it.kind] === it.id;
    const locked = !owned && state.mmr < it.mmr;
    const swatch = it.kind === 'color' ? '<span class="gar-swatch" style="background:' + it.value + '"></span>' : '';
    let action;
    if (on) action = '<button class="btn btn-sm" disabled>Equipped</button>';
    else if (owned) action = '<button class="btn btn-sm" data-action="equipItem" data-id="' + it.id + '">Equip</button>';
    else if (locked) action = '<span class="card-note">Unlocks at ' + esc(rankInfo(it.mmr).name) + '</span>';
    else action = '<button class="btn btn-sm btn-primary" data-action="buyItem" data-id="' + it.id + '"' + (state.credits < it.price ? ' disabled' : '') + '>Buy · ' + formatNum(it.price) + ' ¢</button>';
    return '<div class="gar-item' + (on ? ' on' : '') + (locked ? ' locked' : '') + '">' + swatch +
      '<div class="gar-name">' + esc(it.name) + '</div>' + (it.desc ? '<div class="card-note">' + esc(it.desc) + '</div>' : '') +
      '<div class="gar-act">' + action + '</div></div>';
  };
  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Garage</h1>' +
    '<div class="page-sub">Spend credits on cosmetics. Higher ranks unlock more. Your equipped car is used in every match you play.</div></div>' +
    '<div class="card-note">Credits <strong style="color:var(--lime);font-size:18px">' + formatNum(state.credits) + '</strong></div></div>' +
    groups.map(g => '<h2 class="gar-head">' + g[1] + '</h2><div class="gar-grid">' + Play2D.COSMETICS.filter(c => c.kind === g[0]).map(card).join('') + '</div>').join('');
}

function renderLeaderboard() {
  const rows = leaderboardRows();
  const yourPosition = rows.findIndex(row => row.you) + 1;
  const opts = [['all', 'Everyone'], ['pros', 'RLCS pros'], ['players', 'Other players']]
    .map(o => '<option value="' + o[0] + '"' + (lbView.filter === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('');

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Global leaderboard</h1>' +
    '<div class="page-sub">Every RLCS 2027 pro plus the simulated ladder around your MMR.</div></div>' +
    '<div class="card-note" style="display:flex;align-items:center;gap:14px">Your position: <strong style="color:var(--cyan);font-size:18px">#' + yourPosition + '</strong> of ' + rows.length +
      '<a class="btn btn-sm" href="/database" style="text-decoration:none">Pro database</a></div></div>' +
    '<div class="club-controls"><select class="select" id="lbFilter" aria-label="Filter players">' + opts + '</select>' +
    '<input class="input" id="lbSearch" type="search" placeholder="Search player or team" value="' + esc(lbView.q) + '" />' +
    '<span class="card-note" id="lbCount"></span></div>' +
    '<div class="card"><div class="table-wrap"><table><thead><tr>' +
      '<th>#</th><th>Player</th><th>Team</th><th>Rank</th><th>MMR</th>' + (Object.keys(proMmr).length ? '<th>Real MMR</th>' : '') + '<th></th>' +
    '</tr></thead><tbody id="lbBody"></tbody></table></div></div>' +
    '<div class="pager" id="lbPager"></div>';
  $('#lbFilter').addEventListener('change', event => { lbView.filter = event.target.value; lbView.page = 0; refreshLeaderboard(); });
  $('#lbSearch').addEventListener('input', event => { lbView.q = event.target.value; lbView.page = 0; refreshLeaderboard(); });
  refreshLeaderboard();
}

function renderAchievements() {
  const cards = ACHIEVEMENTS.map(achievement => {
    const unlocked = state.achievements.includes(achievement.id);
    return '<div class="ach-card' + (unlocked ? ' unlocked' : '') + '">' +
      '<div><div class="ach-name">' + esc(achievement.name) + '</div>' +
      '<div class="ach-desc">' + esc(achievement.desc) + '</div>' +
      '<div class="ach-status">' + (unlocked ? 'Unlocked' : 'Locked') + '</div></div>' +
    '</div>';
  }).join('');

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Achievements</h1>' +
    '<div class="page-sub">Milestones from your road to the pros.</div></div>' +
    '<div class="card-note"><strong style="color:var(--gold);font-size:18px">' + state.achievements.length + ' / ' + ACHIEVEMENTS.length + '</strong> unlocked</div></div>' +
    '<div class="three-col">' + cards + '</div>';
}

function renderSettings() {
  const roleOptions = Object.keys(ROLES).map(key =>
    '<option value="' + key + '"' + (state.role === key ? ' selected' : '') + '>' + esc(ROLES[key].name) + '</option>'
  ).join('');

  $('#app').innerHTML =
    '<div class="page-head"><div><h1 class="page-title">Settings</h1>' +
    '<div class="page-sub">Manage your profile and save data.</div></div></div>' +
    '<div class="settings-grid">' +
      '<div class="card card-pad">' +
        '<div class="card-title" style="margin-bottom:16px">Player profile</div>' +
        '<div class="field"><label>Player name</label><input class="input" id="setName" maxlength="16" value="' + esc(state.name) + '" /></div>' +
        '<div class="field"><label>Play style</label><select class="select" id="setRole">' + roleOptions + '</select></div>' +
        '<button class="btn btn-primary" data-action="saveSettings">Save profile</button>' +
      '</div>' +
      '<div class="card card-pad">' +
        '<div class="card-title" style="margin-bottom:16px">Save data</div>' +
        '<p class="card-desc">Progress is saved automatically in this browser. Export a backup so you can move it between devices.</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">' +
          '<button class="btn" data-action="export">Export save</button>' +
          '<button class="btn" data-action="import">Import save</button>' +
        '</div>' +
        '<div class="card-title" style="margin:22px 0 14px;color:var(--red)">Danger zone</div>' +
        '<button class="btn btn-danger" data-action="reset">Reset career</button>' +
      '</div>' +
    '</div>';
}

function countUp(root) {
  root.querySelectorAll('.rd-tile b, .rd-rating b, .rd-big, .stat b, .hero b, .big').forEach(el => {
    if (el.children.length || el.dataset.counted === el.textContent) return;
    const m = el.textContent.match(/^([^\d-]*)(\d[\d,]*\.?\d*)(.*)$/);
    if (!m) return;
    const target = parseFloat(m[2].replace(/,/g, ''));
    if (!isFinite(target) || target === 0) return;
    const dec = (m[2].split('.')[1] || '').length, comma = m[2].includes(',');
    const fmt = v => { let t = v.toFixed(dec); if (comma) t = Number(t).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); return m[1] + t + m[3]; };
    const final = el.textContent, t0 = performance.now(), dur = 650;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? fmt(target * e) : final;
      if (k < 1) requestAnimationFrame(step); else el.dataset.counted = final;
    };
    requestAnimationFrame(step);
  });
}
let lastRenderTab = null;
function uiEnter() {
  const a = document.getElementById('app');
  if (!a) return;
  a.classList.remove('enter'); void a.offsetWidth; a.classList.add('enter');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(() => countUp(a));
}
window.uiEnter = uiEnter;
function render() {
  if (currentTab === lastRenderTab) { const a0 = document.getElementById('app'); if (a0) a0.classList.remove('enter'); }
  if (currentTab !== 'dashboard' && simTimer) stopSim();
  document.body.classList.toggle('career-mode', currentTab === 'career');
  renderHeader();
  switch (currentTab) {
    case 'career': if (window.Career) window.Career.render(); break;
    case 'manager': if (window.Manager) window.Manager.render(); break;
    case 'training': renderTraining(); break;
    case 'matches': renderMatches(); break;
    case 'clubs': renderClubs(); break;
    case 'friends': renderFriends(); break;
    case 'garage': renderGarage(); break;
    case 'leaderboard': renderLeaderboard(); break;
    case 'achievements': renderAchievements(); break;
    case 'settings': renderSettings(); break;
    default: renderDashboard(); break;
  }
  if (currentTab !== lastRenderTab) { lastRenderTab = currentTab; if (currentTab !== 'career') uiEnter(); }
  else if (currentTab !== 'career') { const a = document.getElementById('app'); if (a) a.classList.remove('enter'); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============================== EVENTS ============================== */

function handleAction(action, element) {
  switch (action) {
    case 'settings': if (goTab('settings')) break; currentTab = 'settings'; render(); break;
    case 'leave-career':
      if (goTab('dashboard')) break;
      currentTab = 'dashboard';
      render();
      if (!hasSavedGame && !playerOnboardShown) showOnboarding();
      break;
    case 'career': if (window.Career) window.Career.action(element); break;
    case 'mgr': if (window.Manager) window.Manager.action(element); break;
    case 'closeModal': closeModal(); break;
    case 'train': train(element.dataset.id); break;
    case 'spend': spendPoint(element.dataset.key); break;
    case 'play': playMatch(element.dataset.id); break;
    case 'sim': simulateMatch(element.dataset.id); break;
    case 'buyItem': buyItem(element.dataset.id); break;
    case 'equipItem': equipItem(element.dataset.id); break;
    case 'join': joinClub(element.dataset.team); break;
    case 'lbPage': lbView.page += Number(element.dataset.dir); refreshLeaderboard(); break;
    case 'dashTab': dashTab = element.dataset.view; render(); break;
    case 'jump': jumpDays(Number(element.dataset.n) || 1); break;
    case 'simToggle': toggleSim(); break;
    case 'calMonth': calView.month += Number(element.dataset.dir); render(); break;
    case 'calDay': {
      const day = Number(element.dataset.day);
      calView.selected = day;
      if (day > state.day) { jumpDays(day - state.day); } else { render(); }
      break;
    }
    case 'news': newsIdx = Number(element.dataset.i) || 0; render(); break;
    case 'goto': currentTab = element.dataset.tab; render(); break;
    case 'addFriend': addFriend(element.dataset.name); break;
    case 'removeFriend': removeFriend(element.dataset.name); break;
    case 'clubPage': clubView.page = Math.max(0, clubView.page + Number(element.dataset.dir)); refreshClubList(); break;
    case 'claim': claimContract(); break;
    case 'rest': rest(); break;
    case 'watch3d': window.location.href = '/match3d.html?tier=' + careerTier(state.mmr); break;
    case 'saveSettings': {
      const nameInput = $('#setName');
      const roleInput = $('#setRole');
      state.name = (nameInput && nameInput.value.trim().slice(0, 16)) || 'Rookie';
      state.role = (roleInput && roleInput.value) || 'allrounder';
      saveState();
      render();
      showToast('Profile updated.', 'success');
      break;
    }
    case 'export': {
      const backup = buildBackup();
      const json = JSON.stringify(backup, null, 2);
      const fileName = 'road-to-pro-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      openModal({
        title: 'Export save',
        html: '<p class="card-desc">This backup holds your player career' + (backup.club ? ' and your club career' : '') + '. Download the file or copy the text, then keep it somewhere safe.</p>' +
          '<textarea class="textarea" id="exportText" readonly>' + esc(json) + '</textarea>',
        buttons: [{
          label: 'Download file',
          class: 'btn-primary',
          onClick: () => {
            try {
              const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = fileName;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 2000);
              showToast('Backup downloaded.', 'success');
            } catch (error) {
              showToast('Could not create the file. Copy the text instead.', 'warn');
            }
          }
        }, {
          label: 'Copy to clipboard',
          onClick: () => {
            const text = $('#exportText');
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(text.value)
                .then(() => showToast('Save copied to clipboard.', 'success'))
                .catch(() => { text.select(); showToast('Press Ctrl+C to copy.', 'info'); });
            } else {
              text.select();
              showToast('Press Ctrl+C to copy.', 'info');
            }
          }
        }, { label: 'Close', onClick: closeModal }]
      });
      break;
    }
    case 'import':
      openModal({
        title: 'Import save',
        html: '<p class="card-desc">Choose a backup file, or paste one below. A backup can hold your player career, your club career, or both. This replaces the matching saved progress.</p>' +
          '<input class="input" type="file" id="importFile" accept=".json,application/json" />' +
          '<textarea class="textarea" id="importText" placeholder="Paste backup JSON here..."></textarea>',
        buttons: [{
          label: 'Import save',
          class: 'btn-primary',
          onClick: () => {
            try {
              const text = ($('#importText').value || '').trim();
              const parsed = JSON.parse(text);
              const message = restoreBackup(parsed);
              closeModal();
              // The club view on /career reloads itself; every other page sends you to the player career.
              if (currentTab !== 'career' && !goTab('dashboard')) { currentTab = 'dashboard'; render(); }
              showToast(message, 'success');
            } catch (error) {
              const reason = String((error && error.message) || '');
              if (reason === 'Full') showToast('All three club slots are full. Delete one first.', 'warn');
              else if (reason === 'Empty') showToast('That backup does not hold a career.', 'warn');
              else showToast('That is not a Road To Pro backup.', 'warn');
            }
          }
        }]
      });
      (() => {
        const fileInput = $('#importFile');
        if (!fileInput) return;
        fileInput.addEventListener('change', () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const text = $('#importText');
            if (text) text.value = String(reader.result || '');
            showToast('File loaded. Select Import save.', 'info');
          };
          reader.readAsText(file);
        });
      })();
      break;
    case 'reset':
      openModal({
        title: 'Reset career?',
        html: '<p class="card-desc">This permanently deletes your current career: rank, stats, club, achievements and contracts.</p>' +
          '<p class="card-note" style="margin-top:12px;color:var(--red)">This cannot be undone unless you exported a backup.</p>',
        buttons: [
          { label: 'Cancel', onClick: closeModal },
          {
            label: 'Yes, reset',
            class: 'btn-danger',
            onClick: () => {
              localStorage.removeItem(SAVE_KEY);
              state = defaultState();
              closeModal();
              if (!goTab('dashboard')) { currentTab = 'dashboard'; render(); showOnboarding(); }
            }
          }
        ]
      });
      break;
    default: break;
  }
}

document.addEventListener('click', event => {
  const tabButton = event.target.closest('#tabs .tab');
  if (tabButton) {
    const tab = tabButton.dataset.tab;
    if (goTab(tab)) return;
    currentTab = tab;
    render();
    if (currentTab === 'dashboard' && !hasSavedGame && !playerOnboardShown) showOnboarding();
    return;
  }

  const proButton = event.target.closest('[data-pro]');
  if (proButton) { showProProfile(proButton.dataset.pro); return; }

  const modalButton = event.target.closest('[data-modal-btn]');
  if (modalButton) {
    const button = modalButtons[Number(modalButton.dataset.modalBtn)];
    if (button && typeof button.onClick === 'function') button.onClick();
    return;
  }

  const actionElement = event.target.closest('[data-action]');
  if (actionElement) {
    handleAction(actionElement.dataset.action, actionElement);
  }
});

$('#modalBackdrop').addEventListener('click', event => {
  if (event.target.id === 'modalBackdrop' && modalClosable) closeModal();
});

document.addEventListener('keydown', event => {
  const modalOpen = !$('#modalBackdrop').classList.contains('hidden');
  if (!modalOpen) return;
  if (event.key === 'Escape' && modalClosable) { closeModal(); return; }
  if (event.key !== 'Tab') return;
  // Keep Tab inside the dialog.
  const items = modalFocusables();
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const inside = $('#modal').contains(document.activeElement);
  if (event.shiftKey && (!inside || document.activeElement === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
    event.preventDefault();
    first.focus();
  }
});

/* ============================== BOOT ============================== */

render();

const hasSavedGame = (() => {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch (error) {
    return false;
  }
})();

if (!hasSavedGame && currentTab !== 'career') showOnboarding();
if (window.bootNotice) { saveState(); showToast(window.bootNotice, 'warn'); }
