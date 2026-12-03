/* Team database: about 6,000 teams from Diamond up, generated from a fixed seed so every browser sees the same ones.
   Pro-sounding names are built from word lists; the funny ones are hand-written and only appear in the lower tiers. */
(function () {
  'use strict';

  // Tiers: first/last MMR a team asks for, how many teams, how many of them are the hand-written funny kind.
  const TIERS = [
    { id: 'diamond',  label: 'Diamond',           min: 1440, max: 1799, count: 2300, funny: 140, color: '#5aa9ff' },
    { id: 'champion', label: 'Champion',          min: 1800, max: 2159, count: 1700, funny: 70,  color: '#b06bff' },
    { id: 'gc',       label: 'Grand Champion',    min: 2160, max: 2519, count: 1100, funny: 25,  color: '#ff5fa2' },
    { id: 'ssl',      label: 'Supersonic Legend', min: 2520, max: 2759, count: 600,  funny: 7,   color: '#ff8a3d' },
    { id: 'pro',      label: 'Pro League',        min: 2760, max: 3500, count: 300,  funny: 0,   color: '#ff4b4b' }
  ];

  // Teams that were already in saved games keep their old numbers.
  const LEGACY = [
    { name: 'Diamond Dynamics', short: 'DD', req: 1440, roster: 80, salary: 140, signBonus: 750, color: '#5aa9ff', desc: 'A dominant ranked squad chasing pro status.', tier: 'diamond', region: 'EU' },
    { name: 'Champion Crew', short: 'CC', req: 1800, roster: 90, salary: 190, signBonus: 1000, color: '#b06bff', desc: 'One step from the professional circuit.', tier: 'champion', region: 'NA' },
    { name: 'GC Galaxy', short: 'GG', req: 2160, roster: 98, salary: 250, signBonus: 1400, color: '#ff5fa2', desc: 'Elite players, elite expectations.', tier: 'gc', region: 'EU' },
    { name: 'SSL Syndicate', short: 'SL', req: 2520, roster: 106, salary: 320, signBonus: 1900, color: '#ff8a3d', desc: 'The best of the best in ranked play.', tier: 'ssl', region: 'NA' },
    { name: 'RLCS Academy', short: 'RA', req: 2760, roster: 114, salary: 420, signBonus: 2600, color: '#ff4b4b', desc: 'Official pro-league development team.', tier: 'pro', region: 'EU' },
    { name: 'World Elite', short: 'WE', req: 3300, roster: 125, salary: 600, signBonus: 4000, color: '#fff36b', desc: 'A genuine championship contender.', tier: 'pro', region: 'NA' }
  ];


  // The real pro organisations of the RLCS 2027 Club Championship (Kick-Off, London, 9-13 Dec 2026). Order is roughly how strong
  // they are; req is the MMR a player needs to sign. Rosters are only filled in where they were announced or reported by
  // several outlets (pro-gamer.gg 28 Nov 2026, Sheep Esports, esports.gg). Everything else says "not announced" instead of guessing.
  const ROSTERS_AS_OF = '28 Nov 2026';
  const DOMAINS = {'team-falcons': ['falcons.gg'], 'spacestation-gaming': ['spacestation.gg', 'spacestationgaming.com'], 'karmine-corp': ['karminecorp.fr'], 'fut-esports': ['futesports.com', 'fut.gg'], 'gentle-mates': ['gentlemates.com', 'gentlemates.gg'], 'team-vitality': ['vitality.gg'], 'nrg': ['nrg.gg'], 'gen-g-mobil1-racing': ['geng.gg'], 'shopify-rebellion': ['shopifyrebellion.gg', 'rebellion.gg'], 'twisted-minds': ['twistedminds.gg', 'twistedminds.sa'], 'ninjas-in-pyjamas': ['nip.gg'], 'all-gamers-global': ['allgamers.gg'], 'manchester-city-esports': ['mancity.com'], 'furia': ['furia.gg'], 'faze-clan': ['fazeclan.com'], 'wildcard': ['wildcard.gg'], 'pwr': ['pwr.gg', 'pwrgg.com'], 'geekay-esports': ['geekay.com'], 'team-heretics': ['heretics.gg'], 'wolves-esports': ['wolves.gg'], 'pioneers': ['pioneers.gg'], 'm80': ['m80.gg'], 'not': ['notesports.gg'], 'pcs-stride': ['g2esports.com']};
  // Extra real teams: former RLCS organisations and the teams on the RLCS 2026 regional leaderboards (no rosters listed).
  const EXTRA = [
    { name: 'Cloud9', region: 'NA', req: 2790, kind: 'legend', domains: ['cloud9.gg'] },
    { name: 'G2 Esports', region: 'EU', req: 2776, kind: 'legend', domains: ['g2esports.com'] },
    { name: 'Dignitas', region: 'NA', req: 2762, kind: 'legend', domains: ['dignitas.gg'] },
    { name: 'Complexity Gaming', region: 'NA', req: 2748, kind: 'legend', domains: ['complexity.gg'] },
    { name: 'Team BDS', region: 'EU', req: 2734, kind: 'legend', domains: ['teambds.com'] },
    { name: 'Moist Esports', region: 'NA', req: 2720, kind: 'legend', domains: ['moistesports.com'] },
    { name: 'Evil Geniuses', region: 'NA', req: 2706, kind: 'legend', domains: ['evilgeniuses.gg'] },
    { name: 'Version1', region: 'NA', req: 2692, kind: 'legend', domains: ['version1.gg'] },
    { name: 'Method', region: 'NA', req: 2678, kind: 'legend', domains: ['method.gg'] },
    { name: 'Rogue', region: 'NA', req: 2664, kind: 'legend', domains: ['rogue.gg'] },
    { name: 'Endpoint', region: 'EU', req: 2650, kind: 'legend', domains: ['endpoint.gg'] },
    { name: 'OpTic Gaming', region: 'NA', req: 2636, kind: 'legend', domains: ['optic.gg'] },
    { name: 'Guild Esports', region: 'EU', req: 2622, kind: 'legend', domains: ['guildesports.com'] },
    { name: 'Renegades', region: 'OCE', req: 2608, kind: 'legend', domains: ['renegades.gg'] },
    { name: 'Ground Zero Gaming', region: 'OCE', req: 2594, kind: 'legend', domains: ['groundzero.gg'] },
    { name: 'Chiefs Esports Club', region: 'OCE', req: 2580, kind: 'legend', domains: ['chiefs.gg'] },
    { name: 'Gale Force Esports', region: 'NA', req: 2566, kind: 'legend', domains: ['galeforce.gg'] },
    { name: 'Mock-It Esports', region: 'EU', req: 2552, kind: 'legend', domains: ['mockit.gg'] },
    { name: 'Northern Gaming', region: 'EU', req: 2538, kind: 'legend', domains: ['northerngaming.gg'] },
    { name: 'FlipSid3 Tactics', region: 'EU', req: 2524, kind: 'legend', domains: ['flipsid3.com'] },
    { name: 'Renault Vitality', region: 'EU', req: 2510, kind: 'legend', domains: ['vitality.gg'] },
    { name: 'iBUYPOWER Cosmic', region: 'NA', req: 2496, kind: 'legend', domains: ['ibuypower.com'] },
    { name: 'Team Queso', region: 'EU', req: 2482, kind: 'legend', domains: ['teamqueso.gg'] },
    { name: 'The General NRG', region: 'EU', req: 2468, kind: 'legend', domains: ['nrg.gg'] },
    { name: 'The Ultimates', region: 'EU', req: 2454, kind: 'legend', domains: ['theultimates.gg'] },
    { name: 'Singularity', region: 'NA', req: 2440, kind: 'legend', domains: ['singularity.gg'] },
    { name: 'Veloce Esports', region: 'EU', req: 2426, kind: 'legend', domains: ['veloce.gg'] },
    { name: 'Team Envy', region: 'NA', req: 2412, kind: 'legend', domains: ['teamenvy.gg'] },
    { name: 'Ghost Gaming', region: 'NA', req: 2398, kind: 'legend', domains: ['ghostgaming.gg'] },
    { name: 'Williamsburg Whalers', region: 'NA', req: 2384, kind: 'legend', domains: [] },
    { name: 'Orlando Pirates Exdee', region: 'SSA', req: 2370, kind: 'legend', domains: ['orlandopirates.co.za'] },
    { name: 'Team Reciprocity', region: 'NA', req: 2356, kind: 'legend', domains: [] },
    { name: 'Sandrock Gaming', region: 'EU', req: 2342, kind: 'legend', domains: ['sandrock.gg'] },
    { name: 'Oxygen Esports', region: 'NA', req: 2328, kind: 'legend', domains: ['oxygen.gg'] },
    { name: 'FC Barcelona Esports', region: 'EU', req: 2314, kind: 'legend', domains: ['fcbarcelona.com'] },
    { name: 'mousesports', region: 'EU', req: 2300, kind: 'legend', domains: ['mousesports.com'] },
    { name: 'Cosmic Divide', region: 'NA', req: 2286, kind: 'legend', domains: [] },
    { name: 'Virtus.pro', region: 'NA', req: 2272, kind: 'legend', domains: ['virtus.pro'] },
    { name: 'Team Secret', region: 'SAM', req: 2258, kind: 'legend', domains: ['teamsecret.gg'] },
    { name: 'MIBR', region: 'SAM', req: 2244, kind: 'legend', domains: ['mibr.gg'] },
    { name: 'TSM', region: 'APAC', req: 2230, kind: 'legend', domains: ['tsm.gg'] },
    { name: 'Dire Wolves', region: 'OCE', req: 2216, kind: 'legend', domains: ['direwolves.com'] },
    { name: 'ORDER', region: 'OCE', req: 2202, kind: 'legend', domains: ['order.gg'] },
    { name: 'Bravado Gaming', region: 'OCE', req: 2188, kind: 'legend', domains: [] },
    { name: 'Lazer Esports', region: 'OCE', req: 2174, kind: 'legend', domains: [] },
    { name: '00 Nation', region: 'NA', req: 2160, kind: 'legend', domains: [] },
    { name: 'Pittsburgh Knights', region: 'NA', req: 2146, kind: 'legend', domains: ['pittsburghknights.com'] },
    { name: 'Novo Esports', region: 'EU', req: 2330, kind: 'regional', domains: [] },
    { name: 'Magnifico', region: 'EU', req: 2308, kind: 'regional', domains: [] },
    { name: 'Kaydop Corp', region: 'EU', req: 2286, kind: 'regional', domains: [] },
    { name: 'WIP Esports', region: 'EU', req: 2264, kind: 'regional', domains: [] },
    { name: 'GriddyGoose', region: 'EU', req: 2242, kind: 'regional', domains: [] },
    { name: 'Synergy', region: 'EU', req: 2220, kind: 'regional', domains: [] },
    { name: 'GHT', region: 'EU', req: 2198, kind: 'regional', domains: [] },
    { name: 'Team BSK', region: 'EU', req: 2176, kind: 'regional', domains: [] },
    { name: 'Cloud eSport', region: 'EU', req: 2154, kind: 'regional', domains: [] },
    { name: 'Inner Sircle', region: 'EU', req: 2132, kind: 'regional', domains: [] },
    { name: 'Kalogeras', region: 'EU', req: 2110, kind: 'regional', domains: [] },
    { name: 'GentleBench', region: 'EU', req: 2088, kind: 'regional', domains: [] },
    { name: 'Dreifach Reset', region: 'EU', req: 2066, kind: 'regional', domains: [] },
    { name: 'Seleção', region: 'EU', req: 2044, kind: 'regional', domains: [] },
    { name: 'CALIENTE', region: 'EU', req: 2022, kind: 'regional', domains: [] },
    { name: 'GameWard', region: 'EU', req: 2000, kind: 'regional', domains: [] },
    { name: 'Erah Esport', region: 'EU', req: 1978, kind: 'regional', domains: [] },
    { name: 'WYLDE', region: 'EU', req: 1956, kind: 'regional', domains: [] },
    { name: 'Canterbury-Bankstown Bulldogs', region: 'OCE', req: 2330, kind: 'regional', domains: [] },
    { name: 'Take Flyte', region: 'OCE', req: 2308, kind: 'regional', domains: [] },
    { name: 'Nokar Esports', region: 'OCE', req: 2286, kind: 'regional', domains: [] },
    { name: 'Miami Metro', region: 'OCE', req: 2264, kind: 'regional', domains: [] },
    { name: 'Team Abyssal', region: 'OCE', req: 2242, kind: 'regional', domains: [] },
    { name: 'GG Gaming Game', region: 'OCE', req: 2220, kind: 'regional', domains: [] },
    { name: 'Batman on Wheels', region: 'OCE', req: 2198, kind: 'regional', domains: [] },
    { name: 'Heartless Esports', region: 'OCE', req: 2176, kind: 'regional', domains: [] },
    { name: 'Team FreeZ', region: 'OCE', req: 2154, kind: 'regional', domains: [] },
    { name: 'KINOTROPE gaming', region: 'APAC', req: 2330, kind: 'regional', domains: [] },
    { name: 'Northstar Gaming', region: 'APAC', req: 2308, kind: 'regional', domains: [] },
    { name: 'Jungle Juicers!', region: 'APAC', req: 2286, kind: 'regional', domains: [] },
    { name: 'God Speed', region: 'APAC', req: 2264, kind: 'regional', domains: [] },
    { name: '3CATS', region: 'APAC', req: 2242, kind: 'regional', domains: [] },
    { name: 'Dreamstation', region: 'APAC', req: 2220, kind: 'regional', domains: [] },
    { name: 'Nagatomo Ninjas', region: 'APAC', req: 2198, kind: 'regional', domains: [] },
    { name: 'Strictly Business', region: 'NA', req: 2330, kind: 'regional', domains: [] },
    { name: 'Next2Nu Esports', region: 'NA', req: 2308, kind: 'regional', domains: [] },
    { name: '100X35 Esports', region: 'NA', req: 2286, kind: 'regional', domains: [] },
    { name: 'Lotus 8 Esports', region: 'NA', req: 2264, kind: 'regional', domains: [] },
    { name: 'Team Silenced', region: 'NA', req: 2242, kind: 'regional', domains: [] },
    { name: 'BS+COMPETITION', region: 'SAM', req: 2330, kind: 'regional', domains: [] },
    { name: 'Novadrift', region: 'SAM', req: 2308, kind: 'regional', domains: [] },
    { name: 'NuTorious', region: 'SAM', req: 2286, kind: 'regional', domains: [] },
    { name: 'Bigodes', region: 'SAM', req: 2264, kind: 'regional', domains: [] },
    { name: 'Dream Esports', region: 'SAM', req: 2242, kind: 'regional', domains: [] },
    { name: 'Enosis Esports', region: 'SAM', req: 2220, kind: 'regional', domains: [] },
    { name: 'Emerald', region: 'SAM', req: 2198, kind: 'regional', domains: [] },
    { name: 'Sanificados', region: 'SAM', req: 2176, kind: 'regional', domains: [] },
    { name: 'Chromax', region: 'SAM', req: 2154, kind: 'regional', domains: [] },
    { name: 'R8 Esports', region: 'MENA', req: 2330, kind: 'regional', domains: [] },
    { name: 'DOS', region: 'MENA', req: 2308, kind: 'regional', domains: [] },
    { name: 'Rafha Esports', region: 'MENA', req: 2286, kind: 'regional', domains: [] },
    { name: 'Team Stallions', region: 'MENA', req: 2264, kind: 'regional', domains: [] },
    { name: 'Everything', region: 'MENA', req: 2242, kind: 'regional', domains: [] },
    { name: 'Sleeping', region: 'MENA', req: 2220, kind: 'regional', domains: [] },
    { name: 'Nothing', region: 'MENA', req: 2198, kind: 'regional', domains: [] },
    { name: 'MMT', region: 'MENA', req: 2176, kind: 'regional', domains: [] },
    { name: 'Five Fears', region: 'SSA', req: 2330, kind: 'regional', domains: [] },
    { name: 'Brocrocros', region: 'SSA', req: 2308, kind: 'regional', domains: [] },
    { name: 'Synthesis', region: 'SSA', req: 2286, kind: 'regional', domains: [] },
    { name: 'Death Cloud Esports', region: 'SSA', req: 2264, kind: 'regional', domains: [] },
    { name: 'Astronic Esports', region: 'SSA', req: 2242, kind: 'regional', domains: [] },
    { name: 'ROUNDS', region: 'SSA', req: 2220, kind: 'regional', domains: [] },
    { name: 'Amapiano', region: 'SSA', req: 2198, kind: 'regional', domains: [] },
    { name: 'BTF Esports', region: 'SSA', req: 2176, kind: 'regional', domains: [] },
    { name: 'White Rabbit Gaming', region: 'SSA', req: 2154, kind: 'regional', domains: [] }
  ];
  const REAL = [
    { name: 'Team Falcons', slug: 'team-falcons', region: 'MENA', req: 3500, players: ['Rw9', 'Kiileerrz', 'dralii'] },
    { name: 'Spacestation Gaming', slug: 'spacestation-gaming', region: 'NA', req: 3470, players: ['zach', 'reveal', 'solar'] },
    { name: 'Karmine Corp', slug: 'karmine-corp', region: 'EU', req: 3440, players: ['M0nkey M00n', 'bibbaba', 'reyyn'], coach: 'Extra' },
    { name: 'FUT Esports', slug: 'fut-esports', region: 'NA', req: 3410, players: ['CHEESE.', 'justin.', 'Lj'], sub: 'gear' },
    { name: 'Gentle Mates', slug: 'gentle-mates', region: 'EU', req: 3380, players: ['Atow', 'Vatira', 'zen'], coach: 'Ferra' },
    { name: 'Team Vitality', slug: 'team-vitality', region: 'EU', req: 3350, players: ['diaz', 'nass', 'Oski'] },
    { name: 'NRG', slug: 'nrg', region: 'NA', req: 3320, players: [] },
    { name: 'Gen.G Mobil1 Racing', slug: 'gen-g-mobil1-racing', region: 'NA', req: 3290, players: ['BeastMode', 'Chronic', 'Tawk'] },
    { name: 'Shopify Rebellion', slug: 'shopify-rebellion', region: 'NA', req: 3260, players: ['Firstkiller', 'Atomic', 'Daniel'] },
    { name: 'Twisted Minds', slug: 'twisted-minds', region: 'MENA', req: 3230, players: ['Ghaazi', 'trk511', 'Nwpo'] },
    { name: 'Ninjas in Pyjamas', slug: 'ninjas-in-pyjamas', region: 'EU', req: 3200, players: ['crr', 'prozy', 'stizzy'] },
    { name: 'All Gamers Global', slug: 'all-gamers-global', region: 'EU', req: 3170, players: ['Archie', 'Joyo', 'oaly'] },
    { name: 'Manchester City Esports', slug: 'manchester-city-esports', region: 'EU', req: 3140, players: ['rise', 'accro', 'TempoH'], coach: 'n0ah' },
    { name: 'FURIA', slug: 'furia', region: 'SAM', req: 3110, players: [] },
    { name: 'FaZe Clan', slug: 'faze-clan', region: 'SAM', req: 3080, players: [] },
    { name: 'Wildcard', slug: 'wildcard', region: 'OCE', req: 3040, players: [] },
    { name: 'PWR', slug: 'pwr', region: 'OCE', req: 3010, players: ['gus', 'Fiberr', 'Fever'] },
    { name: 'Geekay Esports', slug: 'geekay-esports', region: 'EU', req: 2980, players: ['Seikoo', 'juicy', 'mtzr'] },
    { name: 'Team Heretics', slug: 'team-heretics', region: 'EU', req: 2950, players: [] },
    { name: 'Wolves Esports', slug: 'wolves-esports', region: 'ASIA', req: 2920, players: [] },
    { name: 'Pioneers', slug: 'pioneers', region: 'SSA', req: 2890, players: [] },
    { name: 'M80', slug: 'm80', region: 'NA', req: 2860, players: [] },
    { name: 'NOT', slug: 'not', region: 'MENA', req: 2830, players: [] },
    { name: 'PCS Stride', slug: 'pcs-stride', region: 'SAM', req: 2800, players: [] }
  ];

  // Hand-written. Deadpan, specific, mostly things people actually say, put up with or get wrong. Roughly in the order they are used.
  const FUNNY = [
    'Centering Continues', 'Calculated.', 'No Problem.', 'Whoops...', 'Wow! Nice Shot! Wow!', 'I Got It! I Got It!',
    'Sorry! Sorry! Sorry!', 'What A Save! (Own Goal)', 'Close One!', 'Thanks! Thanks! Thanks!', 'Great Pass (It Was A Clear)',
    'Defending...', 'All Yours (Please)', 'Double Commit United', 'Triple Commit Athletic', 'Fake Challenge FC',
    'Ball Chasers Anonymous', 'Open Net Specialists', 'Missed Open Nets Rovers', 'Own Goal Enthusiasts', 'Never Rotated',
    'Small Pad Hoarders', 'Demo\'d By Our Own Teammate', 'Teammate Bump Club', 'Ping 180 FC', 'Packet Loss United',
    'Sydney Server, Leeds Residents', 'Wi-Fi Is In The Other Room', 'Dad Is Using The Wi-Fi', 'Mum Said Ten More Minutes',
    'Exam Season Dropouts', 'Back In Ten Minutes', 'AFK Kettle On', 'Gone To Make A Brew', 'Dinner\'s Ready Dave',
    'Dog Walkers FC', 'Lower Mid Table Athletic', 'Hardstuck Since 2016', 'Still Hardstuck', 'Placed Higher Than Expected',
    'Smurf Account Appreciation Society', 'Slightly Above Average', 'Peaked In Silver', 'Rank Reset Survivors',
    'We Play Better Tired', 'Carried By The Third One', 'The Guys From The Discord', 'Randoms From Quick Chat',
    'Tuesday Night Regulars', 'Eight Hours On A Weeknight', 'Called In Sick (Rocket League)', 'Sick Day Strikers',
    'Late To Work FC', 'Wrong Lobby Again', 'Practice Was Cancelled', 'We Do Not Scrim', 'Coach Is Asleep',
    'Our Coach Is A Spreadsheet', 'Manager Is Dave\'s Mum', 'Sponsored By Gary\'s Garage', 'Funded By Student Loans',
    'Overdraft Esports', 'Cost Of Living Esports', 'Meal Deal Esports', 'Budget Airline Esports', 'Out Of Office Esports',
    'Zero Hours Esports', 'Probation Period', 'Redundancy Pay', 'Gap Year Gaming', 'Resit Season', 'Detention Squad',
    'Spare Room Esports', 'Garden Shed Esports', 'Loft Conversion Gaming', 'Conservatory Esports', 'Under The Stairs Gaming',
    'Airing Cupboard FC', 'Shared Bedroom Esports', 'Granny\'s Spare Room', 'Upstairs Neighbours Hate Us', 'Thin Walls Esports',
    'Noise Complaint FC', 'Parents Evening', 'Diamond Two, Feels Like Gold', 'Gold Three Mechanics', 'One Rank Away',
    'Top 10% (Of Our Friend Group)', 'Champ 1 Imposters', 'Almost Champ', 'Diamond Three Denial', 'Mid Table Mentality',
    'Fourth In A Three Team League', 'Second Place Has Biscuits', 'Third Biscuit', 'Quarter Past Four', 'Fifteen Minute Warmup',
    'Spare Controller Batteries', 'Loose Change', 'My Controller Is Charging', 'Controller Drift FC', 'Stick Drift Rovers',
    'Left Stick Only', 'Right Stick Is Decorative', 'Thumbs Are Tired', 'Cold Thumbs United', 'Sweaty Palms Social Club',
    'Whoever Hit That Was Me', 'We Were Winning Earlier', 'Not Even Close', 'Sorry About That', 'Everyone Is Lagging Except Me',
    'Disconnected Again', 'Reconnecting...', 'Server Maintenance Survivors', 'Patch Notes Ruined Us', 'Bring Back Last Season',
    'Bring Back Free Play', 'Free Play Champions', 'Training Pack Heroes', 'Good In Training Packs', 'Workshop Map Veterans',
    'Rings Map Regulars', 'Dribble Challenge Dropouts', 'Garden Gnome Gaming', 'Allotment Esports', 'Bus Stop Esports',
    'Night Bus Collective', 'Replacement Bus Service', 'Train Cancelled Gaming', 'Signal Failure Esports', 'Leaves On The Line FC',
    'Rail Replacement Rovers', 'Roadworks Ahead', 'Temporary Traffic Lights', 'Pothole Athletic', 'Roundabout Rangers',
    'Retail Park Esports', 'Car Park Level Three', 'Pay And Display FC', 'Self Checkout Strikers', 'Unexpected Item In Bagging Area',
    'Express Lane Esports', 'Garden Centre Gaming', 'Out Of Stock Esports', 'Click And Collect Club', 'Next Day Delivery FC',
    'Missed Delivery Card', 'Left With A Neighbour', 'Signed For By Someone Else', 'Return To Sender Gaming', 'Parcel Depot Esports',
    'Terms And Conditions Apply', 'Read The Small Print FC', 'Subject To Availability', 'Pending Approval Esports', 'Awaiting Reply',
    'Seen At 14:32', 'Left On Read Esports', 'Reply All Rovers', 'Group Chat Muted', 'Do Not Disturb Gaming',
    'Sunday League Dropouts', 'Five A Side Refugees', 'Pre Season Friendlies', 'Reserves Reserves', 'Bench Warmers United',
    'Substitute Subs', 'Injury Time Specialists', 'Offside Trap Gaming', 'VAR Review Pending', 'Penalty Shootout Survivors',
    'Wrong Side Of The League Table', 'Relegation Dogfight', 'Play Off Heartbreak', 'Goal Difference Merchants', 'Won On Away Goals',
    'Third Kit Only', 'Kit Man Is Carl', 'Carl Is The Captain', 'Carl Was Not Told', 'Carl Is Still Loading',
    'Kevin Is Coming', 'Kevin Had Wifi Issues', 'Steve Has Left The Party', 'Gary Is Available Now', 'Dave Is Muted',
    'Sharon Is Playing Tonight', 'Barry Needs A Minute', 'Trevor Has Joined', 'Janet Is Spectating', 'Keith Disconnected',
    'Ex Bronze Mains', 'Silver Is A State Of Mind', 'Gold By Accident', 'Platinum By Mistake', 'Placement Match Luck',
    'Lucky Rank Reset', 'Rank Anxiety Collective', 'Do Not Check Our MMR', 'MMR Is Just A Number', 'Check The Replay',
    'Watched The Replay, Still Confused', 'Replay Shows Us Winning', 'Instant Replay Denied', 'Goal Explosion Enthusiasts', 'Custom Decal Appreciation Society',
    'Fennec Mains Only', 'Octane Is Fine', 'Octane Forever', 'Dominus Gang Probably', 'Default Car Gaming',
    'Wheels Are Cosmetic', 'Hitbox Is A Lie', 'Ball Cam Dependent', 'Ball Cam Off Allegedly', 'Camera Settings Unchanged',
    'Default Controls Club', 'Deadzone Unknown', 'Sensitivity Is Complicated', 'Boost On Right Trigger', 'Handbrake Is Optional',
    'Jump Is On The Other Button', 'Air Roll Left Is Just Left', 'Half Flip Attempt', 'Wavedash Pending', 'Flip Reset Allegedly',
    'Ceiling Shot Pending', 'Musty Flick Anyway', 'Pinch Shots Only', 'Backboard Reads Unread', 'Kickoff Is Chaos',
    'Kickoff Fakes Only', 'Wasted Boost Collective', 'Rotate Rotate Rotate', 'Last Man Back (Reluctantly)', 'Second Man Is Also Forward',
    'Three Forwards No Goalkeeper', 'Everyone Is Going', 'Nobody Is Going', 'Who Has Back Post', 'Taking Boost Politely'
  ];

  // Word lists for the pro-sounding names.
  const STEMS = ('Vanta Kryo Halcyon Obsidian Zenith Nocturne Apex Solace Ember Tempest Vertex Quasar Axiom Nimbus Cobalt Argon Helix Onyx ' +
    'Saber Valor Rift Strata Meridian Cipher Ion Fathom Sable Talon Vortex Pulse Aegis Orbit Flux Prism Nova Eclipse Cascade Warden Lumen ' +
    'Mirage Phalanx Relic Sovereign Tundra Umbra Vesper Wraith Zephyr Atlas Bastion Cinder Dagger Echelon Forge Gambit Harbor Ironclad ' +
    'Jackal Keystone Lancer Monolith Nomad Outlaw Paragon Quill Ronin Spectre Titan Unity Vanguard Whiteout Xenon Yonder Krix Zorv Nyx ' +
    'Vexa Orin Kaelo Thrax Ixion Draven Corvus Lyra Auric Bolt Crest Dusk Edge Frost Glint Havoc Indigo Jolt Kestrel Lore Marrow Nexus ' +
    'Oracle Pyre Quartz Raze Slate Thorn Ultra Vale Wick Yarrow Zealot Anvil Beacon Citadel Delta Ethos Fable Granite Hollow Ignis ' +
    'Juno Kodiak Larkspur Mantle Nebula Onset Pivot Quest Rampart Sterling Tether Uplink Verge Wildfire Axis Brink Cairn Drift').split(' ');

  const SUFFIX_PRO = ['Esports', 'Gaming', 'Club', 'Collective', 'Syndicate', 'Dynasty', 'Athletic', 'Reign', 'Legion', 'Guild', 'Division', 'Society', 'Alliance', 'Crew', 'Prime', 'Black', 'White', 'Gold', 'Red', 'Blue'];
  const SUFFIX_LOW = ['Academy', 'Rising', 'Juniors', 'Open', 'Esports', 'Gaming', 'Club', 'Collective', 'Crew', 'Youth', 'Next', 'Reserve'];

  const CITIES = [
    ['Berlin', 'EU'], ['Osaka', 'ASIA'], ['Tallinn', 'EU'], ['Lagos', 'MENA'], ['Toronto', 'NA'], ['Seoul', 'ASIA'], ['Madrid', 'EU'], ['Lyon', 'EU'],
    ['Oslo', 'EU'], ['Perth', 'OCE'], ['Dublin', 'EU'], ['Prague', 'EU'], ['Lima', 'SAM'], ['Cairo', 'MENA'], ['Manila', 'ASIA'], ['Austin', 'NA'],
    ['Denver', 'NA'], ['Leeds', 'EU'], ['Porto', 'EU'], ['Zagreb', 'EU'], ['Santiago', 'SAM'], ['Riyadh', 'MENA'], ['Sydney', 'OCE'], ['Seattle', 'NA'],
    ['Malmö', 'EU'], ['Kraków', 'EU'], ['Brisbane', 'OCE'], ['Bogotá', 'SAM'], ['Doha', 'MENA'], ['Hanoi', 'ASIA'], ['Montreal', 'NA'], ['Rotterdam', 'EU'],
    ['Glasgow', 'EU'], ['Nairobi', 'MENA'], ['Auckland', 'OCE'], ['São Paulo', 'SAM'], ['Taipei', 'ASIA'], ['Chicago', 'NA'], ['Helsinki', 'EU'], ['Athens', 'EU'],
    ['Kyiv', 'EU'], ['Dallas', 'NA'], ['Cebu', 'ASIA'], ['Quito', 'SAM'], ['Casablanca', 'MENA'], ['Hamburg', 'EU'], ['Vienna', 'EU'], ['Phoenix', 'NA'],
    ['Adelaide', 'OCE'], ['Buenos Aires', 'SAM'], ['Dubai', 'MENA'], ['Jakarta', 'ASIA'], ['Boston', 'NA'], ['Brno', 'EU'], ['Turin', 'EU'], ['Cork', 'EU'],
    ['Montevideo', 'SAM'], ['Muscat', 'MENA'], ['Busan', 'ASIA'], ['Portland', 'NA'], ['Gdańsk', 'EU'], ['Utrecht', 'EU'], ['Valencia', 'EU'], ['Bergen', 'EU']
  ];
  const MASCOTS = ('Wolves Falcons Vipers Titans Rangers Kings Pirates Ravens Hornets Lynx Stags Foxes Bears Cobras Raptors Stallions Sharks Bison Jaguars Panthers ' +
    'Hawks Rhinos Wasps Owls Mantas Badgers Herons Marauders Sentinels Voyagers Wardens Outriders Monarchs Smiths Vultures Mustangs Kodiaks Orcas Scorpions ' +
    'Harriers Pilots Cavaliers Pioneers Dragons Phoenix Spartans Vikings Samurai Ronin Corsairs Reapers Dynamos Comets Rockets Thunder Storm Blaze Surge').split(' ');
  const UNI = ['Uni Esports', 'University', 'Tech', 'Collegiate'];

  const DESC = {
    diamond: ['Ranked grinders who scrim most evenings.', 'Looking for a consistent third who answers messages.', 'Open tryouts every week, mostly for the rotation.', 'Good mechanics, still working on the rotations.', 'A friendly team with serious ladder ambitions.'],
    champion: ['Tight rotations and a coach who reviews replays.', 'Regional qualifier hopefuls with a full scrim schedule.', 'Strong on defence, looking for a finisher.', 'Fast, aggressive and slightly disorganised.', 'Semi-pro setup with a manager and a practice calendar.'],
    gc: ['Sponsored squad with daily scrims and a analyst.', 'Known for clean rotations and quick counters.', 'Regional contender with a deep bench.', 'Top-of-the-ladder grinders on a pro track.', 'Salary, a coach and a full scrim block.'],
    ssl: ['Full-time roster with staff and a bootcamp budget.', 'Open-bracket regulars with real sponsorship.', 'The ladder\'s best, signing for the league season.', 'Analyst, coach and a travel budget.', 'Chasing a qualifier spot every split.'],
    pro: ['Competes in the pro league with full staff.', 'Contract, coach, analyst, and a trophy cabinet.', 'Title contender with the biggest travel budget.', 'Veteran roster with a long playoff record.', 'Built to win the world championship.']
  };

  // Small seeded random generator so the list is identical everywhere.
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = rng(20261201);
  const pick = list => list[Math.floor(rand() * list.length)];
  const shuffle = list => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };

  const used = new Set(LEGACY.map(t => t.name.toLowerCase()).concat(REAL.map(t => t.name.toLowerCase()), EXTRA.map(t => t.name.toLowerCase())));
  const ROMAN = ['II', 'III', 'IV', 'V', 'VI'];
  function unique(name) {
    let candidate = name;
    let n = 2;
    while (used.has(candidate.toLowerCase())) { candidate = name + ' ' + (n <= 6 ? ROMAN[n - 2] : n); n++; }
    used.add(candidate.toLowerCase());
    return candidate;
  }

  function proName(tierIndex) {
    const low = tierIndex <= 1;
    const roll = rand();
    if (roll < 0.30) return pick(STEMS) + ' ' + pick(low ? SUFFIX_LOW : SUFFIX_PRO);
    if (roll < 0.56) { const city = pick(CITIES); return { name: city[0] + ' ' + pick(MASCOTS), region: city[1] }; }
    if (roll < 0.64) return pick(STEMS) + (low ? ' ' + pick(SUFFIX_LOW) : '');
    if (roll < 0.70) { const city = pick(CITIES); return { name: city[0] + ' ' + pick(UNI), region: city[1] }; }
    if (roll < 0.84) return pick(STEMS) + ' ' + pick(STEMS);
    if (roll < 0.92) { const city = pick(CITIES); return { name: city[0] + ' ' + pick(STEMS), region: city[1] }; }
    return 'Team ' + pick(STEMS);
  }

  // A fresh name that nobody has used yet; only falls back to a numeral if 40 tries all collide.
  function freshName(tierIndex) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const made = proName(tierIndex);
      const name = typeof made === 'string' ? made : made.name;
      if (name.split(' ')[0] === name.split(' ')[1]) continue;
      if (!used.has(name.toLowerCase())) return typeof made === 'string' ? { name } : made;
    }
    return { name: proName(tierIndex).name || proName(tierIndex) };
  }

  function shortOf(name) {
    const letters = name.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(/\s+/).filter(Boolean);
    let tag = letters.length > 1 ? letters.slice(0, 3).map(w => w[0]).join('') : (letters[0] || 'XX').slice(0, 3);
    return tag.toUpperCase();
  }

  const REGIONS = ['NA', 'EU', 'ASIA', 'OCE', 'SAM', 'MENA'];
  function statsFor(req, wobble) {
    const overall = (req - 1440) / (3500 - 1440); // 0 at Diamond I, 1 at the top
    return {
      roster: Math.round(80 + overall * 48 + (wobble || 0)),
      salary: Math.round(140 + Math.pow(overall, 1.4) * 480),
      signBonus: Math.round((750 + Math.pow(overall, 1.6) * 3400) / 50) * 50
    };
  }
  const slugOf = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const funnyPool = shuffle(FUNNY.slice());
  let funnyAt = 0;
  const teams = LEGACY.map(t => ({ ...t }));
  REAL.forEach((r, i) => {
    teams.push({
      name: r.name, slug: r.slug, short: shortOf(r.name), req: r.req, ...statsFor(r.req, 0),
      color: 'hsl(' + Math.floor(hash(r.name) % 360) + ' 70% 58%)',
      desc: 'Official RLCS 2027 Club Championship team.', tier: 'pro', region: r.region,
      real: true, players: r.players, coach: r.coach || '', sub: r.sub || '', domains: DOMAINS[r.slug] || [], kind: 'partner'
    });
  });
  EXTRA.forEach(r => {
    teams.push({
      name: r.name, slug: slugOf(r.name), short: shortOf(r.name), req: r.req, ...statsFor(r.req, 0),
      color: 'hsl(' + Math.floor(hash(r.name) % 360) + ' 70% 58%)',
      desc: r.kind === 'legend' ? 'Former RLCS organisation.' : 'RLCS 2026 ' + r.region + ' contender.',
      tier: 'pro', region: r.region, real: true, players: [], coach: '', sub: '', domains: r.domains, kind: r.kind
    });
  });

  TIERS.forEach((tier, tierIndex) => {
    const entries = [];
    for (let i = 0; i < tier.count; i++) {
      const isFunny = i < tier.funny && funnyAt < funnyPool.length;
      let name, region = pick(REGIONS);
      if (isFunny) {
        name = funnyPool[funnyAt++];
      } else {
        const made = freshName(tierIndex);
        name = made.name;
        if (made.region) region = made.region;
      }
      entries.push({ name: unique(name), region, funny: isFunny });
    }
    shuffle(entries);
    // Spread the MMR requirement across the tier, lowest first.
    entries.forEach((entry, i) => {
      const t = tier.count > 1 ? i / (tier.count - 1) : 0;
      const req = Math.round((tier.min + (tier.max - tier.min) * t) / 5) * 5;
      const wobble = (rand() - 0.5) * 6;
      const color = 'hsl(' + Math.floor(rand() * 360) + ' ' + (55 + Math.floor(rand() * 30)) + '% ' + (52 + Math.floor(rand() * 14)) + '%)';
      teams.push({
        name: entry.name,
        short: shortOf(entry.name),
        req,
        ...statsFor(req, wobble),
        color,
        desc: pick(DESC[tier.id]),
        tier: tier.id,
        region: entry.region,
        funny: entry.funny
      });
    });
  });

  // Highest requirement last inside a tier keeps the browser list sorted by what you can reach.
  teams.sort((a, b) => a.req - b.req || a.name.localeCompare(b.name));

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // An original crest for every team, built from the team's name so it never changes: a shield, circle, hexagon, roundel or
  // diamond, split by a stripe, chevron, hoops or a cross, with the team tag on it. Real organisations can swap in their own
  // logo by dropping assets/logos/<slug>.png (or .svg) into the project.
  function crestSvg(team, size) {
    const h = hash(team.name);
    const hue = parseInt((/hsl\((\d+)/.exec(team.color) || [0, h % 360])[1], 10);
    const a = team.tier && /^#/.test(team.color) ? team.color : 'hsl(' + hue + ' 62% 48%)';
    const b = 'hsl(' + ((hue + 150 + (h >> 3) % 60) % 360) + ' 70% 62%)';
    const ink = 'hsl(' + hue + ' 40% 12%)';
    const shapes = [
      'M32 3 L58 12 V32 C58 46 46 57 32 61 C18 57 6 46 6 32 V12 Z',
      'M32 4 A28 28 0 1 1 31.9 4 Z',
      'M32 3 L57 17.5 V46.5 L32 61 L7 46.5 V17.5 Z',
      'M12 5 H52 Q59 5 59 12 V52 Q59 59 52 59 H12 Q5 59 5 52 V12 Q5 5 12 5 Z',
      'M32 2 L60 32 L32 62 L4 32 Z'
    ];
    const shape = shapes[h % shapes.length];
    const id = 'c' + h.toString(36);
    const marks = [
      '<rect x="0" y="22" width="64" height="12" fill="' + b + '"/>',
      '<path d="M0 40 L32 18 L64 40 V52 L32 30 L0 52 Z" fill="' + b + '"/>',
      '<rect x="0" y="0" width="32" height="64" fill="' + b + '"/>',
      '<rect x="0" y="14" width="64" height="8" fill="' + b + '"/><rect x="0" y="42" width="64" height="8" fill="' + b + '"/>',
      '<path d="M0 0 L64 64 V44 L20 0 Z" fill="' + b + '"/>',
      '<rect x="27" y="0" width="10" height="64" fill="' + b + '"/><rect x="0" y="27" width="64" height="10" fill="' + b + '"/>'
    ];
    const mark = marks[(h >> 5) % marks.length];
    const tag = String(team.short || '').slice(0, 3);
    const fs = tag.length > 2 ? 17 : 21;
    return '<svg viewBox="0 0 64 64" width="' + (size || 56) + '" height="' + (size || 56) + '" role="img" aria-label="' + team.name.replace(/"/g, '') + ' crest">' +
      '<defs><clipPath id="' + id + '"><path d="' + shape + '"/></clipPath></defs>' +
      '<path d="' + shape + '" fill="' + a + '"/><g clip-path="url(#' + id + ')">' + mark + '</g>' +
      '<path d="' + shape + '" fill="none" stroke="' + ink + '" stroke-width="3"/>' +
      '<text x="32" y="' + (32 + fs * 0.36) + '" text-anchor="middle" font-family="Instrument Serif, Georgia, serif" font-size="' + fs + '" fill="' + ink + '" stroke="#fff" stroke-opacity=".85" stroke-width="3" paint-order="stroke">' + tag.replace(/[<&>]/g, '') + '</text></svg>';
  }

  window.crestSvg = crestSvg;
  window.ROSTERS_AS_OF = ROSTERS_AS_OF;
  window.TEAM_TIERS = TIERS;
  window.TEAMS = teams;
  window.TEAM_BY_NAME = new Map(teams.map(t => [t.name, t]));
  window.DIAMOND_MIN = TIERS[0].min;
})();
