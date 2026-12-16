/* Device Tycoon — data layer: catalogs, tech tree, regions, competitors, events. */
'use strict';
var DATA = {};

DATA.categories = [
  { id:'smartphone', name:'Smartphone', icon:'📱', baseCost:130, basePrice:480, pop:1.0, weight:0.6 },
  { id:'tablet',     name:'Tablet',     icon:'📟', baseCost:190, basePrice:620, pop:0.6, weight:0.5 },
  { id:'laptop',     name:'Laptop',     icon:'💻', baseCost:360, basePrice:1250, pop:0.8, weight:0.8 },
  { id:'desktop',    name:'Desktop',    icon:'🖥️', baseCost:400, basePrice:1400, pop:0.5, weight:1.0 },
  { id:'watch',      name:'Smartwatch', icon:'⌚', baseCost:60,  basePrice:260, pop:0.7, weight:0.25 },
  { id:'tv',         name:'Smart TV',   icon:'📺', baseCost:300, basePrice:950, pop:0.5, weight:0.7 },
  { id:'console',    name:'Console',    icon:'🎮', baseCost:380, basePrice:520, pop:0.55, weight:0.9 },
  { id:'earbuds',    name:'Earbuds',    icon:'🎧', baseCost:26,  basePrice:130, pop:0.9, weight:0.15 }
];

DATA.segments = [
  { id:'budget',     name:'Budget',     mult:0.6, sens:1.35 },
  { id:'mid',        name:'Mainstream', mult:1.0, sens:1.0 },
  { id:'enthusiast', name:'Enthusiast', mult:1.7, sens:0.65 }
];

/* Generic off-the-shelf components. Custom chips from the Chip Lab replace the CPU option. */
DATA.cpu = [
  { id:'gc0', name:'Off-the-shelf A1', perf:12, eff:4,  cost:12 },
  { id:'gc1', name:'Off-the-shelf A3', perf:26, eff:7,  cost:28 },
  { id:'gc2', name:'Off-the-shelf A5', perf:48, eff:11, cost:65,  needs:'node65' },
  { id:'gc3', name:'Off-the-shelf A7', perf:80, eff:16, cost:130, needs:'node28' },
  { id:'gc4', name:'Off-the-shelf A9', perf:118, eff:22, cost:240, needs:'node14' }
];
DATA.ram = [
  { id:'r2', name:'2 GB RAM',  perf:4,  cost:5 },
  { id:'r4', name:'4 GB RAM',  perf:9,  cost:9 },
  { id:'r8', name:'8 GB RAM',  perf:15, cost:18 },
  { id:'r16', name:'16 GB RAM', perf:23, cost:36 },
  { id:'r32', name:'32 GB RAM', perf:31, cost:68 }
];
DATA.storage = [
  { id:'s16', name:'16 GB storage',  perf:3,  cost:4 },
  { id:'s64', name:'64 GB storage',  perf:6,  cost:7 },
  { id:'s128', name:'128 GB storage', perf:10, cost:12 },
  { id:'s256', name:'256 GB storage', perf:15, cost:20 },
  { id:'s512', name:'512 GB storage', perf:20, cost:34 },
  { id:'s1t', name:'1 TB storage',   perf:26, cost:60 }
];
DATA.display = [
  { id:'d-lcd', name:'LCD HD',      perf:8,  appeal:4,  cost:15, needs:null },
  { id:'d-ips', name:'IPS FHD',     perf:14, appeal:8,  cost:26, needs:null },
  { id:'d-oled', name:'OLED FHD',   perf:21, appeal:16, cost:48, needs:'oled' },
  { id:'d-oled4k', name:'OLED 4K',  perf:29, appeal:24, cost:85, needs:'oled2' }
];
DATA.battery = [
  { id:'b1', name:'2,000 mAh cell', perf:5,  cost:6 },
  { id:'b2', name:'3,500 mAh cell', perf:9,  cost:11 },
  { id:'b3', name:'5,000 mAh cell', perf:14, cost:18, needs:'li' },
  { id:'b4', name:'Solid-state 6,000 mAh', perf:22, cost:40, needs:'solid' }
];
DATA.camera = [
  { id:'c0', name:'No camera',        perf:0,  appeal:0,  cost:0 },
  { id:'c1', name:'Single 8 MP',      perf:6,  appeal:4,  cost:9 },
  { id:'c2', name:'Dual 12 MP',       perf:12, appeal:9,  cost:22, needs:'cam2' },
  { id:'c3', name:'Triple 48 MP',     perf:20, appeal:16, cost:45, needs:'cam2' },
  { id:'c4', name:'Quad 108 MP AI',   perf:30, appeal:26, cost:85, needs:'camai' }
];
DATA.connectivity = [
  { id:'w4', name:'Wi-Fi 4',      perf:2, cost:2, needs:null },
  { id:'w5', name:'Wi-Fi 5',      perf:5, cost:5, needs:null },
  { id:'w6', name:'Wi-Fi 6',      perf:9, cost:11, needs:'wifi6' },
  { id:'g5', name:'Wi-Fi 6 + 5G', perf:14, cost:22, needs:'g5' }
];
DATA.cooling = [
  { id:'k0', name:'Passive',        perf:0, cost:0 },
  { id:'k1', name:'Fan',            perf:5, cost:8 },
  { id:'k2', name:'Vapor chamber',  perf:11, cost:20, needs:'vapor' }
];
DATA.material = [
  { id:'m-plastic',  name:'Polycarbonate', appeal:3,  quality:0.4, cost:0 },
  { id:'m-alu',      name:'Aluminum',      appeal:7,  quality:0.6, cost:9 },
  { id:'m-glass',    name:'Glass + metal', appeal:11, quality:0.75, cost:18 },
  { id:'m-titanium', name:'Titanium',      appeal:16, quality:0.9, cost:36, needs:'titanium' }
];

