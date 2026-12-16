/* Device Tycoon — static catalogs. Part of the DT namespace, loaded before state/engine/ui. */
window.DT = window.DT || {};

DT.DEVICE_CATEGORIES = {
  smartphone: { name: 'Smartphone', icon: '📱', devCost: 8e5, baseWeight: 0.30, unitsPerWorker: 40, fairPrice: 700 },
  tablet:     { name: 'Tablet',     icon: '📟', devCost: 1.2e6, baseWeight: 0.12, unitsPerWorker: 30, fairPrice: 500 },
  laptop:     { name: 'Laptop',     icon: '💻', devCost: 2.0e6, baseWeight: 0.20, unitsPerWorker: 20, fairPrice: 1200 },
  desktop:    { name: 'Desktop',    icon: '🖥️', devCost: 1.6e6, baseWeight: 0.10, unitsPerWorker: 18, fairPrice: 1100 },
  watch:      { name: 'Smartwatch', icon: '⌚', devCost: 6e5,  baseWeight: 0.08, unitsPerWorker: 60, fairPrice: 300 },
  tv:         { name: 'Smart TV',   icon: '📺', devCost: 1.8e6, baseWeight: 0.08, unitsPerWorker: 12, fairPrice: 800 },
  console:    { name: 'Console',    icon: '🎮', devCost: 3.5e6, baseWeight: 0.07, unitsPerWorker: 14, fairPrice: 450 },
  earbuds:    { name: 'Earbuds',    icon: '🎧', devCost: 4e5,  baseWeight: 0.05, unitsPerWorker: 90, fairPrice: 150 }
};

DT.SEGMENTS = {
  budget:   { name: 'Budget',    priceTolerance: 0.65, perfWeight: 0.5, size: 0.35 },
  mid:      { name: 'Mid-range', priceTolerance: 1.0,  perfWeight: 1.0, size: 0.40 },
  premium:  { name: 'Premium',   priceTolerance: 1.6,  perfWeight: 1.7, size: 0.25 }
};

