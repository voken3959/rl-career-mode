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
  // Snapshot label, not a live date: these are the published 2027 pre-season rosters
  // (reports from late November to mid December 2026), not "today's" roster.
  const ROSTERS_AS_OF = 'December 2026 (2027 pre-season)';
  const DOMAINS = {'team-falcons': ['falcons.gg'], 'spacestation-gaming': ['spacestation.gg', 'spacestationgaming.com'], 'karmine-corp': ['karminecorp.fr'], 'fut-esports': ['futesports.com', 'fut.gg'], 'gentle-mates': ['gentlemates.com', 'gentlemates.gg'], 'team-vitality': ['vitality.gg'], 'nrg': ['nrg.gg'], 'gen-g-mobil1-racing': ['geng.gg'], 'shopify-rebellion': ['shopifyrebellion.gg', 'rebellion.gg'], 'twisted-minds': ['twistedminds.gg', 'twistedminds.sa'], 'ninjas-in-pyjamas': ['nip.gg'], 'all-gamers-global': ['allgamers.gg'], 'manchester-city-esports': ['mancity.com'], 'furia': ['furia.gg'], 'faze-clan': ['fazeclan.com'], 'wildcard': ['wildcard.gg'], 'pwr': ['pwr.gg', 'pwrgg.com'], 'geekay-esports': ['geekay.com'], 'team-heretics': ['heretics.gg'], 'wolves-esports': ['wolves.gg'], 'pioneers': ['pioneers.gg'], 'm80': ['m80.gg'], 'pcs-stride': ['g2esports.com']};
  // Every team on the RLCS 2027 season roster list (rocketdraft.app/rlcs/2027), 72 teams. Requirements come from the roster's average rating.
  const REAL = [
    { name: "Gentle Mates", slug: "gentle-mates", region: "EU", req: 3580, players: ["zen", "Atow.", "Vatira"], coach: "Ferra" },
    { name: "Team Vitality", slug: "team-vitality", region: "EU", req: 3300, players: ["nass", "Oski", "diaz"], coach: "Eversax" },
    { name: "All Gamers Global", slug: "all-gamers-global", region: "EU", req: 2940, players: ["archie", "Joyo", "oaly."], coach: "eekso" },
    { name: "Geekay Esports", slug: "geekay-esports", region: "EU", req: 2910, players: ["juicy", "Seikoo", "mtzr"], coach: "Kassio" },
    { name: "Ikkaku", slug: "ikkaku", region: "EU", req: 2890, players: ["ExoTiiK", "yujin", "Rezears"], coach: "Ekon" },
    { name: "Ninjas in Pyjamas", slug: "ninjas-in-pyjamas", region: "EU", req: 2830, players: ["crr", "Stizzy", "prozy"], coach: "violentpanda" },
    { name: "Karmine Corp", slug: "karmine-corp", region: "EU", req: 2770, players: ["M0nkey M00n", "reyyn", "bibbaba"], coach: "Extra" },
    { name: "Manchester City Esports", slug: "manchester-city-esports", region: "EU", req: 2660, players: ["accro", "TempoH", "rise."], coach: "n0ah" },
    { name: "Pirate Token", slug: "pirate-token", region: "EU", req: 2550, players: ["Growlii", "motion", "Toxiic"] },
    { name: "BIG", slug: "big", region: "EU", req: 2580, players: ["Tox", "osaft", "Nico"], coach: "Kasper" },
    { name: "Radosin Corp", slug: "radosin-corp", region: "EU", req: 2550, players: ["ejby", "Radosin", "Mozzarella"] },
    { name: "Team Heretics", slug: "team-heretics", region: "EU", req: 2610, players: ["AtomiK", "ajg", "dorito"], coach: "Braan." },
    { name: "GRR", slug: "grr", region: "EU", req: 2530, players: ["Gawfs", "Rxii", "rysfox."], coach: "BatOu" },
    { name: "Hey, its me, its joshyv.", slug: "hey-its-me-its-joshyv", region: "EU", req: 2420, players: ["AztraL", "rebmob", "vorce"] },
    { name: "Frites Esports Club", slug: "frites-esports-club", region: "EU", req: 2360, players: ["JWeyts", "Wozyen", "Kiroxsinho"] },
    { name: "OGC FC", slug: "ogc-fc", region: "EU", req: 2330, players: ["Zamberg", "flexx", "Viktor"] },
    { name: "RMH EZ", slug: "rmh-ez", region: "EU", req: 2360, players: ["Hyderr", "Mikeboy", "rust ez95"] },
    { name: "TheCollector", slug: "thecollector", region: "EU", req: 2250, players: ["Pisky", "Mat.", "GiuK"] },
    { name: "Detect Esports", slug: "detect-esports", region: "EU", req: 2250, players: ["shila", "Nuqqet", "Brainiac"] },
    { name: "Rotation Station", slug: "rotation-station", region: "EU", req: 2250, players: ["Chippy", "Mimillo Sama", "noahsaki"] },
    { name: "WLT Gaming", slug: "wlt-gaming", region: "EU", req: 2250, players: ["reeho!", "pukis", "prysm!"] },
    { name: "CKA", slug: "cka", region: "EU", req: 2170, players: ["Nxlly", "kadely", "Cofam"] },
    { name: "joseadores", slug: "joseadores", region: "EU", req: 2170, players: ["Energizer", "sml.", "dj."] },
    { name: "Oxalys Bunch", slug: "oxalys-bunch", region: "EU", req: 2170, players: ["Nolta", "Tomio", "Encore"] },
    { name: "Kaydop Corp", slug: "kaydop-corp", region: "EU", req: 2360, players: ["Fairy Peak!", "Kaydop", "Mawkzy"] },
    { name: "Shopify Rebellion", slug: "shopify-rebellion", region: "NA", req: 3440, players: ["Firstkiller", "Daniel", "Atomic"], coach: "Satthew" },
    { name: "Gen.G Mobil1 Racing", slug: "gen-g-mobil1-racing", region: "NA", req: 3110, players: ["BeastMode", "Tawk", "Chronic"], coach: "ApparentlyJack" },
    { name: "Spacestation Gaming", slug: "spacestation-gaming", region: "NA", req: 3080, players: ["Zach", "reveal", "solar"], coach: "Xp\u00e9re" },
    { name: "FUT Esports", slug: "fut-esports", region: "NA", req: 3020, players: ["Lj.", "justin.", "CHEESE."], coach: "laf", sub: "gear" },
    { name: "M80", slug: "m80", region: "NA", req: 2970, players: ["Joreuz", "drufinho", "Motta"], coach: "Nick" },
    { name: "NRG", slug: "nrg", region: "NA", req: 2890, players: ["2Piece", "Wahvey", "frosty"], coach: "adam_baguette", sub: "mizu" },
    { name: "lsf", slug: "lsf", region: "NA", req: 2610, players: ["Aqua", "hazo", "Speed"] },
    { name: "Next2Nu Esports", slug: "next2nu-esports", region: "NA", req: 2580, players: ["Evoh", "MaJicBear", "PNDH"], coach: "RawGreg" },
    { name: "Tubby Troubles", slug: "tubby-troubles", region: "NA", req: 2610, players: ["Crispy", "Fiv3Up", "rehzzy"] },
    { name: "1", slug: "1", region: "NA", req: 2530, players: ["justuszzz", "matter", "Royales"], coach: "pxress" },
    { name: "arancini", slug: "arancini", region: "NA", req: 2470, players: ["dvo", "sosa", "tms"] },
    { name: "Legion of Boom", slug: "legion-of-boom", region: "NA", req: 2470, players: ["Ahduhm", "ivan", "oath"] },
    { name: "WASSUP", slug: "wassup", region: "NA", req: 2500, players: ["Alxx", "scythe", "xpurt"] },
    { name: "Playhouse", slug: "playhouse", region: "NA", req: 2420, players: ["juice", "monk", "dappdapp"] },
    { name: "Fortnite Flick", slug: "fortnite-flick", region: "NA", req: 2330, players: ["Andy", "Flitz", "Gyro."] },
    { name: "PASSION FC", slug: "passion-fc", region: "NA", req: 2360, players: ["life", "Mech", "plexi"] },
    { name: "Team Silenced", slug: "team-silenced", region: "NA", req: 2360, players: ["creamz", "pIGEON", "Resonal"] },
    { name: "Gulp", slug: "gulp", region: "NA", req: 2280, players: ["aris", "Eris", "Impoh"] },
    { name: "Space Bound Cowboys", slug: "space-bound-cowboys", region: "NA", req: 2190, players: ["beasty", "pzy", "reshiram"], coach: "hvcluc" },
    { name: "FURIA", slug: "furia", region: "SAM", req: 3020, players: ["yanxnz", "swiftt", "kv1"], coach: "BRUNOVISQUII" },
    { name: "FaZe Clan", slug: "faze-clan", region: "SAM", req: 2860, players: ["Lostt", "Bemmz", "crn"], coach: "michi", logoFit: "cover", logoPosition: "top" },
    { name: "MIBR", slug: "mibr", region: "SAM", req: 2770, players: ["Reysbull", "Aztromick", "Sadness"], coach: "pekitas" },
    { name: "PCS Stride", slug: "project-conquerors", region: "SAM", req: 2770, players: ["droppz", "sucoo", "wistyy"], coach: "STL" },
    { name: "True Neutral", slug: "true-neutral", region: "SAM", req: 2550, players: ["KnS", "Kevinacho", "Rmn"] },
    { name: "BS+COMPETITION", slug: "bs-competition", region: "SAM", req: 2500, players: ["klaus", "LeoDkn", "pan"], coach: "Kaoshi" },
    { name: "T18 Esports", slug: "t18-esports", region: "SAM", req: 2440, players: ["misery", "UmBroken", "ViitiN"] },
    { name: "Arrogantchi", slug: "arrogantchi", region: "SAM", req: 2330, players: ["courtz", "Maathzudo", "nahuz"] },
    { name: "Dynasty", slug: "dynasty", region: "SAM", req: 2250, players: ["Ferraz", "Iguinn", "zeeph"] },
    { name: "parmiticos", slug: "parmiticos", region: "SAM", req: 2250, players: ["caard", "Deliivery", "snipjz"] },
    { name: "Finishers Esports", slug: "finishers-esports", region: "SAM", req: 2280, players: ["Davitrox", "PJ", "Reisplasma"] },
    { name: "AVID Esports", slug: "avid-esports", region: "SAM", req: 2190, players: ["davinsano", "brunozyy", "Shadow"], coach: "chelona" },
    { name: "PWR", slug: "pwr", region: "OCE", req: 2550, players: ["Fever", "gus", "Fibérr"], coach: "kin99" },
    { name: "Wildcard", slug: "wildcard", region: "OCE", req: 2550, players: ["bananahead", "hntr", "caleb."], coach: "JKnaps" },
    { name: "Team Falcons", slug: "team-falcons", region: "MENA", req: 3490, players: ["Rw9", "Kiileerrz", "dralii"] },
    { name: "Twisted Minds", slug: "twisted-minds", region: "MENA", req: 3080, players: ["Nwpo", "trk511", "Ghaazi"], coach: "icreepy" },
    { name: "Team Vision", slug: "team-vision", region: "MENA", req: 2770, players: ["Nush", "Trook", "ops"], logoFit: "cover", logoPosition: "top" },
    { name: "5Head", slug: "5head", region: "MENA", req: 2640, players: ["Abdullah", "DrKnown", "M7md"] },
    { name: "b3den nsme", slug: "b3den-nsme", region: "MENA", req: 2420, players: ["Glowz", "JSM", "M6R"] },
    { name: "Team X", slug: "team-x", region: "MENA", req: 2420, players: ["Suspect", "T7LM", "Twiz"] },
    { name: "Room Mate London", slug: "room-mate-london", region: "MENA", req: 2250, players: ["Hmod", "iSL6Nii", "SQQP"] },
    { name: "shmn8a mr7", slug: "shmn8a-mr7", region: "MENA", req: 2250, players: ["B2seL", "Nadr", "o0vvl"] },
    { name: "1v1", slug: "1v1", region: "MENA", req: 2170, players: ["Willie", "vFbi", "shadi"] },
    { name: "The white horse", slug: "the-white-horse", region: "MENA", req: 2170, players: ["Bang", "isRakan", "nmj"] },
    { name: "Wolves Esports", slug: "wolves-esports", region: "APAC", req: 2500, players: ["Catalysm", "Sphinx", "Kevin"], coach: "trill." },
    { name: "Ballerrinas", slug: "ballerrinas", region: "APAC", req: 2140, players: ["ballerrees", "furlashh", "pengoli"] },
    { name: "Nimmt55", slug: "nimmt55", region: "APAC", req: 2000, players: ["Burn", "mikan", "popo^-^"] },
    { name: "Pioneers", slug: "pioneers", region: "SSA", req: 2170, players: ["Sweaty", "gunz", "TehQoz"], coach: "Noxes" }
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

  const used = new Set(LEGACY.map(t => t.name.toLowerCase()).concat(REAL.map(t => t.name.toLowerCase())));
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
  const funnyPool = shuffle(FUNNY.slice());
  let funnyAt = 0;
  const teams = LEGACY.map(t => ({ ...t }));
  REAL.forEach(r => {
    teams.push({
      name: r.name, slug: r.slug, short: shortOf(r.name), req: r.req, ...statsFor(r.req, 0),
      color: 'hsl(' + Math.floor(hash(r.name) % 360) + ' 70% 58%)',
      desc: 'Current RLCS 2027 team.', tier: 'pro', region: r.region,
      real: true, players: r.players, coach: r.coach || '', sub: r.sub || '', domains: DOMAINS[r.slug] || [],
      logoFit: r.logoFit || '', logoPosition: r.logoPosition || ''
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

  // Real organisations show their own badge from assets/logos/<slug>.<ext> when the file exists (listed in
  // assets/team-logos.js). Everything else gets an original crest built from the team's name so it never changes: a shield,
  // circle, hexagon, roundel or diamond, split by a stripe, chevron, hoops or a cross, with the team tag on it.
  function teamSlug(name) {
    return String(name || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function logoSrc(team) {
    const list = window.TEAM_LOGOS;
    if (!team || !team.real || !list) return '';
    let slug = team.slug && list[team.slug] ? team.slug : '';
    if (!slug) {
      const keys = window.TEAM_LOGO_KEYS || {};
      const name = String(team.name || '').trim().toLowerCase();
      slug = keys[name] || teamSlug(team.name);
    }
    const ext = slug && list[slug];
    return ext ? '/assets/logos/' + slug + '.' + ext : '';
  }

  function crestSvg(team, size) {
    const px = size || 56;
    const logo = logoSrc(team);
    if (logo) {
      const alt = String(team.name || '').replace(/"/g, '') + ' logo';
      const fit = team.logoFit ? ' style="object-fit:' + team.logoFit + ';object-position:' + (team.logoPosition || 'center') + '"' : '';
      return '<img class="club-logo" src="' + logo + '" width="' + px + '" height="' + px + '" alt="' + alt + '" decoding="sync"' + fit + '>';
    }
    // Real RLCS teams without a badge use the standard Rocket League mark.
    // Fictional clubs keep their generated crest.
    if (team.real) {
      return '<img class="club-logo rl-fallback" src="/assets/rl-default.png" width="' + px + '" height="' + px + '" alt="Rocket League" decoding="sync" style="object-fit:contain">';
    }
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
    const mark = marks[(h >>> 5) % marks.length];
    const tag = String(team.short || '').slice(0, 3);
    const fs = tag.length > 2 ? 17 : 21;
    return '<svg viewBox="0 0 64 64" width="' + (size || 56) + '" height="' + (size || 56) + '" role="img" aria-label="' + team.name.replace(/"/g, '') + ' crest">' +
      '<defs><clipPath id="' + id + '"><path d="' + shape + '"/></clipPath></defs>' +
      '<path d="' + shape + '" fill="' + a + '"/><g clip-path="url(#' + id + ')">' + mark + '</g>' +
      '<path d="' + shape + '" fill="none" stroke="' + ink + '" stroke-width="3"/>' +
      '<text x="32" y="' + (32 + fs * 0.36) + '" text-anchor="middle" font-family="Instrument Serif, Georgia, serif" font-size="' + fs + '" fill="' + ink + '" stroke="#fff" stroke-opacity=".85" stroke-width="3" paint-order="stroke">' + tag.replace(/[<&>]/g, '') + '</text></svg>';
  }

  window.crestSvg = crestSvg;
  // Primary and secondary hue of a team's crest, so other screens can match its colours.
  function hexHue(hex) {
    const n = parseInt(hex.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
    const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    if (!d) return 210;
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
  }
  window.teamHues = function (team) {
    const h = hash(team.name);
    const c = String(team.color || '');
    const hue = /^#/.test(c) ? hexHue(c) : parseInt((/hsl\((\d+)/.exec(c) || [0, h % 360])[1], 10);
    return [hue, (hue + 150 + (h >> 3) % 60) % 360];
  };
  window.ROSTERS_AS_OF = ROSTERS_AS_OF;
  window.TEAM_TIERS = TIERS;
  window.TEAMS = teams;
  window.TEAM_BY_NAME = new Map(teams.map(t => [t.name, t]));
  // Tournament feeds use the org name "FaZe Esports". It is the same club as FaZe Clan.
  window.TEAM_BY_NAME.set('FaZe Esports', window.TEAM_BY_NAME.get('FaZe Clan'));
  window.TEAM_BY_NAME.set('Manchester City', window.TEAM_BY_NAME.get('Manchester City Esports'));
  window.TEAM_BY_NAME.set('Spacestation', window.TEAM_BY_NAME.get('Spacestation Gaming'));
  window.TEAM_BY_NAME.set('Vitality', window.TEAM_BY_NAME.get('Team Vitality'));
  window.TEAM_BY_NAME.set('Furia', window.TEAM_BY_NAME.get('FURIA'));
  // Old names that saved games may still use.
  window.TEAM_BY_NAME.set('Project Conquerors', window.TEAM_BY_NAME.get('PCS Stride'));
  window.TEAM_BY_NAME.set('NOT', window.TEAM_BY_NAME.get('Team Vision'));
  window.TEAM_BY_NAME.set('GMT', window.TEAM_BY_NAME.get('Pirate Token'));
  window.TEAM_BY_NAME.set('NTO', window.TEAM_BY_NAME.get('BIG'));
  window.TEAM_BY_NAME.set('RMH', window.TEAM_BY_NAME.get('RMH EZ'));
  window.TEAM_BY_NAME.set('BLG Doran', window.TEAM_BY_NAME.get('TheCollector'));
  window.TEAM_BY_NAME.set('RPC', window.TEAM_BY_NAME.get('Team Silenced'));
  window.TEAM_BY_NAME.set('Novadrift', window.TEAM_BY_NAME.get('True Neutral'));
  window.TEAM_BY_NAME.set('Top Pombo Models', window.TEAM_BY_NAME.get('Finishers Esports'));
  window.DIAMOND_MIN = TIERS[0].min;
})();