/* Research tree. rp = research points, $ = one-time development cost, req = prerequisite techs. */
DATA.techs = [
  { id:'node65', name:'65 nm lithography', cat:'Semiconductors', rp:60,   cost:40000,  req:[], desc:'Modern chip fabrication basics.' },
  { id:'node28', name:'28 nm process',     cat:'Semiconductors', rp:180,  cost:120000, req:['node65'], desc:'Denser, faster, cooler chips.' },
  { id:'node14', name:'14 nm process',     cat:'Semiconductors', rp:450,  cost:300000, req:['node28'], desc:'High-performance mobile nodes.' },
  { id:'node7',  name:'7 nm process',      cat:'Semiconductors', rp:900,  cost:700000, req:['node14'], desc:'Flagship-class silicon.' },
  { id:'node5',  name:'5 nm EUV',          cat:'Semiconductors', rp:1700, cost:1500000, req:['node7'], desc:'Leading-edge efficiency.' },
  { id:'node3',  name:'3 nm research',     cat:'Semiconductors', rp:3000, cost:3000000, req:['node5'], desc:'The physical frontier.' },
  { id:'oled',   name:'OLED displays',     cat:'Display',        rp:200,  cost:150000, req:[], desc:'Unlocks OLED panels.' },
  { id:'oled2',  name:'4K OLED panels',    cat:'Display',        rp:600,  cost:400000, req:['oled'], desc:'Ultra-high-resolution OLED.' },
  { id:'li',     name:'Li-polymer chemistry', cat:'Battery',     rp:120,  cost:80000,  req:[], desc:'Dense modern cells.' },
  { id:'solid',  name:'Solid-state cells', cat:'Battery',        rp:900,  cost:800000, req:['li'], desc:'Step-change energy density.' },
  { id:'cam2',   name:'Multi-lens arrays', cat:'Camera',         rp:160,  cost:100000, req:[], desc:'Dual and triple cameras.' },
  { id:'camai',  name:'Computational photography', cat:'Camera', rp:700,  cost:450000, req:['cam2','ai'], desc:'AI-assisted imaging.' },
  { id:'wifi6',  name:'Wi-Fi 6 radios',    cat:'Wireless',       rp:220,  cost:120000, req:[], desc:'Modern connectivity.' },
  { id:'g5',     name:'5G modems',         cat:'Wireless',       rp:600,  cost:380000, req:['wifi6'], desc:'Cellular flagship feature.' },
  { id:'ai',     name:'Neural accelerators', cat:'AI',           rp:500,  cost:350000, req:['node28'], desc:'On-device AI, better OS and cameras.' },
  { id:'titanium', name:'Titanium alloys', cat:'Materials',      rp:380,  cost:260000, req:[], desc:'Premium enclosures.' },
  { id:'vapor',  name:'Vapor-chamber cooling', cat:'Cooling',    rp:300,  cost:200000, req:[], desc:'Sustained performance.' },
  { id:'auto1',  name:'Production automation I', cat:'Manufacturing', rp:350, cost:250000, req:[], desc:'+10% factory efficiency.' },
  { id:'auto2',  name:'Production automation II', cat:'Manufacturing', rp:1100, cost:700000, req:['auto1'], desc:'+15% further efficiency.' },
  { id:'kernel', name:'Custom kernel',     cat:'Operating systems', rp:200, cost:120000, req:[], desc:'+10 OS quality on all products.' }
];