/* Component options per slot. perf/appeal/cost/power are multipliers or absolute contributions. */
DT.COMPONENTS = {
  ram: [
    { id: 'ram4',  name: '4 GB',   cost: 12,  perf: 4,  power: 1 },
    { id: 'ram8',  name: '8 GB',   cost: 25,  perf: 8,  power: 2, reqResearch: 'ddr4' },
    { id: 'ram16', name: '16 GB',  cost: 55,  perf: 14, power: 4, reqResearch: 'ddr5' },
    { id: 'ram32', name: '32 GB',  cost: 110, perf: 22, power: 7, reqResearch: 'ddr6' }
  ],
  storage: [
    { id: 'sto64',   name: '64 GB',   cost: 15, perf: 3,  power: 1 },
    { id: 'sto256',  name: '256 GB',  cost: 35, perf: 6,  power: 2, reqResearch: 'ssd' },
    { id: 'sto1tb',  name: '1 TB',    cost: 90, perf: 10, power: 3, reqResearch: 'nvme' },
    { id: 'sto2tb',  name: '2 TB',    cost: 170, perf: 13, power: 4, reqResearch: 'nvme2' }
  ],
  display: [
    { id: 'lcd',  name: 'LCD HD',      cost: 30, perf: 4,  appeal: 2,  power: 5 },
    { id: 'ips',  name: 'IPS FHD',     cost: 55, perf: 7,  appeal: 5,  power: 6, reqResearch: 'ips' },
    { id: 'oled', name: 'OLED QHD',    cost: 95, perf: 11, appeal: 9,  power: 7, reqResearch: 'oled' },
    { id: 'mini', name: 'Mini-LED 4K', cost: 150, perf: 15, appeal: 13, power: 9, reqResearch: 'miniled' }
  ],
  battery: [
    { id: 'bat-s', name: 'Standard cell',  cost: 10, perf: 2, power: -2 },
    { id: 'bat-m', name: 'Li-Po 4000',     cost: 22, perf: 5, power: -4, reqResearch: 'lipoly' },
    { id: 'bat-l', name: 'Li-Po 5000+',    cost: 40, perf: 8, power: -6, reqResearch: 'fastcharge' },
    { id: 'bat-x', name: 'Solid-state',    cost: 75, perf: 12, power: -9, reqResearch: 'solidstate' }
  ],
  camera: [
    { id: 'cam0', name: 'None',        cost: 0,  perf: 0,  appeal: 0 },
    { id: 'cam1', name: 'Single 12MP', cost: 20, perf: 3,  appeal: 4 },
    { id: 'cam2', name: 'Dual 48MP',   cost: 45, perf: 6,  appeal: 8, reqResearch: 'camstack' },
    { id: 'cam3', name: 'Triple 108MP',cost: 85, perf: 10, appeal: 13, reqResearch: 'computational' }
  ],
  connectivity: [
    { id: 'con-wifi', name: 'Wi-Fi 5',    cost: 8,  perf: 2, appeal: 1 },
    { id: 'con-wifi6', name: 'Wi-Fi 6',   cost: 18, perf: 4, appeal: 3, reqResearch: 'wifi6' },
    { id: 'con-5g',   name: '5G modem',   cost: 45, perf: 7, appeal: 6, reqResearch: '5g' },
    { id: 'con-sat',  name: 'Satellite',  cost: 90, perf: 9, appeal: 10, reqResearch: 'satcom' }
  ],
  cooling: [
    { id: 'cool-p', name: 'Passive',     cost: 5,  perf: 1, power: 0 },
    { id: 'cool-f', name: 'Fan',         cost: 15, perf: 3, power: 2 },
    { id: 'cool-v', name: 'Vapor chamber', cost: 35, perf: 6, power: 2, reqResearch: 'vapor' },
    { id: 'cool-l', name: 'Liquid loop', cost: 70, perf: 10, power: 4, reqResearch: 'liquid' }
  ],
  material: [
    { id: 'mat-p', name: 'Plastic',  cost: 8,  appeal: 1, durability: 2 },
    { id: 'mat-a', name: 'Aluminum', cost: 25, appeal: 4, durability: 5, reqResearch: 'alu' },
    { id: 'mat-g', name: 'Glass',    cost: 40, appeal: 7, durability: 3, reqResearch: 'gorilla' },
    { id: 'mat-t', name: 'Titanium', cost: 80, appeal: 11, durability: 8, reqResearch: 'titanium' }
  ]
};

DT.BUILD_QUALITY = [
  { id: 'q1', name: 'Standard',  costMult: 1.00, quality: 1.00, appeal: 1 },
  { id: 'q2', name: 'Reinforced', costMult: 1.10, quality: 1.08, appeal: 3, reqResearch: 'qctest' },
  { id: 'q3', name: 'Precision', costMult: 1.25, quality: 1.18, appeal: 6, reqResearch: 'precision' },
  { id: 'q4', name: 'Flagship',  costMult: 1.45, quality: 1.30, appeal: 10, reqResearch: 'precision' }
];

DT.APPEARANCES = [
  { id: 'minimal', name: 'Minimal' }, { id: 'curved', name: 'Curved' },
  { id: 'rugged', name: 'Rugged' }, { id: 'futur', name: 'Futuristic' }
];
DT.COLORS = ['Midnight Black', 'Arctic White', 'Deep Blue', 'Crimson', 'Graphite', 'Sand Gold', 'Forest Green'];
DT.CATEGORY_SLOTS = {
  smartphone: ['ram', 'storage', 'display', 'battery', 'camera', 'connectivity', 'cooling', 'material'],
  tablet:     ['ram', 'storage', 'display', 'battery', 'camera', 'connectivity', 'cooling', 'material'],
  laptop:     ['ram', 'storage', 'display', 'battery', 'connectivity', 'cooling', 'material'],
  desktop:    ['ram', 'storage', 'display', 'connectivity', 'cooling', 'material'],
  watch:      ['ram', 'storage', 'display', 'battery', 'connectivity', 'material'],
  tv:         ['ram', 'storage', 'display', 'connectivity', 'material'],
  console:    ['ram', 'storage', 'display', 'connectivity', 'cooling', 'material'],
  earbuds:    ['ram', 'storage', 'battery', 'connectivity', 'material']
};

