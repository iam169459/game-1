(function () {
  'use strict';

  const DATA = {};

  DATA.SAVE_VERSION = 9;

  DATA.MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  DATA.isLeapYear = (year) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  DATA.daysInMonth = (year, month) => month === 2 && DATA.isLeapYear(year) ? 29 : DATA.MONTH_DAYS[month - 1];
  DATA.absoluteDay = (year, month, day) => {
    const priorYear = year - 1;
    let days = year * 365 + Math.floor(priorYear / 4) - Math.floor(priorYear / 100) + Math.floor(priorYear / 400);
    for (let m = 1; m < month; m++) days += DATA.daysInMonth(year, m);
    return days + day - 1;
  };

  DATA.SEGMENTS = {
    budget: { name: 'Budget', demandMult: 1.2, fairMult: 0.85 },
    mid: { name: 'Mid-range', demandMult: 1.0, fairMult: 1.0 },
    premium: { name: 'Premium', demandMult: 0.7, fairMult: 1.12 },
    flagship: { name: 'Flagship', demandMult: 0.45, fairMult: 1.3 }
  };

  DATA.APPEARANCES = [
    { id: 'classic', name: 'Classic', appeal: 0, cost: 0 },
    { id: 'minimal', name: 'Minimal', appeal: 2, cost: 1 },
    { id: 'gamer', name: 'Gamer', appeal: 4, cost: 3 },
    { id: 'futuristic', name: 'Futuristic', appeal: 6, cost: 6 },
    { id: 'luxury', name: 'Luxury', appeal: 8, cost: 12 }
  ];

  DATA.COLORS = ['Midnight Black', 'Arctic White', 'Ocean Blue', 'Sunset Orange', 'Forest Green', 'Titanium Grey', 'Rose Pink', 'Purple Haze'];

  DATA.LOGOS = ['📱', '💻', '🖥️', '⌚', '📺', '🎮', '🎧', '🛰️', '⚡', '🔮', '🦾', '🧠'];

  DATA.DIFFICULTIES = {
    chill: { name: 'Chill', money: 1000000, competitorSpeed: 0.7 },
    standard: { name: 'Standard', money: 600000, competitorSpeed: 1 },
    hard: { name: 'Hard', money: 320000, competitorSpeed: 1.35 },
    expert: { name: 'Expert', money: 180000, competitorSpeed: 1.65 }
  };

  DATA.DEVICE_TYPES = {
    smartphone: { coolBase: 0.3, name: 'Smartphone', icon: '📱', refPrice: 420, baseDemand: 5200, labor: 12, dispFactor: 1, weights: { processor: 0.28, ram: 0.1, storage: 0.08, display: 0.18, battery: 0.12, camera: 0.14, materials: 0.06, connectivity: 0.04 }, parts: ['processor', 'ram', 'storage', 'display', 'battery', 'camera', 'materials', 'connectivity'] },
    tablet: { coolBase: 0.28, name: 'Tablet', icon: '📲', refPrice: 560, baseDemand: 2100, labor: 14, dispFactor: 2.1, weights: { processor: 0.26, ram: 0.12, storage: 0.1, display: 0.2, battery: 0.12, materials: 0.12, connectivity: 0.08 }, parts: ['processor', 'ram', 'storage', 'display', 'battery', 'materials', 'connectivity'] },
    laptop: { coolBase: 0.2, name: 'Laptop', icon: '💻', refPrice: 1100, baseDemand: 1500, labor: 26, dispFactor: 3.4, weights: { processor: 0.27, ram: 0.12, storage: 0.11, display: 0.14, battery: 0.07, materials: 0.11, connectivity: 0.08, cooling: 0.1 }, parts: ['processor', 'ram', 'storage', 'display', 'battery', 'materials', 'connectivity', 'cooling'] },
    desktop: { coolBase: 0.2, name: 'Desktop PC', icon: '🖥️', refPrice: 1250, baseDemand: 900, labor: 30, dispFactor: 0, weights: { processor: 0.32, ram: 0.18, storage: 0.14, materials: 0.16, connectivity: 0.08, cooling: 0.12 }, parts: ['processor', 'ram', 'storage', 'materials', 'connectivity', 'cooling'] },
    smartwatch: { coolBase: 0.25, name: 'Smartwatch', icon: '⌚', refPrice: 300, baseDemand: 2600, labor: 9, dispFactor: 0.5, weights: { processor: 0.2, display: 0.14, battery: 0.2, materials: 0.14, connectivity: 0.14 }, parts: ['processor', 'display', 'battery', 'materials', 'connectivity'] },
    smarttv: { coolBase: 0.3, name: 'Smart TV', icon: '📺', refPrice: 720, baseDemand: 1100, labor: 22, dispFactor: 6.5, weights: { processor: 0.2, display: 0.4, materials: 0.12, connectivity: 0.12 }, parts: ['processor', 'display', 'materials', 'connectivity'] },
    console: { coolBase: 0.2, name: 'Game Console', icon: '🎮', refPrice: 520, baseDemand: 1300, labor: 24, dispFactor: 0, weights: { processor: 0.38, ram: 0.14, storage: 0.12, materials: 0.14, connectivity: 0.1, cooling: 0.12 }, parts: ['processor', 'ram', 'storage', 'materials', 'connectivity', 'cooling'] },
    earbuds: { coolBase: 0.25, name: 'Wireless Earbuds', icon: '🎧', refPrice: 160, baseDemand: 3800, labor: 6, dispFactor: 0, weights: { processor: 0.24, battery: 0.24, materials: 0.18, connectivity: 0.2 }, parts: ['processor', 'battery', 'materials', 'connectivity'] },
    vr: { coolBase: 0.22, name: 'VR Headset', icon: '🥽', refPrice: 650, baseDemand: 1800, labor: 20, dispFactor: 1.8, weights: { processor: 0.25, display: 0.22, battery: 0.18, materials: 0.15, connectivity: 0.2 }, parts: ['processor', 'display', 'battery', 'materials', 'connectivity'] },
    drone: { coolBase: 0.18, name: 'Drone', icon: '🚁', refPrice: 480, baseDemand: 2200, labor: 16, dispFactor: 0, weights: { processor: 0.25, battery: 0.2, camera: 0.2, materials: 0.15, connectivity: 0.2 }, parts: ['processor', 'battery', 'camera', 'materials', 'connectivity'] }
  };

  DATA.FACTORY_LAYOUTS = {
    compact: { name: 'Compact', unitsMult: 0.85, costMult: 0.85, upkeepMult: 0.9, description: 'Lower build cost and output' },
    balanced: { name: 'Balanced', unitsMult: 1, costMult: 1, upkeepMult: 1, description: 'Standard production balance' },
    automated: { name: 'Automated', unitsMult: 1.25, costMult: 1.35, upkeepMult: 1.2, description: 'Higher output and upkeep' }
  };

  DATA.PART_NAMES = {
    processor: 'Processor', ram: 'RAM', storage: 'Storage', display: 'Display',
    battery: 'Battery', camera: 'Camera', materials: 'Materials', connectivity: 'Connectivity', cooling: 'Cooling', os: 'Operating System'
  };

  const C = (cat, id, name, cost, perf, quality, appeal) => ({ cat, id, name, cost, perf, quality, appeal });

  DATA.COMPONENTS = [
    // processor (tier 1 always, higher tiers gated by research)
    C('processor', 'p_a1', 'Basic Dual-Core', 34, 22, 40, 35),
    C('processor', 'p_a2', 'Quad-Core Standard', 58, 38, 52, 45),
    C('processor', 'p_a3', 'Hexa-Core Pro', 92, 56, 64, 55),
    C('processor', 'p_a4', 'Octa-Core Extreme', 140, 74, 74, 65),
    C('processor', 'p_a5', 'Deca-Core Flagship', 205, 88, 84, 74),
    // ram
    C('ram', 'r_1', '3 GB LPDDR4', 12, 20, 40, 30),
    C('ram', 'r_2', '6 GB LPDDR4X', 24, 42, 55, 45),
    C('ram', 'r_3', '12 GB LPDDR5', 46, 66, 70, 60),
    C('ram', 'r_4', '24 GB LPDDR5X', 84, 88, 84, 72),
    // storage
    C('storage', 's_1', '64 GB eMMC', 10, 18, 40, 28),
    C('storage', 's_2', '128 GB UFS', 20, 40, 55, 44),
    C('storage', 's_3', '512 GB NVMe', 44, 68, 72, 62),
    C('storage', 's_4', '2 TB NVMe Gen5', 96, 90, 86, 74),
    // display
    C('display', 'd_1', 'LCD HD Panel', 22, 26, 44, 36),
    C('display', 'd_2', 'LCD 120 Hz', 40, 48, 58, 52),
    C('display', 'd_3', 'OLED 120 Hz', 78, 74, 76, 72),
    C('display', 'd_4', 'MicroLED HDR', 150, 92, 90, 88),
    // battery
    C('battery', 'b_1', '3000 mAh Std', 9, 20, 42, 32),
    C('battery', 'b_2', '4500 mAh Fast', 18, 44, 58, 48),
    C('battery', 'b_3', '5500 mHi Silicon', 32, 68, 72, 62),
    C('battery', 'b_4', 'Solid-State Pack', 58, 90, 88, 78),
    // camera
    C('camera', 'c_1', 'Single 12 MP', 16, 20, 42, 34),
    C('camera', 'c_2', 'Dual 48 MP OIS', 34, 46, 58, 52),
    C('camera', 'c_3', 'Triple 108 MP AI', 62, 72, 74, 70),
    C('camera', 'c_4', 'Quad 200 MP Periscope', 110, 92, 88, 84),
    // materials
    C('materials', 'm_1', 'Polycarbonate', 8, 12, 38, 26),
    C('materials', 'm_2', 'Aluminium Unibody', 18, 30, 56, 50),
    C('materials', 'm_3', 'Glass + Alu Frame', 32, 44, 72, 68),
    C('materials', 'm_4', 'Titanium Ceramic', 60, 58, 90, 86),
    // connectivity
    C('connectivity', 'w_1', '4G + Wi-Fi 5', 7, 20, 40, 30),
    C('connectivity', 'w_2', 'Wi-Fi 6 + BT 5.2', 14, 44, 56, 48),
    C('connectivity', 'w_3', '5G mmWave', 28, 70, 72, 66),
    C('connectivity', 'w_4', '5G + Satellite', 52, 92, 88, 82),
    // cooling (perf = thermal efficiency 0-100, cuts power draw and sustains performance)
    C('cooling', 'k_1', 'Passive Heat Sink', 6, 20, 44, 28),
    C('cooling', 'k_2', 'Copper Heat Pipe', 15, 45, 56, 42),
    C('cooling', 'k_3', 'Vapor Chamber', 30, 70, 70, 56),
    C('cooling', 'k_4', 'Liquid Loop', 58, 92, 84, 70),
    C('cooling', 'k_5', 'Dual-Chamber Liquid Loop', 95, 99, 94, 82)
  ];

  DATA.COMPONENT_TIERS = {
    processor: { 1: ['p_a1', 'p_a2'], 2: ['p_a3'], 3: ['p_a4'], 4: ['p_a5'] },
    ram: { 1: ['r_1', 'r_2'], 2: ['r_3'], 3: ['r_4'] },
    storage: { 1: ['s_1', 's_2'], 2: ['s_3'], 3: ['s_4'] },
    display: { 1: ['d_1', 'd_2'], 2: ['d_3'], 3: ['d_4'] },
    battery: { 1: ['b_1', 'b_2'], 2: ['b_3'], 3: ['b_4'] },
    camera: { 1: ['c_1', 'c_2'], 2: ['c_3'], 3: ['c_4'] },
    materials: { 1: ['m_1', 'm_2'], 2: ['m_3'], 3: ['m_4'] },
    connectivity: { 1: ['w_1', 'w_2'], 2: ['w_3'], 3: ['w_4'] },
    cooling: { 1: ['k_1', 'k_2'], 2: ['k_3'], 3: ['k_4'], 4: ['k_5'] }
  };

  DATA.CPU_ARCHS = [
    { id: 'arm', name: 'ARM', perfMult: 1.0, effMult: 1.0, costMult: 1.0 },
    { id: 'x86', name: 'x86', perfMult: 1.15, effMult: 0.8, costMult: 1.25 },
    { id: 'riscv', name: 'RISC-V', perfMult: 0.85, effMult: 1.2, costMult: 0.8 }
  ];
  DATA.CPU_NODES = [
    { id: 'n28', name: '28 nm', perf: 0.75, eff: 0.7, cost: 1, tech: 1 },
    { id: 'n12', name: '12 nm', perf: 0.85, eff: 0.82, cost: 1.5, tech: 2 },
    { id: 'n7', name: '7 nm', perf: 0.95, eff: 0.92, cost: 2.4, tech: 3 },
    { id: 'n3', name: '3 nm', perf: 1.0, eff: 1.0, cost: 3.6, tech: 4 }
  ];

  DATA.GPU_TIERS = [
    { id: 'none', name: 'No dedicated GPU', perf: 0, heat: 0, cost: 1.0, tech: 1 },
    { id: 'integrated', name: 'Integrated GPU', perf: 30, heat: 6, cost: 1.15, tech: 1 },
    { id: 'mid', name: 'Mid-range Discrete GPU', perf: 60, heat: 16, cost: 1.45, tech: 2 },
    { id: 'halo', name: 'Halo Discrete GPU', perf: 92, heat: 28, cost: 1.9, tech: 3 }
  ];

  DATA.RESEARCH = [
    { id: 'proc1', cat: 'processor', name: '64-bit Architecture', points: 90, money: 15000, req: [], tech: { processor: 2 } },
    { id: 'proc2', cat: 'processor', name: 'Advanced Fabrication', points: 240, money: 45000, req: ['proc1'], tech: { processor: 3 }, staff: { engineer: 2 } },
    { id: 'proc3', cat: 'processor', name: '3 nm Process', points: 600, money: 140000, req: ['proc2'], tech: { processor: 4 }, staff: { engineer: 3, researcher: 1 } },
    { id: 'bat1', cat: 'battery', name: 'Fast Charging', points: 80, money: 12000, req: [], tech: { battery: 2 } },
    { id: 'bat2', cat: 'battery', name: 'Silicon Anode', points: 220, money: 40000, req: ['bat1'], tech: { battery: 3 } },
    { id: 'bat3', cat: 'battery', name: 'Solid-State Cells', points: 560, money: 130000, req: ['bat2'], tech: { battery: 4 } },
    { id: 'disp1', cat: 'display', name: 'High-Refresh Tuning', points: 90, money: 14000, req: [], tech: { display: 2 } },
    { id: 'disp2', cat: 'display', name: 'OLED Production', points: 260, money: 60000, req: ['disp1'], tech: { display: 3 } },
    { id: 'disp3', cat: 'display', name: 'MicroLED Line', points: 640, money: 160000, req: ['disp2'], tech: { display: 4 } },
    { id: 'cam1', cat: 'camera', name: 'Optical Stabilization', points: 80, money: 12000, req: [], tech: { camera: 2 } },
    { id: 'cam2', cat: 'camera', name: 'Computational Imaging', points: 230, money: 42000, req: ['cam1'], tech: { camera: 3 } },
    { id: 'cam3', cat: 'camera', name: 'Periscope Optics', points: 520, money: 120000, req: ['cam2'], tech: { camera: 4 } },
    { id: 'wifi1', cat: 'connectivity', name: 'Wi-Fi 6 Radios', points: 70, money: 10000, req: [], tech: { connectivity: 2 } },
    { id: 'wifi2', cat: 'connectivity', name: '5G Modems', points: 240, money: 50000, req: ['wifi1'], tech: { connectivity: 3 } },
    { id: 'wifi3', cat: 'connectivity', name: 'Satellite Link', points: 540, money: 150000, req: ['wifi2'], tech: { connectivity: 4 } },
    { id: 'mat1', cat: 'materials', name: 'Aluminium Unibody', points: 70, money: 11000, req: [], tech: { materials: 2 } },
    { id: 'mat2', cat: 'materials', name: 'Glass-Ceramic', points: 200, money: 38000, req: ['mat1'], tech: { materials: 3 } },
    { id: 'mat3', cat: 'materials', name: 'Titanium Alloy', points: 480, money: 110000, req: ['mat2'], tech: { materials: 4 }, staff: { engineer: 1 } },
    { id: 'cool1', cat: 'cooling', name: 'Heat Pipe Engineering', points: 90, money: 14000, req: [], tech: { cooling: 2 } },
    { id: 'cool2', cat: 'cooling', name: 'Vapor Chamber Design', points: 260, money: 48000, req: ['cool1'], tech: { cooling: 3 }, staff: { engineer: 1 } },
    { id: 'cool3', cat: 'cooling', name: 'Liquid Cooling Systems', points: 560, money: 125000, req: ['cool2'], tech: { cooling: 4 }, staff: { engineer: 2, researcher: 1 } },
    { id: 'mfg1', cat: 'manufacturing', name: 'Lean Production', points: 90, money: 18000, req: [], mods: { productionEff: 0.1 } },
    { id: 'mfg2', cat: 'manufacturing', name: 'Line Automation', points: 260, money: 55000, req: ['mfg1'], mods: { productionEff: 0.15, defectCut: 0.3 } },
    { id: 'mfg3', cat: 'manufacturing', name: 'Lights-Out Factory', points: 580, money: 140000, req: ['mfg2'], mods: { productionEff: 0.2, defectCut: 0.4 } },
    { id: 'os1', cat: 'os', name: 'Kernel Tuning', points: 80, money: 12000, req: [], mods: { osQuality: 8 } },
    { id: 'os2', cat: 'os', name: 'AI Assistant', points: 260, money: 48000, req: ['os1'], mods: { osQuality: 10, deviceAppeal: 4 }, staff: { programmer: 2 } },
    { id: 'os3', cat: 'os', name: 'Cross-Platform Layer', points: 520, money: 95000, req: ['os2'], mods: { osQuality: 12, deviceAppeal: 6 }, staff: { programmer: 3 } },
    { id: 'ai1', cat: 'ai', name: 'AI R&D Pipeline', points: 120, money: 22000, req: [], mods: { researchSpeed: 0.2 } },
    { id: 'ai2', cat: 'ai', name: 'Generative Design', points: 320, money: 70000, req: ['ai1'], mods: { designerEffect: 0.35 }, staff: { researcher: 2 } },
    { id: 'ai3', cat: 'ai', name: 'Autonomous Ops', points: 700, money: 180000, req: ['ai2'], mods: { researchSpeed: 0.3, productionEff: 0.1 } },
    { id: 'opt1', cat: 'optimization', name: 'Thermal Design', points: 100, money: 16000, req: [], mods: { devicePerf: 5 } },
    { id: 'opt2', cat: 'optimization', name: 'Power Management', points: 220, money: 34000, req: ['opt1'], mods: { devicePerf: 5, batteryEff: 10 } },
    { id: 'opt3', cat: 'optimization', name: 'Supply Chain AI', points: 460, money: 90000, req: ['opt2'], mods: { componentDiscount: 0.1 } },
    { id: 'mkt1', cat: 'optimization', name: 'Brand Analytics', points: 90, money: 15000, req: [], mods: { marketingEffect: 0.25 } },
    { id: 'mkt2', cat: 'optimization', name: 'Global Reach', points: 300, money: 60000, req: ['mkt1'], mods: { marketingEffect: 0.35, unlockRegionDiscount: 0.25 } }
  ];

  DATA.REGIONS = [
    { id: 'na', name: 'North America', pop: 1.15, wage: 1.5, tariff: 0.02, unlockCost: 0, factoryCostMult: 1.6, demandBias: { console: 1.3, tablet: 1.1 } },
    { id: 'eu', name: 'Europe', pop: 1.0, wage: 1.4, tariff: 0.03, unlockCost: 0, factoryCostMult: 1.5, demandBias: { laptop: 1.2, smarttv: 1.1 } },
    { id: 'asia', name: 'Asia-Pacific', pop: 1.6, wage: 0.7, tariff: 0.05, unlockCost: 0, factoryCostMult: 0.8, demandBias: { smartphone: 1.4, earbuds: 1.2 } },
    { id: 'sa', name: 'South America', pop: 0.7, wage: 0.55, tariff: 0.09, unlockCost: 220000, factoryCostMult: 0.9, demandBias: { smartphone: 1.3, smarttv: 1.1 } },
    { id: 'me', name: 'Middle East', pop: 0.5, wage: 0.9, tariff: 0.06, unlockCost: 260000, factoryCostMult: 1.1, demandBias: { smartwatch: 1.2, smartphone: 1.1 } },
    { id: 'af', name: 'Africa', pop: 0.8, wage: 0.4, tariff: 0.1, unlockCost: 300000, factoryCostMult: 0.7, demandBias: { smartphone: 1.5, earbuds: 1.2 } }
  ];

  DATA.COMPETITORS = [
    { id: 'nova', name: 'NovaTech', color: '#ff6b6b', aggression: 1.2, focus: 'smartphone' },
    { id: 'zen', name: 'Zenith Digital', color: '#4dd7fa', aggression: 1.0, focus: 'laptop' },
    { id: 'orbit', name: 'Orbit Devices', color: '#ffd43b', aggression: 0.9, focus: 'smartwatch' },
    { id: 'vertex', name: 'Vertex Systems', color: '#69db7c', aggression: 1.1, focus: 'console' },
    { id: 'pulse', name: 'Pulse Audio', color: '#c77dff', aggression: 0.8, focus: 'earbuds' }
  ];

  DATA.EMPLOYEE_ROLES = {
    engineer: { name: 'Engineer', icon: '🔧', baseSalary: 4600, dept: 'Engineering', research: 1.0 },
    researcher: { name: 'Researcher', icon: '🔬', baseSalary: 5200, dept: 'Engineering', research: 1.4 },
    programmer: { name: 'Programmer', icon: '👩‍💻', baseSalary: 4400, dept: 'Software', os: 0.6 },
    designer: { name: 'Designer', icon: '🎨', baseSalary: 4000, dept: 'Design', design: 0.5 },
    worker: { name: 'Factory Worker', icon: '🏭', baseSalary: 1900, dept: 'Manufacturing', line: 8 },
    marketer: { name: 'Marketing Specialist', icon: '📣', baseSalary: 3800, dept: 'Marketing', marketing: 0.4 },
    manager: { name: 'Manager', icon: '🗂️', baseSalary: 5400, dept: 'Management', manage: 40 }
  };

  DATA.FIRST_NAMES = ['Ada', 'Linus', 'Grace', 'Alan', 'Mira', 'Kenji', 'Sofia', 'Ravi', 'Elena', 'Omar', 'Yuki', 'Nia', 'Tomas', 'Leila', 'Marco', 'Ines', 'Dev', 'Hana', 'Felix', 'Zara'];
  DATA.LAST_NAMES = ['Chen', 'Patel', 'Okafor', 'Silva', 'Kim', 'Novak', 'Haddad', 'Rossi', 'Tanaka', 'Ivanov', 'Meyer', 'Costa', 'Nakamura', 'Dubois', 'Ali', 'Weber'];

  DATA.CAMPAIGNS = [
    { id: 'social', name: 'Social Media Push', icon: '💬', days: 14, costPerDay: 900, boost: 18 },
    { id: 'tv', name: 'TV Ad Blitz', icon: '📺', days: 21, costPerDay: 2600, boost: 30 },
    { id: 'global', name: 'Global Spectacular', icon: '🌍', days: 30, costPerDay: 6000, boost: 45 },
    { id: 'influencer', name: 'Influencer Program', icon: '⭐', days: 18, costPerDay: 1800, boost: 24 }
  ];

  DATA.LOAN = { rate: 0.07, termDays: 360, maxDebt: 3000000 };

  DATA.ACHIEVEMENTS = [
    { id: 'first_design', name: 'First Sketch', icon: '✏️', description: 'Complete your first device design', points: 25, target: 1, progress: s => s.designs.length },
    { id: 'first_factory', name: 'Ground Broken', icon: '🏭', description: 'Build your first factory', points: 40, target: 1, progress: s => s.factories.length },
    { id: 'first_launch', name: 'Market Ready', icon: '🚀', description: 'Launch your first product', points: 50, target: 1, progress: s => s.products.filter(p => p.active).length },
    { id: 'generation_3', name: 'Third Generation', icon: '🧬', description: 'Design a third-generation product', points: 75, target: 3, progress: s => s.designs.reduce((max, d) => Math.max(max, d.generation || 1), 1) },
    { id: 'team_20', name: 'Growing Team', icon: '👥', description: 'Reach 20 employees', points: 75, target: 20, progress: s => s.employees.length },
    { id: 'global_expansion', name: 'Global Footprint', icon: '🌍', description: 'Unlock all six regions', points: 100, target: 6, progress: s => s.regionsUnlocked.length },
    { id: 'revenue_million', name: 'Million Dollar Brand', icon: '💎', description: 'Earn $1M in lifetime revenue', points: 100, target: 1000000, progress: s => s.totals.revenue },
    { id: 'tech_leader', name: 'Tech Leader', icon: '👑', description: 'Reach a $100M company valuation', points: 150, target: 100000000, progress: (s, E) => E.valuation() },
    { id: 'first_sale', name: 'First Sale', icon: '🛒', description: 'Sell your first unit', points: 25, target: 1, progress: s => s.totals.unitsSold },
    { id: 'factory_3', name: 'Industrial Empire', icon: '🏭', description: 'Operate three factories', points: 75, target: 3, progress: s => s.factories.length },
    { id: 'research_5', name: 'Research Pioneer', icon: '🔬', description: 'Unlock five research projects', points: 75, target: 5, progress: s => s.research.unlocked.length },
    { id: 'event_survivor', name: 'Market Survivor', icon: '🌐', description: 'Experience a market event', points: 50, target: 1, progress: s => s.totals.marketEvents || 0 }
  ];

  DATA.EVENTS = [
    { id: 'holiday', name: 'Holiday Season', text: 'Gift buying surges across all segments.', mult: 1.6, days: 20, weight: 3 },
    { id: 'hype', name: 'Tech Hype Wave', text: 'Media frenzy lifts premium device demand.', mult: 1.3, days: 15, weight: 3 },
    { id: 'shortage', name: 'Component Shortage', text: 'Supplier prices spike for 30 days.', mult: 0.85, days: 30, weight: 2, componentCost: 1.25 },
    { id: 'recession', name: 'Economic Downturn', text: 'Consumers cut spending.', mult: 0.75, days: 30, weight: 2 },
    { id: 'viral', name: 'Viral Review', text: 'A viral review boosts attention in your best segment.', mult: 1.0, days: 12, weight: 2, playerBoost: 25 },
    { id: 'chip_boom', name: 'Chip Boom', text: 'Demand for advanced computing surges.', mult: 1.35, days: 18, weight: 2 },
    { id: 'supply_boom', name: 'Supply Boom', text: 'Component prices fall across the market.', mult: 1.1, days: 20, weight: 2, componentCost: 0.85 },
    { id: 'trade_war', name: 'Trade War', text: 'Tariffs reduce demand in export markets.', mult: 0.8, days: 25, weight: 1 },
    { id: 'creator_wave', name: 'Creator Wave', text: 'Content creators drive a sales spike.', mult: 1.0, days: 14, weight: 2, playerBoost: 35 }
  ];

  window.DT_DATA = DATA;
})();