DATA.regions = [
  { id:'na',  name:'North America', pop:1.0, power:1.3, pref:'enthusiast', tax:0.25, dist:0.10, enterCost:500000 },
  { id:'eu',  name:'Europe',        pop:0.9, power:1.1, pref:'mid',        tax:0.30, dist:0.12, enterCost:400000 },
  { id:'asia',name:'Asia',          pop:1.6, power:0.7, pref:'budget',     tax:0.20, dist:0.08, enterCost:250000 },
  { id:'latam',name:'Latin America',pop:0.6, power:0.5, pref:'budget',     tax:0.25, dist:0.10, enterCost:150000 },
  { id:'mea', name:'Middle East & Africa', pop:0.5, power:0.45, pref:'budget', tax:0.20, dist:0.12, enterCost:120000 },
  { id:'oc',  name:'Oceania',       pop:0.25,power:1.1, pref:'mid',        tax:0.30, dist:0.15, enterCost:100000 }
];

DATA.competitors = [
  { id:'c1', name:'NovaTech', style:'premium',    startShare:0.24 },
  { id:'c2', name:'Apexon',   style:'budget',     startShare:0.22 },
  { id:'c3', name:'LumiCorp', style:'mid',        startShare:0.20 },
  { id:'c4', name:'Vertex',   style:'innovator',  startShare:0.19 },
  { id:'c5', name:'Kestrel',  style:'value',      startShare:0.15 }
];

/* Random events. mods apply while active: demand (multiplier), cost (multiplier), rpBonus (flat daily points). */
DATA.events = [
  { id:'shortage', name:'Component shortage',   w:6,  days:60,  mods:{ cost:1.35 }, news:'Suppliers raise prices across the industry.' },
  { id:'boom',     name:'Consumer spending boom', w:5, days:90, mods:{ demand:1.3 }, news:'Wallets are open. Demand is up everywhere.' },
  { id:'recession',name:'Economic recession',   w:3,  days:120, mods:{ demand:0.6 }, news:'A downturn hits consumer electronics.' },
  { id:'breakthrough', name:'Research breakthrough', w:3, days:1, mods:{}, rpBonus:200, news:'Your labs make an unexpected discovery.' },
  { id:'trend',    name:'Viral gadget trend',   w:4,  days:45,  mods:{ demand:1.2 }, news:'Social media is obsessed with gadgets this season.' },
  { id:'shipping', name:'Supply-chain disruption', w:3, days:30, mods:{ cost:1.2, demand:0.85 }, news:'Ports are congested. Costs rise, sales dip.' }
];

DATA.roles = [
  { id:'engineer',  name:'Engineers',          salary:5200,  desc:'Product development speed' },
  { id:'hw',        name:'Hardware developers', salary:5600, desc:'Device quality and validation' },
  { id:'sw',        name:'Software developers', salary:5400, desc:'OS development and updates' },
  { id:'chip',      name:'Chip designers',     salary:6800,  desc:'Chip Lab projects' },
  { id:'researcher',name:'Researchers',        salary:6200,  desc:'Research points per day' },
  { id:'designer',  name:'Industrial designers', salary:5000, desc:'Product appeal' },
  { id:'worker',    name:'Factory workers',    salary:2400,  desc:'Factory output' },
  { id:'marketer',  name:'Marketing specialists', salary:4200, desc:'Campaign effectiveness' },
  { id:'manager',   name:'Managers',           salary:6000,  desc:'Satisfaction and efficiency' }
];