/* Processors: stock chips purchasable from suppliers + custom chips built in Chip Lab. */
DT.STOCK_CHIPS = [
  { id: 'chip-budget', name: 'Supplier A4',  perf: 10, eff: 1.0, cost: 18, heat: 3, category: 'mobile' },
  { id: 'chip-mid',    name: 'Supplier X7',  perf: 22, eff: 1.2, cost: 40, heat: 5, category: 'mobile', reqResearch: 'soc' },
  { id: 'chip-perf',   name: 'Supplier M9',  perf: 40, eff: 1.4, cost: 85, heat: 8, category: 'mobile', reqResearch: 'biglittle' },
  { id: 'chip-desk',   name: 'Supplier D300',perf: 55, eff: 0.9, cost: 130, heat: 14, category: 'desktop', reqResearch: 'soc' },
  { id: 'chip-flag',   name: 'Supplier Z1',  perf: 80, eff: 1.6, cost: 200, heat: 12, category: 'desktop', reqResearch: 'biglittle' }
];

DT.CHIP_ARCHS = [
  { id: 'arch-a', name: 'In-order',      mult: 1.0,  reqResearch: null },
  { id: 'arch-b', name: 'Out-of-order',  mult: 1.35, reqResearch: 'ooo' },
  { id: 'arch-c', name: 'Heterogeneous', mult: 1.7,  reqResearch: 'biglittle' },
  { id: 'arch-d', name: 'Neural fusion', mult: 2.2,  reqResearch: 'npu' }
];
DT.CHIP_NODES = [
  { id: 'n28', name: '28 nm', eff: 1.0, costPerMm2: 1.0, reqResearch: 'node28' },
  { id: 'n14', name: '14 nm', eff: 1.2, costPerMm2: 1.2, reqResearch: 'node14' },
  { id: 'n7',  name: '7 nm',  eff: 1.45, costPerMm2: 1.5, reqResearch: 'node7' },
  { id: 'n5',  name: '5 nm',  eff: 1.7, costPerMm2: 1.9, reqResearch: 'node5' },
  { id: 'n3',  name: '3 nm',  eff: 2.0, costPerMm2: 2.4, reqResearch: 'node3' }
];

/* Research tree. rp = research points, cost = money, dur = base days. Effects unlock component ids. */
DT.RESEARCH = {
  ddr4:        { name: 'DDR4 Memory',       cat: 'materials', rp: 40,  cost: 6e4,  dur: 30, req: [] },
  ddr5:        { name: 'DDR5 Memory',       cat: 'materials', rp: 120, cost: 2.5e5, dur: 60, req: ['ddr4'] },
  ddr6:        { name: 'DDR6 Memory',       cat: 'materials', rp: 300, cost: 9e5,  dur: 90, req: ['ddr5'] },
  ssd:         { name: 'Flash Storage',     cat: 'materials', rp: 60,  cost: 8e4,  dur: 35, req: [] },
  nvme:        { name: 'NVMe Storage',      cat: 'materials', rp: 180, cost: 4e5,  dur: 70, req: ['ssd'] },
  nvme2:       { name: 'Gen5 NVMe',         cat: 'materials', rp: 380, cost: 1.1e6, dur: 100, req: ['nvme'] },
  ips:         { name: 'IPS Panels',        cat: 'display',   rp: 70,  cost: 1e5,  dur: 40, req: [] },
  oled:        { name: 'OLED Displays',     cat: 'display',   rp: 220, cost: 6e5,  dur: 80, req: ['ips'] },
  miniled:     { name: 'Mini-LED 4K',       cat: 'display',   rp: 450, cost: 1.5e6, dur: 110, req: ['oled'] },
  lipoly:      { name: 'Li-Po Batteries',   cat: 'battery',   rp: 50,  cost: 7e4,  dur: 30, req: [] },
  fastcharge:  { name: 'Fast Charging',     cat: 'battery',   rp: 160, cost: 3e5,  dur: 60, req: ['lipoly'] },
  solidstate:  { name: 'Solid-state Cells', cat: 'battery',   rp: 500, cost: 2e6,  dur: 140, req: ['fastcharge'] },
  camstack:    { name: 'Camera Stacking',   cat: 'camera',    rp: 90,  cost: 1.4e5, dur: 45, req: [] },
  computational: { name: 'Computational Photography', cat: 'camera', rp: 280, cost: 7e5, dur: 85, req: ['camstack', 'ai1'] },
  wifi6:       { name: 'Wi-Fi 6',           cat: 'wireless',  rp: 80,  cost: 1.2e5, dur: 40, req: [] },
  '5g':        { name: '5G Modems',         cat: 'wireless',  rp: 260, cost: 8e5,  dur: 90, req: ['wifi6'] },
  satcom:      { name: 'Satellite Comms',   cat: 'wireless',  rp: 550, cost: 2.4e6, dur: 150, req: ['5g'] },
  vapor:       { name: 'Vapor Chambers',    cat: 'cooling',   rp: 70,  cost: 9e4,  dur: 35, req: [] },
  liquid:      { name: 'Liquid Cooling',    cat: 'cooling',   rp: 200, cost: 5e5,  dur: 70, req: ['vapor'] },
  alu:         { name: 'Aluminum Unibody',  cat: 'materials', rp: 40,  cost: 5e4,  dur: 25, req: [] },
  gorilla:     { name: 'Toughened Glass',   cat: 'materials', rp: 110, cost: 2.2e5, dur: 50, req: ['alu'] },
  titanium:    { name: 'Titanium Alloys',   cat: 'materials', rp: 340, cost: 1.2e6, dur: 100, req: ['gorilla'] },
  qctest:      { name: 'Automated QC',      cat: 'automation', rp: 60, cost: 8e4,  dur: 30, req: [] },
  precision:   { name: 'Precision Assembly',cat: 'automation', rp: 240, cost: 6.5e5, dur: 80, req: ['qctest'] },
  robotics:    { name: 'Factory Robotics',  cat: 'automation', rp: 320, cost: 9e5,  dur: 90, req: ['precision'] },
  node28:      { name: '28 nm Nodes',       cat: 'semis',     rp: 100, cost: 2e5,  dur: 50, req: [] },
  node14:      { name: '14 nm Nodes',       cat: 'semis',     rp: 260, cost: 7e5,  dur: 80, req: ['node28'] },
  node7:       { name: '7 nm Nodes',        cat: 'semis',     rp: 480, cost: 1.6e6, dur: 110, req: ['node14'] },
  node5:       { name: '5 nm Nodes',        cat: 'semis',     rp: 750, cost: 3.2e6, dur: 150, req: ['node7'] },
  node3:       { name: '3 nm Nodes',        cat: 'semis',     rp: 1200, cost: 6e6, dur: 200, req: ['node5'] },
  ooo:         { name: 'Out-of-order Cores',cat: 'architecture', rp: 150, cost: 3.5e5, dur: 60, req: ['node28'] },
  biglittle:   { name: 'big.LITTLE Design', cat: 'architecture', rp: 320, cost: 8e5, dur: 90, req: ['ooo'] },
  npu:         { name: 'Neural Processors', cat: 'ai',        rp: 600, cost: 2e6,  dur: 130, req: ['biglittle'] },
  soc:         { name: 'SoC Integration',   cat: 'architecture', rp: 120, cost: 2.6e5, dur: 50, req: ['node28'] },
  ai1:         { name: 'Machine Learning',  cat: 'ai',        rp: 140, cost: 3e5,  dur: 55, req: [] },
  ai2:         { name: 'On-device AI',      cat: 'ai',        rp: 420, cost: 1.4e6, dur: 110, req: ['ai1', 'npu'] },
  oskernel:    { name: 'Modern Kernel',     cat: 'os',        rp: 130, cost: 2.4e5, dur: 55, req: [] },
  osui:        { name: 'Fluid UI Framework',cat: 'os',        rp: 260, cost: 5.5e5, dur: 75, req: ['oskernel'] },
  ossecure:    { name: 'Secure Enclave',    cat: 'os',        rp: 300, cost: 7e5,  dur: 85, req: ['oskernel'] }
};
DT.RESEARCH_CATS = {
  architecture: 'Processor Architecture', semis: 'Semiconductor Manufacturing',
  battery: 'Battery Chemistry', display: 'Display Technology', camera: 'Camera Technology',
  wireless: 'Wireless Technology', os: 'Operating Systems', ai: 'Artificial Intelligence',
  materials: 'Materials Science', automation: 'Manufacturing Automation', cooling: 'Cooling Technology'
};

DT.OS_FEATURES = [
  { id: 'ui',     name: 'Interface polish',    desc: 'Improves user-experience rating' },
  { id: 'perf',   name: 'Performance tuning',  desc: 'Boosts device benchmark scores' },
  { id: 'sec',    name: 'Security hardening',  desc: 'Improves trust and enterprise appeal' },
  { id: 'feats',  name: 'Feature suite',       desc: 'Adds customer-facing features' }
];

DT.EMPLOYEE_ROLES = {
  engineer:   { name: 'Engineer',           icon: '🔧', salary: 5200,  dept: 'development' },
  hardware:   { name: 'Hardware Developer', icon: '🔩', salary: 5800,  dept: 'development' },
  software:   { name: 'Software Developer', icon: '💾', salary: 5600,  dept: 'development' },
  chipdesign: { name: 'Chip Designer',      icon: '🧮', salary: 7400,  dept: 'chip' },
  researcher: { name: 'Researcher',         icon: '🔬', salary: 6400,  dept: 'research' },
  designer:   { name: 'Industrial Designer',icon: '🎨', salary: 5000,  dept: 'design' },
  worker:     { name: 'Factory Worker',     icon: '🏗️', salary: 2600,  dept: 'factory' },
  marketer:   { name: 'Marketing Specialist', icon: '📣', salary: 4200, dept: 'marketing' },
  manager:    { name: 'Manager',            icon: '🧑‍💼', salary: 6800, dept: 'management' }
};

DT.REGIONS = {
  na:      { name: 'North America', pop: 600e6, pp: 1.00, tax: 0.21, distCost: 1.0, pref: { premium: 0.4, mid: 0.4, budget: 0.2 }, expandCost: 2.5e6, officeCost: 1.2e6 },
  eu:      { name: 'Europe',        pop: 500e6, pp: 0.90, tax: 0.24, distCost: 1.1, pref: { premium: 0.35, mid: 0.45, budget: 0.2 }, expandCost: 2.0e6, officeCost: 1.0e6 },
  asia:    { name: 'Asia-Pacific',  pop: 2300e6, pp: 0.65, tax: 0.18, distCost: 1.3, pref: { premium: 0.25, mid: 0.4, budget: 0.35 }, expandCost: 1.5e6, officeCost: 0.8e6 },
  samerica:{ name: 'South America', pop: 430e6, pp: 0.45, tax: 0.20, distCost: 1.5, pref: { premium: 0.15, mid: 0.35, budget: 0.5 }, expandCost: 1.0e6, officeCost: 0.5e6 },
  mena:    { name: 'Africa & Middle East', pop: 1400e6, pp: 0.40, tax: 0.16, distCost: 1.6, pref: { premium: 0.12, mid: 0.33, budget: 0.55 }, expandCost: 0.9e6, officeCost: 0.45e6 },
  oceania: { name: 'Oceania',       pop: 45e6,  pp: 0.95, tax: 0.22, distCost: 1.4, pref: { premium: 0.38, mid: 0.42, budget: 0.2 }, expandCost: 0.8e6, officeCost: 0.4e6 }
};
DT.HOME_REGION = 'na';

DT.COMPETITOR_SEEDS = [
  { id: 'c1', name: 'NovaTech',    icon: '🌟', aggression: 0.8, techSpeed: 1.1 },
  { id: 'c2', name: 'Volt Mobile', icon: '⚡', aggression: 0.6, techSpeed: 1.0 },
  { id: 'c3', name: 'IronWorks',   icon: '🛡️', aggression: 0.5, techSpeed: 0.9 },
  { id: 'c4', name: 'Panda Digital', icon: '🐼', aggression: 0.9, techSpeed: 1.2 }
];

DT.MARKETING_TYPES = {
  social:    { name: 'Social Media Campaign', icon: '💬', costPerDay: 2200,  reach: 0.5, days: 30 },
  launch:    { name: 'Product Launch Event',  icon: '🎤', costPerDay: 9000,  reach: 2.2, days: 14 },
  brand:     { name: 'Brand Promotion',       icon: '🌈', costPerDay: 4500,  reach: 1.2, days: 60 },
  sponsor:   { name: 'Sports Sponsorship',    icon: '🏟️', costPerDay: 7000, reach: 1.6, days: 90 },
  regional:  { name: 'Regional Advertising',  icon: '🌍', costPerDay: 3200,  reach: 1.0, days: 45 },
  retail:    { name: 'Retail Partnership',    icon: '🏪', costPerDay: 5200,  reach: 1.3, days: 60 }
};

DT.EVENTS = [
  { id: 'shortage', name: 'Component shortage', icon: '⚠️', kind: 'bad', weight: 10,
    apply: s => { s.market.componentCostMult = 1.35; s.market.componentCostDays = 60; } },
  { id: 'recession', name: 'Economic recession', icon: '📉', kind: 'bad', weight: 7,
    apply: s => { s.market.demandMult = 0.75; s.market.demandDays = 90; } },
  { id: 'boom', name: 'Consumer boom', icon: '📈', kind: 'good', weight: 8,
    apply: s => { s.market.demandMult = 1.3; s.market.demandDays = 60; } },
  { id: 'hype', name: 'Device hype cycle', icon: '🔥', kind: 'good', weight: 9,
    apply: s => { s.market.appealMult = 1.2; s.market.appealDays = 45; } },
  { id: 'breakthrough', name: 'Public research breakthrough', icon: '💡', kind: 'good', weight: 6,
    apply: s => { s.company.researchPoints += 80; } },
  { id: 'tariff', name: 'New import tariffs', icon: '🧾', kind: 'bad', weight: 6,
    apply: s => { s.market.componentCostMult = 1.2; s.market.componentCostDays = 120; } },
  { id: 'supplychain', name: 'Supply-chain disruption', icon: '🚢', kind: 'bad', weight: 7,
    apply: s => { s.market.componentCostMult = 1.25; s.market.demandMult = 0.9; s.market.componentCostDays = 75; s.market.demandDays = 75; } },
  { id: 'trend-ai', name: 'AI devices trend', icon: '🤖', kind: 'neutral', weight: 8,
    apply: s => { s.market.trend = 'ai'; s.market.trendDays = 90; } },
  { id: 'trend-gaming', name: 'Gaming trend', icon: '🕹️', kind: 'neutral', weight: 7,
    apply: s => { s.market.trend = 'gaming'; s.market.trendDays = 90; } },
  { id: 'trend-eco', name: 'Sustainability trend', icon: '🌱', kind: 'neutral', weight: 6,
    apply: s => { s.market.trend = 'eco'; s.market.trendDays = 90; } },
  { id: 'viral', name: 'Your brand goes viral', icon: '🎉', kind: 'good', weight: 5,
    apply: s => { s.company.brandAwareness = Math.min(100, s.company.brandAwareness + 8); } }
];

DT.SEASONS = [
  { name: 'Winter', demand: 1.05 }, { name: 'Spring', demand: 0.95 },
  { name: 'Summer', demand: 0.9 }, { name: 'Autumn', demand: 1.0 }
];

DT.COMPONENT_INVENTORY_ITEMS = [
  { id: 'screens',    name: 'Screens',     icon: '🖼️', unitCost: 30 },
  { id: 'chips',      name: 'Chips',       icon: '🔩', unitCost: 45 },
  { id: 'batteries',  name: 'Batteries',   icon: '🔋', unitCost: 18 },
  { id: 'casings',    name: 'Casings',     icon: '🧱', unitCost: 12 }
];
