const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const storage = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
};
const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
const todayKey = new Date().toLocaleDateString('sv-SE');
const sampleMedicine = {
  id: 'sample-amlodipine',
  name: '苯磺酸氨氯地平片',
  category: '降压药 · 处方药',
  spec: '5mg × 7 片/板 × 2 板',
  frequency: '每天 1 次',
  doseAmount: '1 片',
  doseMg: '5mg',
  schedule: '固定时间服用',
  timing: '饭前饭后都可以，每天尽量同一时间。',
  usage: '通常成人一次 5mg，每日 1 次。请以医生或药师交代为准。',
  caution: '可能出现头晕、脚踝水肿。起身慢一点，不适持续请及时就医。',
  missed: '想起时补服；若已接近下一次，不要加倍，按原时间服用。',
  time: '08:00',
  active: true,
  isSample: true,
  image: ''
};
const legacyTaken = storage.get(`taken-${todayKey}`, null);
const state = {
  cabinet: storage.get('medicineCabinet', [sampleMedicine]),
  currentMedId: storage.get('currentMedId', sampleMedicine.id),
  takenRecords: storage.get(`takenRecords-${todayKey}`, legacyTaken ? { [sampleMedicine.id]: legacyTaken } : {}),
  font: storage.get('font', 'large'),
  theme: storage.get('theme', 'light'),
  reminder: storage.get('reminder', { enabled: true, time: '08:00' }),
  interactionMeds: storage.get('interactionMeds', [sampleMedicine.id]),
  session: storage.get('localSession', null),
  profile: storage.get('profile', 'adult'),
  drugFoodFoods: storage.get('drugFoodFoods', []),
  foodFoods: storage.get('foodFoods', []),
  speaking: false,
  listening: false
};
if (!state.cabinet.some(med => med.id === state.currentMedId)) state.currentMedId = state.cabinet[0]?.id || null;

const medicineKnowledge = [
  {
    name: sampleMedicine.name,
    category: sampleMedicine.category,
    spec: sampleMedicine.spec,
    frequency: sampleMedicine.frequency,
    doseAmount: sampleMedicine.doseAmount,
    doseMg: sampleMedicine.doseMg,
    time: sampleMedicine.time,
    schedule: sampleMedicine.schedule,
    timing: sampleMedicine.timing,
    usage: sampleMedicine.usage,
    caution: sampleMedicine.caution,
    missed: sampleMedicine.missed,
    sourceUrl: ''
  },
  {
    name: '藿香正气水',
    category: '中成药 · 非处方药 OTC',
    spec: '10ml/支',
    frequency: '每天 2 次',
    doseAmount: '5～10 毫升',
    doseMg: '',
    time: '08:00',
    schedule: '口服，用时摇匀',
    timing: '说明书未特别注明饭前饭后，请按医嘱或药师建议。',
    usage: '口服，一次5～10毫升，一日2次，用时摇匀。请以实际厂家说明书为准。',
    caution: '含乙醇40%～50%，服药后不得驾驶车辆或操作机械；忌烟酒及辛辣、生冷、油腻食物。儿童、孕妇、哺乳期妇女及慢性病患者应先咨询医生或药师。吐泻严重或服药3天无缓解应及时就医。',
    missed: '不要自行加倍服用，请咨询医生或药师。',
    sourceUrl: 'https://ypk.39.net/792023/manual/'
  }
];

const PROFILES = {
  adult: { label: '成人', hint: '按药品说明书或医嘱服用。' },
  elder: { label: '老年人', hint: '老年人肝肾功能偏弱，注意观察不适，起身慢一点。' }
};
if (!PROFILES[state.profile]) state.profile = 'adult';

const fallbackDrugFoods = [
  { drug: '苯磺酸氨氯地平片', food: '西柚 / 葡萄柚', risk: '西柚（葡萄柚）可能升高降压药血药浓度，应避免同服西柚汁。' },
  { drug: '苯磺酸氨氯地平片', food: '酒类', risk: '饮酒易致血压波动，服用降压药期间应忌酒。' },
  { drug: '苯磺酸氨氯地平片', food: '高盐腌制食物', risk: '高盐饮食会削弱降压效果，建议清淡少盐。' },
  { drug: '藿香正气水', food: '含酒精饮品', risk: '本品本身含乙醇，服药期间不得再饮酒。' },
  { drug: '藿香正气水', food: '头孢类药物', risk: '与头孢类同服可能引发双硫仑样反应，严禁同服。' },
  { drug: '藿香正气水', food: '辛辣生冷油腻食物', risk: '服药期间忌辛辣、生冷、油腻食物。' },
  { drug: '布洛芬缓释胶囊', food: '酒类', risk: '与酒同服会加重胃肠和肾脏负担，应忌酒。' },
  { drug: '布洛芬缓释胶囊', food: '浓咖啡', risk: '咖啡刺激胃黏膜，空腹慎用，建议饭后服用。' },
  { drug: '布洛芬缓释胶囊', food: '辛辣刺激食物', risk: '避免辛辣刺激食物，建议饭后服用。' },
  { drug: '钙片', food: '菠菜', risk: '菠菜草酸会影响钙吸收，建议间隔 1～2 小时再吃。' },
  { drug: '钙片', food: '浓茶', risk: '浓茶鞣酸会影响钙吸收，建议间隔饮用。' },
  { drug: '钙片', food: '高纤维食物', risk: '高纤维食物可能影响钙吸收，建议间隔食用。' },
  { drug: '二甲双胍', food: '含糖饮料', risk: '降糖期间应控制精制糖，避免含糖饮料。' },
  { drug: '二甲双胍', food: '高糖甜点', risk: '避免高糖甜点，按医嘱控制主食与糖分。' },
  { drug: '二甲双胍', food: '酒类', risk: '饮酒可能引发低血糖，需避免。' },
  { drug: '二甲双胍', food: '蜂蜜', risk: '降糖期间应控制甜食，蜂蜜含糖量较高，建议少量并计入当日糖分。' },
];

const fallbackFoodFoods = [
  { food1: '菠菜', food2: '豆腐', risk: '传统说法认为草酸与钙结合影响吸收，建议焯水后分开食用。' },
  { food1: '蜂蜜', food2: '葱', risk: '传统民间认为不宜同食，肠胃敏感者建议间隔食用。' },
  { food1: '虾', food2: '富含维生素C食物', risk: '大量同食的传统说法，正常饮食量一般无需过度担心，肠胃敏感者留意。' },
  { food1: '牛奶', food2: '巧克力', risk: '传统说法认为影响消化吸收，建议间隔食用。' },
  { food1: '萝卜', food2: '人参', risk: '传统认为萝卜会削弱人参补益作用，服用补品期间避免同食。' },
  { food1: '柿子', food2: '螃蟹', risk: '传统认为同食易引起胃部不适、腹胀，肠胃弱者尤其注意。' },
  { food1: '黄瓜', food2: '西红柿', risk: '传统说法认为黄瓜中的分解酶会破坏西红柿的维生素C，建议分开食用。' },
  { food1: '萝卜', food2: '木耳', risk: '传统说法认为萝卜与木耳同食可能引起皮肤不适，过敏体质者尤其留意。' },
  { food1: '豆腐', food2: '蜂蜜', risk: '民间说法认为同食易引起腹泻，肠胃敏感者建议间隔食用。' },
  { food1: '牛奶', food2: '橙子', risk: '传统说法认为酸性水果与牛奶同食影响消化吸收，建议间隔食用。' },
  { food1: '鸡蛋', food2: '豆浆', risk: '传统说法认为同食会影响蛋白质消化吸收，建议间隔食用。' },
  { food1: '螃蟹', food2: '海带', risk: '二者偏寒凉，肠胃虚寒者不宜一次性大量同食。' },
];

const foodCatalog = {
  '蔬菜': ['菠菜', '萝卜', '葱', '西红柿', '黄瓜', '大白菜', '芹菜', '韭菜', '胡萝卜', '冬瓜', '苦瓜', '西兰花', '茄子', '土豆'],
  '水果': ['西柚 / 葡萄柚', '富含维生素C食物', '柿子', '柠檬', '山楂', '香蕉', '苹果', '橙子', '梨', '牛油果', '西瓜', '葡萄'],
  '水产生鲜': ['螃蟹', '虾', '海鱼', '海带', '牡蛎', '贝类', '带鱼'],
  '肉蛋奶': ['牛奶', '鸡蛋', '猪肉', '牛肉', '羊肉', '鸭肉', '动物肝脏'],
  '主食豆制品': ['豆腐', '米饭', '面条', '红薯', '豆浆', '黄豆', '燕麦'],
  '饮品 / 酒精': ['含酒精饮品', '酒类', '浓茶', '浓咖啡', '含糖饮料', '可乐', '蜂蜜水'],
  '腌制 / 调味': ['高盐腌制食物', '辛辣生冷油腻食物', '高糖甜点', '咸菜', '腊肉', '辣椒', '生姜', '大蒜'],
  '滋补 / 其他': ['蜂蜜', '人参', '巧克力', '坚果', '木耳', '香菇']
};
const foodOptions = Object.values(foodCatalog).flat();
let dbDrugFoods = [];
let dbFoodFoods = [];
let dbFoodOptions = [];

const currentDrugFoods = () => dbDrugFoods.length ? dbDrugFoods : fallbackDrugFoods;
const currentFoodFoods = () => dbFoodFoods.length ? dbFoodFoods : fallbackFoodFoods;
const currentFoodOptions = () => dbFoodOptions.length ? dbFoodOptions : foodOptions;
function foodPickerGroups(allOptions) {
  const inCatalog = new Set(foodOptions);
  const extra = allOptions.filter(f => !inCatalog.has(f));
  const groups = Object.entries(foodCatalog).map(([label, items]) => ({ label, items }));
  if (extra.length) groups.push({ label: '其他', items: extra });
  return groups;
}

function renderFoodPicker(selected, allOptions, ids) {
  const groups = foodPickerGroups(allOptions);
  const chips = selected.length
    ? selected.map(f => `<span class="chip">${escapeHtml(f)}<button class="chip-x" data-rm="${escapeHtml(f)}" type="button" aria-label="移除">×</button></span>`).join('')
    : '<span class="cabinet-empty">已选食物会显示在这里：先选分类，再从该分类下挑食物，也可手动输入添加。</span>';
  const catOptions = ['<option value="" disabled selected>请先选择分类</option>']
    .concat(groups.map(g => `<option value="${escapeHtml(g.label)}">${escapeHtml(g.label)}</option>`));
  return `
    <div class="chip-row" id="${ids.chips}">${chips}</div>
    <select id="${ids.cat}" class="search-input food-select">${catOptions.join('')}</select>
    <select id="${ids.select}" class="search-input food-select" disabled>
      <option value="" disabled selected>请先选择分类</option>
    </select>
    <div class="search-row">
      <input id="${ids.input}" class="search-input" type="text" placeholder="下拉里没有？输入新名称添加">
      <button class="search-add" id="${ids.add}" type="button">添加</button>
    </div>`;
}

function bindFoodPicker(ids, allOptions, handlers) {
  const groups = foodPickerGroups(allOptions);
  const cat = $('#' + ids.cat), sel = $('#' + ids.select);
  const fillFoods = label => {
    const group = groups.find(g => g.label === label);
    const items = group ? group.items : [];
    if (!sel) return;
    sel.innerHTML = ['<option value="" disabled selected>请选择该分类下的食物</option>']
      .concat(items.map(f => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`)).join('');
    sel.disabled = !group;
  };
  if (cat) cat.addEventListener('change', () => fillFoods(cat.value));
  if (sel) sel.addEventListener('change', () => { if (sel.value) handlers.toggle(sel.value); });
  $$('[data-rm]', $('#' + ids.chips)).forEach(btn => btn.addEventListener('click', () => handlers.remove(btn.dataset.rm)));
  const add = $('#' + ids.add), input = $('#' + ids.input);
  if (add) add.addEventListener('click', () => {
    const v = (input ? input.value : '').trim();
    if (!v) { toast('请先输入食物 / 饮品名称'); return; }
    handlers.add(v);
  });
  if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter') add.click(); });
}
function computeDrugFood() {
  const meds = activeMedicines();
  const selectedFoods = state.drugFoodFoods || [];
  const allOptions = currentFoodOptions();
  const customSelected = selectedFoods.filter(f => !allOptions.includes(f));
  const risks = [];
  meds.forEach(med => {
    const matched = currentDrugFoods().filter(r => med.name.includes(r.drug) || r.drug.includes(med.name));
    matched.forEach(r => {
      if (selectedFoods.some(x => x === r.food || x.includes(r.food) || r.food.includes(x))) risks.push({ med: med.name, food: r.food, risk: r.risk });
    });
  });
  const unknownFoods = [...new Set(selectedFoods.filter(f => !allOptions.includes(f)))];
  const gridFoods = [...new Set([...allOptions, ...customSelected])];
  return { meds, selectedFoods, allOptions, customSelected, risks, unknownFoods, gridFoods,
    defaultDrug: meds[0] ? meds[0].name : '',
    defaultFood: unknownFoods[0] || selectedFoods[selectedFoods.length - 1] || '' };
}

function computeFoodFood() {
  const selected = state.foodFoods || [];
  const allOptions = currentFoodOptions();
  const customSelected = selected.filter(f => !allOptions.includes(f));
  const risks = [];
  for (let i = 0; i < selected.length; i++) {
    for (let j = i + 1; j < selected.length; j++) {
      const a = selected[i], b = selected[j];
      const rule = currentFoodFoods().find(r => (r.food1 === a && r.food2 === b) || (r.food1 === b && r.food2 === a));
      if (rule) risks.push({ a, b, risk: rule.risk });
    }
  }
  const unknownFoods = [...new Set(selected.filter(f => !allOptions.includes(f)))];
  const gridFoods = [...new Set([...allOptions, ...customSelected])];
  return { selected, allOptions, customSelected, risks, unknownFoods, gridFoods,
    defaultA: selected[0] || '', defaultB: selected[1] || unknownFoods[0] || '' };
}

async function loadKnowledge() {
  try {
    const [df, ff] = await Promise.all([
      fetch('/api/drug-foods').then(r => r.json()),
      fetch('/api/food-foods').then(r => r.json())
    ]);
    if (Array.isArray(df) && df.length) dbDrugFoods = df;
    if (Array.isArray(ff) && ff.length) dbFoodFoods = ff;
    const set = new Set();
    dbDrugFoods.forEach(r => set.add(r.food));
    dbFoodFoods.forEach(r => { set.add(r.food1); set.add(r.food2); });
    dbFoodOptions = [...set];
  } catch (error) {
    dbDrugFoods = []; dbFoodFoods = []; dbFoodOptions = [];
  }
}
async function postSuggestion(payload) {
  try {
    const res = await fetch('/api/suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    toast(data.message || (data.ok ? '已提交' : '提交失败'));
    return !!data.ok;
  } catch (error) {
    toast('网络异常，提交失败');
    return false;
  }
}

let ocrEnginePromise;
let ocrGeneration = 0;

const icons = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m11 5-6 4H2v6h3l6 4zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg>',
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="4"/></svg>',
  album: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 5-5 4 4 3-3 6 6"/></svg>'
};

let toastTimer;
function toast(message, type = 'success') {
  const tip = modal.open ? $('#modalTip') : null;
  if (tip) {
    clearTimeout(toastTimer);
    tip.textContent = message;
    tip.className = `modal-tip ${type === 'error' ? 'error' : 'success'}`;
    tip.hidden = false;
    toastTimer = setTimeout(() => { tip.hidden = true; }, 3800);
    return;
  }
  clearTimeout(toastTimer);
  $('#toastText').textContent = message;
  $('#toast').classList.toggle('error', type === 'error');
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => { $('#toast').classList.remove('show'); $('#toast').classList.remove('error'); }, 3800);
}

const activeMedicines = () => state.cabinet.filter(med => med.active);
const currentMedicine = () => state.cabinet.find(med => med.id === state.currentMedId) || null;
const takenRecord = id => state.takenRecords[id];
const saveCabinet = () => {
  let saved = storage.set('medicineCabinet', state.cabinet);
  if (!saved) {
    state.cabinet = state.cabinet.map(med => ({ ...med, image: '' }));
    saved = storage.set('medicineCabinet', state.cabinet);
    toast('照片较大，已保存药品信息，但照片未能保存在本机');
  }
  storage.set('currentMedId', state.currentMedId);
  return saved;
};
const saveTaken = () => storage.set(`takenRecords-${todayKey}`, state.takenRecords);

function updateAccountUI() {
  const button = $('#accountButton');
  if (!button) return;
  button.textContent = state.session?.guest ? '客' : state.session?.nickname?.slice(0, 1) || '我';
  button.setAttribute('aria-label', state.session ? `打开${state.session.nickname}的本机账户` : '登录、注册或免登录体验');
}

async function passwordHash(password, salt) {
  if (!window.crypto?.subtle) throw new Error('当前浏览器不支持安全的本机账户');
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function passwordSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function applyPreferences() {
  document.documentElement.dataset.font = state.font;
  document.documentElement.dataset.theme = state.theme;
  $$('[data-font]').forEach(button => button.classList.toggle('selected', button.dataset.font === state.font));
  $('#themeToggle').setAttribute('aria-pressed', String(state.theme === 'dark'));
  const profileBtn = $('#profileButton');
  if (profileBtn) profileBtn.textContent = PROFILES[state.profile]?.label || '成人';
  updateAccountUI();
}

function renderMedicine() {
  const med = currentMedicine();
  const empty = $('#medicineEmpty');
  const content = $('#medicineContent');
  const headerActions = $('.medicine-header-actions');
  empty.hidden = Boolean(med);
  content.hidden = !med;
  headerActions.hidden = !med;
  $('#sampleNotice').hidden = !med?.isSample;
  if (!med) {
    $('#medicineStatus span').textContent = '药箱为空';
    $('#takenTag').textContent = '暂无在用药物';
    $('#takenTag').classList.remove('warm');
    $('#takenCardText').textContent = '请先添加自己的药盒';
    $('#takeButton').disabled = true;
    $('#takeButton span').textContent = '暂无药品';
    return;
  }
  $('#medicineStatus span').textContent = med.isSample ? '示例药品 · 不是我的药' : med.active ? '我的药品 · 已核对保存' : '已停用 · 信息仍保留';
  $('#medicineCategory').textContent = med.category || '其他药品';
  $('#medicine-title').textContent = med.name;
  $('#medicineSpec').textContent = med.spec || '规格请按药盒或说明书核对';
  const frequencyMatch = med.frequency.match(/每天\s*(\d+)\s*次/);
  $('#doseLead').textContent = frequencyMatch ? '每天' : '服用';
  $('#doseCount').textContent = frequencyMatch ? frequencyMatch[1] : '按需';
  $('#doseUnit').textContent = frequencyMatch ? '次' : '';
  $('#doseAmount').textContent = med.doseAmount || '按医嘱';
  $('#doseMg').textContent = med.doseMg ? `（${med.doseMg}）` : '';
  $('#doseSchedule').textContent = med.schedule || '按医嘱或说明书服用';
  $('#doseTiming').textContent = med.timing || '服用时间请按医生或药师交代。';
  $('#usageText').textContent = med.usage || '请按医生、药师或药品说明书核对填写。';
  $('#cautionText').textContent = med.caution || '请按药品说明书核对注意事项，不适时及时就医。';
  $('#missedText').textContent = med.missed || '忘服时不要自行加倍，请咨询医生或药师。';
  const photo = $('#medicinePhoto');
  photo.hidden = !med.image;
  if (med.image) photo.src = med.image;
  $('#pillVisual').hidden = Boolean(med.image);
  $('#stopMedicineButton').textContent = med.active ? '停止使用' : '恢复使用';
  $('#stopMedicineButton').classList.toggle('restore', !med.active);
  const taken = Boolean(takenRecord(med.id));
  $('#takenTag').textContent = !med.active ? '这瓶药已停用' : taken ? '今天已服药' : '今天还没吃';
  $('#takenTag').classList.toggle('warm', med.active && !taken);
  $('#takenCardText').textContent = med.active ? `今天 ${med.time} · ${med.name} ${med.doseAmount}` : '这瓶药已停用，药品信息仍保留在药箱中';
  const takeButton = $('#takeButton');
  takeButton.disabled = !med.active;
  takeButton.classList.toggle('taken', taken && med.active);
  takeButton.querySelector('span').textContent = !med.active ? '已停止使用' : taken ? '已服药 · 点击撤销' : '我已服药';
}

function renderNextDose() {
  const med = activeMedicines().find(item => item.id === state.currentMedId) || activeMedicines()[0];
  $('#nextDoseTime').textContent = med?.time || '--:--';
  $('#nextDoseFrequency').textContent = med?.frequency || '暂无';
  $('#nextDoseText').textContent = med ? `${med.name} ${med.doseAmount}` : '目前没有正在使用的药';
}

function updateTakenUI() {
  const active = activeMedicines();
  const takenCount = active.filter(med => takenRecord(med.id)).length;
  $('#todayStatus').dataset.taken = String(active.length > 0 && takenCount === active.length);
  $('#todayStatusText').textContent = active.length === 0 ? '今天没有待服药物' : takenCount === active.length ? '今日药物已服完' : `还有 ${active.length - takenCount} 次待服用`;
}

function updateReminderUI() {
  const toggle = $('#reminderToggle');
  toggle.setAttribute('aria-checked', String(state.reminder.enabled));
  toggle.querySelector('small').textContent = state.reminder.enabled ? `已开启 · 每天 ${state.reminder.time}` : '已关闭 · 点击开启';
}

function updateInteractionUI() {
  const hasRisk = state.interactionMeds.includes('ibuprofen');
  $('#interactionTag').textContent = hasRisk ? '有 1 项需要留意' : '暂未发现冲突';
  $('#interactionTag').classList.toggle('warn', hasRisk);
  $('#interactionSummary').innerHTML = hasRisk
    ? `已检查 <b>${state.interactionMeds.length}</b> 种药物，发现 1 项潜在风险。`
    : `已检查 <b>${state.interactionMeds.length}</b> 种药物，同服更安心。`;
}

function renderAll() {
  renderMedicine();
  renderNextDose();
  updateTakenUI();
  updateReminderUI();
  updateInteractionUI();
}

const modal = $('#modal');
function openModal(title, content, eyebrow = '银安药伴', wide = false) {
  stopSpeech();
  delete modal.dataset.ocr;
  modal.classList.toggle('wide', wide);
  $('#modalTitle').textContent = title;
  $('#modalEyebrow').textContent = eyebrow;
  $('#modalBody').innerHTML = content;
  const tipSlot = document.createElement('div');
  tipSlot.id = 'modalTip';
  tipSlot.className = 'modal-tip';
  tipSlot.hidden = true;
  $('#modalBody').prepend(tipSlot);
  if (!modal.open) modal.showModal();
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  if (modal.dataset.ocr === 'true') {
    ocrGeneration += 1;
    delete modal.dataset.ocr;
  }
  if (modal.open) modal.close();
  document.body.style.overflow = '';
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === 'home'));
}
$('#closeModal').addEventListener('click', closeModal);
modal.addEventListener('click', event => {
  if (event.target !== modal) return;
  const rect = modal.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeModal();
});
modal.addEventListener('close', () => {
  document.body.style.overflow = '';
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === 'home'));
});

function medicineThumb(med) {
  return med.image
    ? `<img src="${med.image}" alt="">`
    : `<span>${escapeHtml(med.name.slice(0, 1))}</span>`;
}

const modalViews = {
  account() {
    if (state.session) {
      openModal('我的本机账户', `
        <div class="account-card">
          <span class="account-avatar">${escapeHtml(state.session.guest ? '客' : state.session.nickname.slice(0, 1))}</span>
          <div><h3>${escapeHtml(state.session.nickname)}</h3><p>${state.session.guest ? '免登录体验中' : '已登录这台设备上的本机账户'}</p></div>
        </div>
        <div class="privacy-note">${icons.shield}<span>这是比赛原型：账户、药箱和服药记录只保存在当前浏览器，不会上传，也不能在其他设备同步。</span></div>
        <button class="modal-action" data-account-action="tutorial">查看免登录使用教程</button>
        ${state.session.guest ? '<button class="modal-action secondary" data-account-action="login">创建或登录本机账户</button>' : '<button class="modal-action secondary" data-account-action="logout">退出登录</button>'}
      `, '账户与隐私');
      $$('[data-account-action]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
        const action = button.dataset.accountAction;
        if (action === 'tutorial') modalViews.tutorial();
        if (action === 'login') { state.session = null; storage.set('localSession', null); updateAccountUI(); modalViews.account(); }
        if (action === 'logout') {
          state.session = null;
          storage.set('localSession', null);
          updateAccountUI();
          closeModal();
          toast('已退出本机账户，药箱记录仍保留');
        }
      }));
      return;
    }
    const renderAuth = (mode = 'login') => {
      const register = mode === 'register';
      openModal(register ? '注册本机账户' : '登录银安药伴', `
        <p>${register ? '设置一个容易记住的称呼和密码。' : '欢迎回来。请输入这台设备上的本机账户。'}</p>
        <div class="auth-tabs" role="tablist" aria-label="账户操作">
          <button role="tab" aria-selected="${!register}" data-auth-mode="login">登录</button>
          <button role="tab" aria-selected="${register}" data-auth-mode="register">注册</button>
        </div>
        <form id="authForm" class="auth-form">
          <label>怎么称呼您<input name="nickname" autocomplete="username" placeholder="例如：李阿姨" minlength="2" maxlength="20" required></label>
          <label>密码<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="${register ? '至少 6 位' : '请输入密码'}" minlength="6" required></label>
          ${register ? '<label>再输入一次密码<input name="confirm" type="password" autocomplete="new-password" placeholder="再输入一次密码" minlength="6" required></label>' : ''}
          <p class="auth-error" id="authError" role="alert"></p>
          <button class="modal-action" type="submit">${register ? '注册并进入' : '登录'}</button>
        </form>
        <button class="guest-button" data-auth-mode="guest"><strong>免登录体验</strong><span>不上传照片，也能先学习怎么使用</span></button>
        <p class="help-copy">本机账户不是云端账号。忘记密码无法远程找回；清理浏览器数据会同时清除账户。</p>
      `, '简单安全 · 仅本机');
      $$('[data-auth-mode]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
        if (button.dataset.authMode === 'guest') {
          state.session = { nickname: '体验访客', guest: true };
          storage.set('localSession', state.session);
          updateAccountUI();
          modalViews.tutorial();
          return;
        }
        renderAuth(button.dataset.authMode);
      }));
      $('#authForm').addEventListener('submit', async event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const nickname = String(form.get('nickname') || '').trim();
        const password = String(form.get('password') || '');
        const confirm = String(form.get('confirm') || '');
        const error = $('#authError');
        const accounts = storage.get('localAccounts', {});
        try {
          if (register) {
            if (accounts[nickname]) { error.textContent = '这个称呼已经注册过了，请换一个或直接登录。'; return; }
            if (password !== confirm) { error.textContent = '两次输入的密码不一致。'; return; }
            const salt = passwordSalt();
            accounts[nickname] = { salt, hash: await passwordHash(password, salt) };
            if (!storage.set('localAccounts', accounts)) { error.textContent = '浏览器未允许保存本机账户。'; return; }
            state.session = { nickname, guest: false };
          } else {
            const account = accounts[nickname];
            if (!account || await passwordHash(password, account.salt) !== account.hash) { error.textContent = '称呼或密码不正确，请再试一次。'; return; }
            state.session = { nickname, guest: false };
          }
          storage.set('localSession', state.session);
          updateAccountUI();
          closeModal();
          toast(`${nickname}，${register ? '本机账户已创建' : '登录成功'}`);
        } catch (caught) {
          error.textContent = caught.message || '暂时无法创建本机账户，请使用免登录体验。';
        }
      });
    };
    renderAuth();
  },
  tutorial() {
    openModal('不上传，也能先体验', `
      <p class="tutorial-lead">不用注册，也不用上传照片。跟着下面五步，先熟悉银安药伴。</p>
      <ol class="tutorial-steps">
        <li><span>1</span><div><strong>先看示例，不当成自己的药</strong><p>首页降压药只是演示。页面会明确标注“不是我的药”。</p></div></li>
        <li><span>2</span><div><strong>把字调大，开启护眼模式</strong><p>右上角点 A＋＋，再点月亮。药品名称和每次用量都会变大。</p></div></li>
        <li><span>3</span><div><strong>点“听一听”，不用看小字</strong><p>浏览器会把当前药品的用法、注意事项读给您听。</p></div></li>
        <li><span>4</span><div><strong>练习记录和停用</strong><p>点“我已服药”练习打卡；在“我的药箱”可以停止或恢复一瓶药，信息不会删除。</p></div></li>
        <li><span>5</span><div><strong>需要时再添加自己的药</strong><p>可选拍照或相册。照片在本机浏览器识别，不会上传；首次识别需联网下载中文识别组件。</p></div></li>
      </ol>
      <div class="tutorial-privacy">
        <strong>哪些数据会留在这里？</strong>
        <p>账户、药箱、照片、服药记录和设置只保存在这台设备的浏览器中，不会自动发送给家人或服务器。</p>
        <p>点“联网核查说明书”时，会把药品名称交给搜索引擎检索；国家药监局查询会打开官方网站。家人查看目前是本地演示，不会真实发送消息。</p>
      </div>
      <button class="modal-action" id="startTrial">知道了，开始体验</button>
    `, '免登录教程');
    $('#startTrial').addEventListener('click', () => {
      if (!state.session) {
        state.session = { nickname: '体验访客', guest: true };
        storage.set('localSession', state.session);
        updateAccountUI();
      }
      closeModal();
      toast('已进入体验模式，首页示例不是您的药');
    });
  },
  cabinet() {
    const active = activeMedicines();
    const stopped = state.cabinet.filter(med => !med.active);
    const card = med => `
      <article class="cabinet-item ${med.id === state.currentMedId ? 'current' : ''}">
        <div class="cabinet-thumb">${medicineThumb(med)}</div>
        <div class="cabinet-item-copy"><strong>${escapeHtml(med.name)}</strong><small>${escapeHtml(med.spec || '规格未填写')} · ${escapeHtml(med.frequency)}</small><span class="cabinet-state ${med.active ? '' : 'stopped'}">${med.active ? '正在使用' : '已停用 · 信息保留'}</span></div>
        <div class="cabinet-item-actions"><button data-select-med="${med.id}">${med.id === state.currentMedId ? '正在查看' : '查看'}</button><button data-toggle-med="${med.id}">${med.active ? '停用' : '恢复'}</button></div>
      </article>`;
    openModal('我的药箱', `
      <p>正在吃的药和停用的药都会保留在这里，不会因为停用而删除。</p>
      <h3 class="modal-section-title">正在使用 · ${active.length}</h3>
      ${active.length ? active.map(card).join('') : '<div class="cabinet-empty">暂时没有正在使用的药</div>'}
      <h3 class="modal-section-title">已停用 · ${stopped.length}</h3>
      ${stopped.length ? stopped.map(card).join('') : '<div class="cabinet-empty">还没有停用的药</div>'}
      <button class="modal-action" data-open="upload">添加新的药盒</button>
    `, '个人药箱');
    $$('[data-select-med]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
      state.currentMedId = button.dataset.selectMed;
      storage.set('currentMedId', state.currentMedId);
      renderAll();
      closeModal();
    }));
    $$('[data-toggle-med]', $('#modalBody')).forEach(button => button.addEventListener('click', () => confirmToggleMedicine(button.dataset.toggleMed)));
    $('#modalBody [data-open="upload"]').addEventListener('click', () => modalViews.upload());
  },
  upload() {
    openModal('怎样添加药盒？', `
      <p>选一种方便的方式。系统会自动读药盒文字，再把大字结果交给您确认。</p>
      <div class="upload-choice-grid">
        <button class="upload-choice" data-upload-source="camera">${icons.camera}<strong>现在拍照</strong><span>对准药盒名称或说明书</span></button>
        <button class="upload-choice" data-upload-source="library">${icons.album}<strong>从相册选择</strong><span>选择已经拍好的照片</span></button>
      </div>
      <div class="privacy-note" style="margin-top:18px">${icons.shield}<span>照片只在这台设备中识别和保存，不会上传。第一次识别需要联网下载中文识别组件。</span></div>
    `, '添加药品');
    $$('[data-upload-source]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
      const input = button.dataset.uploadSource === 'camera' ? $('#cameraInput') : $('#libraryInput');
      input.click();
    }));
  },
  records() {
    const active = activeMedicines();
    const history = storage.get('record-history', []);
    openModal('我的服药记录', `
      <p>每一次按时服药，都是在好好照顾自己。</p>
      <h3 class="modal-section-title">今天</h3>
      <div class="record-day">
        ${active.length ? active.map(med => {
          const taken = takenRecord(med.id);
          return `<div class="record-item ${taken ? '' : 'pending'}"><div class="record-item-head"><strong>${escapeHtml(med.name)}</strong><span>${taken ? `已服 ${taken.time}` : '待服用'}</span></div><p>${escapeHtml(med.time)} · ${escapeHtml(med.doseAmount)}</p><button class="record-action" data-record-toggle="${med.id}">${taken ? '撤销记录' : '标记已服'}</button></div>`;
        }).join('') : '<div class="cabinet-empty">今天没有正在使用的药</div>'}
      </div>
      <h3 class="modal-section-title">最近记录</h3>
      <div class="record-day">${history.length ? history.map(item => `<div class="record-item"><div class="record-item-head"><strong>${escapeHtml(item.date)} · ${escapeHtml(item.time)}</strong><span>已按时服用</span></div><p>${escapeHtml(item.name)} · ${escapeHtml(item.dose)}</p></div>`).join('') : '<div class="cabinet-empty">还没有历史记录，今天的服药情况会显示在上方。</div>'}</div>
      <p class="help-copy">服药记录仅保存在当前设备，不会上传。</p>
    `, '服药记录');
    $$('[data-record-toggle]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
      toggleTaken(button.dataset.recordToggle);
      modalViews.records();
    }));
  },
  async family() {
    const active = activeMedicines();
    const takenCount = active.filter(med => takenRecord(med.id)).length;
    openModal('家人提醒', `
      <div class="family-summary">
        <div class="family-stat"><small>今日状态</small><strong>${active.length ? `${takenCount} / ${active.length} 已服` : '无在用药物'}</strong></div>
        <div class="family-stat"><small>正在使用的药</small><strong>${active.length} 种</strong></div>
      </div>
      <h3 class="modal-section-title">我的用药清单</h3>
      ${active.length ? active.map(med => `<div class="med-option selected"><span class="med-option-icon">${escapeHtml(med.name.slice(0, 1))}</span><span><strong>${escapeHtml(med.name)}</strong><small>${escapeHtml(med.frequency)} · ${escapeHtml(med.doseAmount)} · ${escapeHtml(med.time)}</small></span><span class="med-check">${takenRecord(med.id) ? '✓' : '·'}</span></div>`).join('') : '<div class="cabinet-empty">暂无正在使用的药物</div>'}
      <h3 class="modal-section-title">绑定的家人</h3>
      <div id="familyList"><div class="cabinet-empty">加载中…</div></div>
      <div class="suggest-box family-form">
        <label class="field-label">家人称呼 / 姓名</label>
        <input id="famName" class="search-input" type="text" placeholder="例如：女儿、儿子">
        <label class="field-label">手机号</label>
        <input id="famPhone" class="search-input" type="tel" maxlength="11" placeholder="11 位手机号">
        <label class="field-label">短信验证码</label>
        <div class="code-row">
          <input id="famCode" class="search-input" type="text" maxlength="6" inputmode="numeric" placeholder="6 位验证码">
          <button class="code-btn" id="famSendCode" type="button">获取验证码</button>
        </div>
        <label class="field-label">关系</label>
        <select id="famRelation" class="search-input"><option>子女</option><option>配偶</option><option>其他</option></select>
        <button class="modal-action" id="famSave">保存绑定</button>
      </div>
      <h3 class="modal-section-title">提醒发送记录</h3>
      <div id="familyLogs"><div class="cabinet-empty">加载中…</div></div>
      <div class="privacy-note" style="margin-top:16px">${icons.shield}<span>仅共享用药清单和服药状态，不读取位置、照片等隐私信息；老人到点未确认服药时，才会向已绑定家人发送漏服提醒。</span></div>
    `, '家人端预览');
    bindFamilyEvents();
    refreshFamilyContacts();
    refreshFamilyLogs();
  },
  interaction() {
    const ownMeds = activeMedicines().map(med => ({ id: med.id, name: med.name, spec: `${med.spec || '规格未填写'} · 我的药`, mark: med.name.slice(0, 1) }));
    const optionalMeds = [
      { id: 'ibuprofen', name: '布洛芬缓释胶囊', spec: '0.3g · 止痛药 · 演示添加', mark: '痛' },
      { id: 'metoprolol', name: '琥珀酸美托洛尔缓释片', spec: '47.5mg · 降压药 · 演示添加', mark: '心' }
    ];
    const meds = [...ownMeds, ...optionalMeds];
    const hasRisk = state.interactionMeds.includes('ibuprofen') && state.interactionMeds.some(id => ownMeds.some(med => med.id === id));
    openModal('用药冲突自查', `
      <p>把正在吃的药都选上，帮您看看有没有需要留意的地方。</p>
      <h3 class="modal-section-title">我的药物清单</h3>
      ${meds.map(med => `<button class="med-option ${state.interactionMeds.includes(med.id) ? 'selected' : ''}" data-med="${med.id}" aria-pressed="${state.interactionMeds.includes(med.id)}"><span class="med-option-icon">${escapeHtml(med.mark)}</span><span><strong>${escapeHtml(med.name)}</strong><small>${escapeHtml(med.spec)}</small></span><span class="med-check">${state.interactionMeds.includes(med.id) ? '✓' : '+'}</span></button>`).join('')}
      <div class="risk-result ${hasRisk ? 'warn' : 'safe'}">
        <strong>${hasRisk ? '!' : '✓'} ${hasRisk ? '发现 1 项潜在风险' : '暂未发现明显冲突'}</strong>
        <p>${hasRisk ? '布洛芬可能与部分慢性病药物相互影响，并增加肾脏负担。偶尔使用也建议先咨询医生或药师，不要自行长期同服。' : ownMeds.length > 1 ? '当前示例组合暂无典型配伍禁忌。仍需注意服药时间、剂量和个体差异。' : '目前只录入了 1 种药物。您可以添加其他常服的药，一起检查。'}</p>
      </div>
      <p class="help-copy">演示结果基于有限示例规则，不构成诊断或完整用药审核，请以医生、药师意见为准。</p>
      <button class="modal-action" id="doneInteraction">检查完成</button>
    `, '安全用药');
    $$('[data-med]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.med;
      state.interactionMeds = state.interactionMeds.includes(id) ? state.interactionMeds.filter(item => item !== id) : [...state.interactionMeds, id];
      storage.set('interactionMeds', state.interactionMeds);
      updateInteractionUI();
      modalViews.interaction();
    }));
    $('#doneInteraction').addEventListener('click', closeModal);
  },
  profile() {
    const current = state.profile;
    const row = key => `<button class="med-option ${current === key ? 'selected' : ''}" data-profile="${key}" aria-pressed="${current === key}"><span class="med-option-icon">${PROFILES[key].label.slice(0, 1)}</span><span><strong>${PROFILES[key].label}</strong><small>${PROFILES[key].hint}</small></span><span class="med-check">${current === key ? '✓' : '+'}</span></button>`;
    openModal('使用人群', `
      <p>选择使用本药伴的人群，界面提示会相应调整；选老年人时自动切换到大字体模式。</p>
      <h3 class="modal-section-title">我属于哪类人群</h3>
      ${Object.keys(PROFILES).map(row).join('')}
      <p class="help-copy">不同人群的具体用量、禁忌请以医生或药师意见为准。</p>
    `, '贴心适配');
    $$('[data-profile]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
      state.profile = button.dataset.profile;
      storage.set('profile', state.profile);
      if (state.profile === 'elder' && state.font !== 'xlarge') { state.font = 'xlarge'; storage.set('font', state.font); }
      applyPreferences();
      renderAll();
      modalViews.profile();
    }));
  },
  drugFood() {
    const c = computeDrugFood();
    const ids = { select: 'dfSelect', cat: 'dfCat', chips: 'dfChips', input: 'dfInput', add: 'dfAdd' };
    openModal('药食冲突', `
      <p>勾选您正在吃的药和今天打算吃的食物，帮您看看有没有需要避开的搭配；可从分类下拉选择，也可以手动输入新名称。</p>
      <h3 class="modal-section-title">我的药物</h3>
      ${c.meds.length ? c.meds.map(med => `<div class="med-option selected"><span class="med-option-icon">${escapeHtml(med.name.slice(0, 1))}</span><span><strong>${escapeHtml(med.name)}</strong><small>${escapeHtml(med.frequency)}</small></span></div>`).join('') : '<div class="cabinet-empty">药箱暂无在用药物</div>'}
      <h3 class="modal-section-title">今天接触的食物 / 饮品（已选 ${c.selectedFoods.length} 项）</h3>
      ${renderFoodPicker(c.selectedFoods, c.allOptions, ids)}
      <p class="help-copy">选好后点“查看冲突结果”，结果会单独弹出。</p>
      <button class="modal-action" id="dfCheck" type="button">查看冲突结果</button>
      <button class="modal-action secondary" id="doneDrugFood" type="button">检查完成</button>
    `, '安全搭配');
    const setFoods = arr => { state.drugFoodFoods = arr; storage.set('drugFoodFoods', arr); modalViews.drugFood(); };
    bindFoodPicker(ids, c.allOptions, {
      toggle: f => setFoods(state.drugFoodFoods.includes(f) ? state.drugFoodFoods.filter(x => x !== f) : [...state.drugFoodFoods, f]),
      remove: f => setFoods(state.drugFoodFoods.filter(x => x !== f)),
      add: v => {
        if (state.drugFoodFoods.includes(v)) { toast('该食物已在已选列表'); return; }
        setFoods([...state.drugFoodFoods, v]);
      }
    });
    $('#dfCheck').addEventListener('click', () => modalViews.drugFoodResult());
    $('#doneDrugFood').addEventListener('click', closeModal);
  },
  drugFoodResult() {
    const c = computeDrugFood();
    openModal('药食冲突结果', `
      <div class="risk-result ${c.risks.length ? 'warn' : 'safe'}">
        <strong>${c.risks.length ? `! 发现 ${c.risks.length} 项药食搭配需要留意` : '✓ 已比对的食物未发现典型药食冲突'}</strong>
        ${c.risks.map(r => `<p class="risk-line"><b>${escapeHtml(r.med)}</b> 不宜搭配 <b>${escapeHtml(r.food)}</b>：${escapeHtml(r.risk)}</p>`).join('')}
      </div>
      ${c.unknownFoods.length ? `<div class="unknown-box"><h3 class="modal-section-title">暂未收录的食物</h3><p class="risk-line unknown">${c.unknownFoods.map(escapeHtml).join('、')} 不在当前搭配库内，无法完成比对，可在下方提交给管理员补充。</p></div>` : ''}
      <div class="suggest-box">
        <button class="link-btn" id="dfSuggestToggle" type="button">搭配未收录？提交补充建议给管理员</button>
        <div id="dfSuggestForm" hidden>
          <label class="field-label">药品名称</label>
          <input id="dfItemA" class="search-input" type="text" value="${escapeHtml(c.defaultDrug)}" placeholder="药品名称">
          <label class="field-label">搭配食物 / 饮品</label>
          <input id="dfItemB" class="search-input" type="text" value="${escapeHtml(c.defaultFood)}" placeholder="食物 / 饮品">
          <label class="field-label">补充说明（选填）</label>
          <textarea id="dfNote" class="search-input" rows="2" placeholder="例如：听说这种药不能和某食物一起吃，想请管理员核实"></textarea>
          <button class="modal-action" id="dfSubmit" type="button">提交审核</button>
        </div>
      </div>
      <p class="help-copy">示例规则仅作科普参考，具体忌口请以医生、药师或药品说明书为准。</p>
      <button class="modal-action secondary" id="dfBack" type="button">返回重新选择</button>
      <button class="modal-action" id="doneDrugFoodResult" type="button">完成</button>
    `, '结果');
    const dfToggle = $('#dfSuggestToggle'), dfForm = $('#dfSuggestForm');
    if (dfToggle && dfForm) dfToggle.addEventListener('click', () => { dfForm.hidden = !dfForm.hidden; });
    const dfSubmit = $('#dfSubmit');
    if (dfSubmit) dfSubmit.addEventListener('click', async () => {
      const a = ($('#dfItemA').value || '').trim();
      const b = ($('#dfItemB').value || '').trim();
      const note = ($('#dfNote').value || '').trim();
      if (!a || !b) { toast('搭配双方都要填写'); return; }
      dfSubmit.disabled = true;
      const ok = await postSuggestion({ type: 'drug_food', item_a: a, item_b: b, note });
      dfSubmit.disabled = false;
      if (ok && dfForm) dfForm.hidden = true;
    });
    $('#dfBack').addEventListener('click', () => modalViews.drugFood());
    $('#doneDrugFoodResult').addEventListener('click', closeModal);
  },
  foodFood() {
    const c = computeFoodFood();
    const ids = { select: 'ffSelect', cat: 'ffCat', chips: 'ffChips', input: 'ffInput', add: 'ffAdd' };
    openModal('食食相克', `
      <p>勾选今天吃的两种或以上食物，对照传统说法看看有没有搭配禁忌；可从分类下拉选择，也可以手动输入新名称。</p>
      <h3 class="modal-section-title">今天吃的食物（已选 ${c.selected.length} 项）</h3>
      ${renderFoodPicker(c.selected, c.allOptions, ids)}
      <p class="help-copy">选好后点“查看相克结果”，结果会单独弹出。</p>
      <button class="modal-action" id="ffCheck" type="button">查看相克结果</button>
      <button class="modal-action secondary" id="doneFoodFood" type="button">检查完成</button>
    `, '食物搭配');
    const setFoods = arr => { state.foodFoods = arr; storage.set('foodFoods', arr); modalViews.foodFood(); };
    bindFoodPicker(ids, c.allOptions, {
      toggle: f => setFoods(state.foodFoods.includes(f) ? state.foodFoods.filter(x => x !== f) : [...state.foodFoods, f]),
      remove: f => setFoods(state.foodFoods.filter(x => x !== f)),
      add: v => {
        if (state.foodFoods.includes(v)) { toast('该食物已在已选列表'); return; }
        setFoods([...state.foodFoods, v]);
      }
    });
    $('#ffCheck').addEventListener('click', () => modalViews.foodFoodResult());
    $('#doneFoodFood').addEventListener('click', closeModal);
  },
  foodFoodResult() {
    const c = computeFoodFood();
    openModal('食食相克结果', `
      <div class="risk-result ${c.risks.length ? 'warn' : 'safe'}">
        <strong>${c.risks.length ? `! 发现 ${c.risks.length} 组传统搭配提醒` : '✓ 已比对的食物未查到传统相克说法'}</strong>
        ${c.risks.map(r => `<p class="risk-line"><b>${escapeHtml(r.a)}</b> × <b>${escapeHtml(r.b)}</b>：${escapeHtml(r.risk)}</p>`).join('')}
      </div>
      ${c.unknownFoods.length ? `<div class="unknown-box"><h3 class="modal-section-title">暂未收录的食物</h3><p class="risk-line unknown">${c.unknownFoods.map(escapeHtml).join('、')} 不在当前搭配库内，无法完成比对，可在下方提交给管理员补充。</p></div>` : ''}
      <div class="suggest-box">
        <button class="link-btn" id="ffSuggestToggle" type="button">搭配未收录？提交补充建议给管理员</button>
        <div id="ffSuggestForm" hidden>
          <label class="field-label">食物 1</label>
          <input id="ffItemA" class="search-input" type="text" value="${escapeHtml(c.defaultA)}" placeholder="食物名称">
          <label class="field-label">食物 2</label>
          <input id="ffItemB" class="search-input" type="text" value="${escapeHtml(c.defaultB)}" placeholder="食物名称">
          <label class="field-label">补充说明（选填）</label>
          <textarea id="ffNote" class="search-input" rows="2" placeholder="例如：听说这两种食物不宜一起吃，想请管理员核实"></textarea>
          <button class="modal-action" id="ffSubmit" type="button">提交审核</button>
        </div>
      </div>
      <p class="help-copy">食物相克多为传统民间说法，个体差异较大，不能替代医学判断；如有不适请及时就医。</p>
      <button class="modal-action secondary" id="ffBack" type="button">返回重新选择</button>
      <button class="modal-action" id="doneFoodFoodResult" type="button">完成</button>
    `, '结果');
    const ffToggle = $('#ffSuggestToggle'), ffForm = $('#ffSuggestForm');
    if (ffToggle && ffForm) ffToggle.addEventListener('click', () => { ffForm.hidden = !ffForm.hidden; });
    const ffSubmit = $('#ffSubmit');
    if (ffSubmit) ffSubmit.addEventListener('click', async () => {
      const a = ($('#ffItemA').value || '').trim();
      const b = ($('#ffItemB').value || '').trim();
      const note = ($('#ffNote').value || '').trim();
      if (!a || !b) { toast('搭配双方都要填写'); return; }
      ffSubmit.disabled = true;
      const ok = await postSuggestion({ type: 'food_food', item_a: a, item_b: b, note });
      ffSubmit.disabled = false;
      if (ok && ffForm) ffForm.hidden = true;
    });
    $('#ffBack').addEventListener('click', () => modalViews.foodFood());
    $('#doneFoodFoodResult').addEventListener('click', closeModal);
  },
  ask() {
    const med = currentMedicine();
    if (!med) { toast('请先添加一味药'); return; }
    const answers = {
      timing: ['这个药饭前还是饭后吃？', `${med.name}。${med.timing || '服用时间请按医生或药师交代。'}`],
      usage: ['这个药怎么吃、一次多少？', `${med.name}：${med.usage || med.doseAmount || '用法用量请按说明书或医嘱。'}`],
      frequency: ['一天吃几次？', `${med.name}的服用频次：${med.frequency || '请按医生或药师交代。'}`],
      combine: ['能和我的其他药一起吃吗？', '请不要自行叠加或停用药物。您可以打开“用药冲突自查”，把正在吃的药都选上；最终请让医生或药师核对。'],
      missed: ['忘了吃该怎么办？', med.missed || '忘服时不要自行加倍，请咨询医生或药师。'],
      sideeffect: ['吃药后不舒服怎么办？', `${med.caution || '请按说明书核对注意事项。'} 如果不适严重或持续，请及时就医。`]
    };
    openModal('语音问一问', `
      <div class="voice-input-area"><button class="mic-button" id="micButton" aria-label="开始语音提问">${icons.mic}</button><span><strong id="micTitle">点麦克风，直接问</strong><small id="micHint">也可以打字提问，或点下面的常见问题</small></span></div>
      <div class="search-row">
        <input id="askText" class="search-input" type="text" placeholder="例如：这个药饭前还是饭后吃？">
        <button class="search-add" id="askSend" type="button">提问</button>
      </div>
      <button class="question-button" data-question="timing"><span>这个药饭前还是饭后吃？</span><span>→</span></button>
      <button class="question-button" data-question="usage"><span>怎么吃、一次吃多少？</span><span>→</span></button>
      <button class="question-button" data-question="frequency"><span>一天吃几次？</span><span>→</span></button>
      <button class="question-button" data-question="combine"><span>能和我的其他药一起吃吗？</span><span>→</span></button>
      <button class="question-button" data-question="missed"><span>忘了吃该怎么办？</span><span>→</span></button>
      <button class="question-button" data-question="sideeffect"><span>吃药后不舒服怎么办？</span><span>→</span></button>
      <div id="answerContainer"></div>
      <p class="help-copy">回答基于当前药品说明书本地信息，不联网；仅作科普参考，紧急或严重不适请及时就医。</p>
    `, '不懂就问');
    const showAnswer = (question, answer) => {
      $('#answerContainer').innerHTML = `<div class="answer-box"><strong>${escapeHtml(question)}</strong><p>${escapeHtml(answer)}</p><button class="answer-speak" id="speakAnswer">${icons.speaker}听答案</button></div>`;
      $('#speakAnswer').addEventListener('click', () => speak(answer));
      speak(answer);
    };
    const askText = $('#askText');
    const askByText = () => {
      const text = (askText.value || '').trim();
      if (!text) { toast('请先输入问题'); return; }
      const r = answerByKeyword(text, med);
      showAnswer(`您问：${text}`, r.answer);
    };
    $('#askSend').addEventListener('click', askByText);
    askText.addEventListener('keydown', event => { if (event.key === 'Enter') askByText(); });
    $$('[data-question]', $('#modalBody')).forEach(button => button.addEventListener('click', () => {
      const [question, answer] = answers[button.dataset.question];
      showAnswer(question, answer);
    }));
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      $('#micHint').textContent = '当前浏览器不支持语音输入，请打字或点下方问题';
      $('#micButton').addEventListener('click', () => toast('当前浏览器不支持语音输入，请选择常见问题'));
      return;
    }
    let recognition;
    try { recognition = new SpeechRecognition(); } catch {
      $('#micHint').textContent = '语音输入暂不可用，请点下方问题';
      $('#micButton').addEventListener('click', () => toast('语音输入暂不可用，请选择常见问题'));
      return;
    }
    recognition.lang = 'zh-CN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      state.listening = true;
      $('#micButton').classList.add('listening');
      $('#micTitle').textContent = '正在听，请说…';
      $('#micHint').textContent = '例如：这个药饭前还是饭后吃？';
    };
    recognition.onend = () => {
      state.listening = false;
      $('#micButton').classList.remove('listening');
      $('#micTitle').textContent = '点麦克风，直接问';
      $('#micHint').textContent = '也可以打字提问，或点下面的常见问题';
    };
    recognition.onerror = () => toast('没有听清，请靠近麦克风再说一次');
    recognition.onresult = event => {
      const transcript = event.results[0][0].transcript;
      const r = answerByKeyword(transcript, med);
      showAnswer(`您问：${transcript}`, r.answer);
    };
    $('#micButton').addEventListener('click', () => {
      if (state.listening) recognition.stop();
      else { try { recognition.start(); } catch { toast('请稍后再试'); } }
    });
  },
  reminder() {
    const isElder = state.profile === 'elder';
    const intro = isElder
      ? '到时间后，银安药伴会在本机语音提醒您；若到点未确认服用，会同时向已绑定的家人发送漏服提醒。'
      : '到时间后，银安药伴会在这台设备上语音提醒您。';
    const note = isElder
      ? '本机提醒需要页面保持打开；漏服家人提醒在到点未确认时由后台触发，家人联系方式在“我的家人”中绑定。'
      : '这是本机提醒：只有页面保持打开时才会检查时间，不会向家人发送消息。';
    openModal('服药提醒', `
      <p>${intro}</p>
      <div class="time-field"><label for="reminderTime">每天提醒时间</label><input id="reminderTime" type="time" value="${state.reminder.time}"></div>
      <button class="med-option selected" id="modalReminderToggle" aria-pressed="${state.reminder.enabled}" style="margin-top:15px"><span class="med-option-icon">铃</span><span><strong>到点语音提醒</strong><small>${state.reminder.enabled ? '当前已开启' : '当前已关闭'}</small></span><span class="switch-track"><span></span></span></button>
      ${isElder ? `<div class="privacy-note" style="margin-top:16px">${icons.shield}<span>老人到点未确认服药时，会向已绑定家人推送漏服提醒。</span></div>` : ''}
      <div class="privacy-note" style="margin-top:16px">${icons.shield}<span>${note}</span></div>
      <button class="modal-action" id="saveReminder">保存设置</button>
    `, '不要忘记');
    $('#modalReminderToggle').addEventListener('click', event => {
      state.reminder.enabled = !state.reminder.enabled;
      const button = event.currentTarget;
      button.setAttribute('aria-pressed', String(state.reminder.enabled));
      button.querySelector('small').textContent = state.reminder.enabled ? '当前已开启' : '当前已关闭';
    });
    $('#saveReminder').addEventListener('click', () => {
      state.reminder.time = $('#reminderTime').value || '08:00';
      storage.set('reminder', state.reminder);
      updateReminderUI();
      closeModal();
      toast(`提醒已保存：每天 ${state.reminder.time}`);
      if (state.reminder.enabled && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    });
  }
};

function openModalViews(name) {
  if (!modalViews[name]) return;
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.open === name));
  modalViews[name]();
}
$$('[data-open]').forEach(button => button.addEventListener('click', () => openModalViews(button.dataset.open)));
$$('[data-nav="home"]').forEach(button => button.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); closeModal(); }));

function confirmToggleMedicine(id) {
  const med = state.cabinet.find(item => item.id === id);
  if (!med) return;
  if (!med.active) { toggleMedicine(id); return; }
  openModal('停止使用这瓶药？', `
    <div class="stop-medicine-summary"><div class="cabinet-thumb">${medicineThumb(med)}</div><div><strong>${escapeHtml(med.name)}</strong><p>停止后不再提醒服用，但药品信息和历史记录都会保留。</p></div></div>
    <div class="privacy-note" style="margin-top:18px">${icons.shield}<span>如果以后还需要服用，可以在“我的药箱”里随时恢复。</span></div>
    <button class="modal-action" id="confirmStop">确认停止使用</button>
    <button class="modal-action secondary" id="cancelStop">继续使用</button>
  `, '保留药品信息');
  $('#confirmStop').addEventListener('click', () => toggleMedicine(id));
  $('#cancelStop').addEventListener('click', () => modalViews.cabinet());
}

function toggleMedicine(id) {
  const med = state.cabinet.find(item => item.id === id);
  if (!med) return;
  med.active = !med.active;
  if (med.active && !state.interactionMeds.includes(id)) state.interactionMeds.push(id);
  if (!med.active) state.interactionMeds = state.interactionMeds.filter(item => item !== id);
  storage.set('interactionMeds', state.interactionMeds);
  saveCabinet();
  renderAll();
  closeModal();
  toast(med.active ? `已恢复：${med.name}` : `已停止使用，${med.name}的信息仍保留`);
}

function toggleTaken(id) {
  const med = state.cabinet.find(item => item.id === id);
  if (!med?.active) return;
  if (state.takenRecords[id]) {
    delete state.takenRecords[id];
    toast('已撤销这瓶药今天的服药记录');
  } else {
    const now = new Date();
    state.takenRecords[id] = { time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` };
    toast(`已记录：${med.name}今天已服用`);
    speak('已记录，今天已经按时服药。您真棒！');
  }
  saveTaken();
  renderAll();
}

function speak(text) {
  if (!('speechSynthesis' in window)) { toast('当前浏览器不支持语音朗读'); return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = .82;
  const voices = window.speechSynthesis.getVoices();
  const chineseVoice = voices.find(voice => voice.lang === 'zh-CN') || voices.find(voice => voice.lang.startsWith('zh'));
  if (chineseVoice) utterance.voice = chineseVoice;
  state.speaking = true;
  $('#listenButton').classList.add('speaking');
  $('#listenButton span').textContent = '正在朗读 · 点此停止';
  utterance.onend = utterance.onerror = () => {
    state.speaking = false;
    $('#listenButton').classList.remove('speaking');
    $('#listenButton span').textContent = '听一听用药说明';
  };
  window.speechSynthesis.speak(utterance);
}
function stopSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  state.speaking = false;
  const button = $('#listenButton');
  if (button) {
    button.classList.remove('speaking');
    button.querySelector('span').textContent = '听一听用药说明';
  }
}
function medicineSpeechText(med) {
  return `${med.name}。${med.spec ? `规格，${med.spec}。` : ''}${med.frequency}，每次${med.doseAmount}。${med.schedule}。${med.timing}。怎么吃：${med.usage}。要留意：${med.caution}。忘了吃：${med.missed}。以上信息请以医生或药师的意见为准。`;
}
$('#listenButton').addEventListener('click', () => {
  if (state.speaking) { stopSpeech(); return; }
  const med = currentMedicine();
  if (med) speak(medicineSpeechText(med));
});
$('#takeButton').addEventListener('click', () => { const med = currentMedicine(); if (med) toggleTaken(med.id); });
$('#stopMedicineButton').addEventListener('click', () => { const med = currentMedicine(); if (med) confirmToggleMedicine(med.id); });
$('#editMedicineButton').addEventListener('click', () => { const med = currentMedicine(); if (med) showMedicineForm(med.image, med); });
$('#reminderToggle').addEventListener('click', () => {
  state.reminder.enabled = !state.reminder.enabled;
  storage.set('reminder', state.reminder);
  updateReminderUI();
  toast(state.reminder.enabled ? `语音提醒已开启 · 每天 ${state.reminder.time}` : '语音提醒已关闭');
  if (state.reminder.enabled && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
});
$('#uploadButton').addEventListener('click', () => modalViews.upload());
$('#cameraInput').addEventListener('change', event => handleSelectedFile(event.target));
$('#libraryInput').addEventListener('change', event => handleSelectedFile(event.target));

async function handleSelectedFile(input) {
  const file = input.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('请选择药盒或说明书的照片'); input.value = ''; return; }
  const generation = ++ocrGeneration;
  try {
    toast('正在读取照片…');
    const image = await resizeImage(file);
    const ocrImage = await resizeImage(file, 2200, .92);
    if (generation !== ocrGeneration) return;
    showOcrProgress(ocrImage);
    const recognized = await recognizeMedicineImage(ocrImage, generation);
    if (generation !== ocrGeneration) return;
    showMedicineForm(image, null, recognized.parsed);
  } catch (error) {
    if (generation !== ocrGeneration) return;
    const image = await resizeImage(file).catch(() => '');
    if (generation !== ocrGeneration) return;
    showMedicineForm(image, null, { error: error.message === '图片读取失败' ? '照片读取失败，请重新拍照或从相册选择。' : '自动识别暂时失败。可能是网络或照片不清楚，您可以重试，也可以先手动填写。', medicine: { name: '', category: '其他药品', frequency: '按医嘱服用', doseAmount: '按医嘱', time: '08:00', schedule: '按医嘱服用' }, lookupStatus: '自动识别未完成' });
  } finally {
    input.value = '';
  }
}

function ensureOcrEngine() {
  if (window.Tesseract) return Promise.resolve();
  if (ocrEnginePromise) return ocrEnginePromise;
  ocrEnginePromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => { ocrEnginePromise = null; reject(new Error('识别组件加载失败')); };
    document.head.appendChild(script);
  });
  return ocrEnginePromise;
}

function showOcrProgress(image) {
  openModal('正在自动读取药盒', `
    <div class="ocr-progress">
      <img src="${image}" alt="正在识别的药盒照片">
      <div class="ocr-progress-copy"><span class="spinner" aria-hidden="true"></span><strong id="ocrStatus">正在准备中文识别组件…</strong><small>照片只在这台设备中处理，不会上传。</small><progress id="ocrProgress" max="100" value="0">0%</progress></div>
    </div>
    <p class="help-copy">请尽量让药盒名称或说明书文字保持清楚、平整。识别完成后，您只需确认，不需要重新抄写。</p>
  `, '图片文字识别', true);
  modal.dataset.ocr = 'true';
}

function updateOcrProgress(message) {
  const status = $('#ocrStatus');
  const progress = $('#ocrProgress');
  if (!status || !progress) return;
  const labels = {
    'loading tesseract core': '正在准备识别引擎…',
    'initializing tesseract': '正在启动中文识别…',
    'loading language traineddata': '正在加载中文文字库…',
    'initializing api': '正在准备读取照片…',
    'recognizing text': '正在识别药盒和说明书文字…'
  };
  status.textContent = labels[message.status] || '正在识别药盒文字…';
  if (Number.isFinite(message.progress)) progress.value = Math.round(message.progress * 100);
}

function loadOcrImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function scoreOcrCrop(image, crop) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 120;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let edge = 0;
  for (let y = 1; y < canvas.height - 1; y++) {
    for (let x = 1; x < canvas.width - 1; x++) {
      const index = (y * canvas.width + x) * 4;
      const luminance = (data[index] + data[index + 1] + data[index + 2]) / 3;
      const right = (data[index + 4] + data[index + 5] + data[index + 6]) / 3;
      const down = (data[index + canvas.width * 4] + data[index + canvas.width * 4 + 1] + data[index + canvas.width * 4 + 2]) / 3;
      if (luminance > 35 && luminance < 245) edge += Math.abs(luminance - right) + Math.abs(luminance - down);
    }
  }
  return edge / (canvas.width * canvas.height);
}

function buildOcrCrops(image) {
  const { width, height } = image;
  const crops = [{ x: 0, y: 0, w: width, h: height, label: '整张照片增强' }];
  const addGrid = (widthRatio, heightRatio, xSteps, ySteps, label, limit) => {
    const cropWidth = Math.round(width * widthRatio);
    const cropHeight = Math.round(height * heightRatio);
    const local = [];
    for (let yStep = 0; yStep < ySteps; yStep++) {
      for (let xStep = 0; xStep < xSteps; xStep++) {
        const crop = { x: Math.round((width - cropWidth) * xStep / (xSteps - 1)), y: Math.round((height - cropHeight) * yStep / (ySteps - 1)), w: cropWidth, h: cropHeight, label };
        local.push({ ...crop, score: scoreOcrCrop(image, crop) });
      }
    }
    local.sort((a, b) => b.score - a.score);
    crops.push(...local.slice(0, limit).map(({ score, ...crop }) => crop));
  };
  addGrid(.3, .34, 5, 5, '小字区域放大', 3);
  addGrid(.46, .52, 4, 4, '说明书局部放大', 4);
  return crops;
}

function estimateTextSkew(image, crop) {
  const width = 320;
  const height = Math.max(80, Math.round(crop.h * width / crop.w));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  let bestAngle = 0;
  let bestVariance = -1;
  for (let angle = -8; angle <= 8; angle += 1) {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.save();
    context.translate(width / 2, height / 2);
    context.rotate(angle * Math.PI / 180);
    context.drawImage(image, crop.x, crop.y, crop.w, crop.h, -width / 2, -height / 2, width, height);
    context.restore();
    const { data } = context.getImageData(0, 0, width, height);
    const rows = Array(height).fill(0);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        const luminance = .299 * data[index] + .587 * data[index + 1] + .114 * data[index + 2];
        if (luminance < 175) rows[y]++;
      }
    }
    const mean = rows.reduce((sum, value) => sum + value, 0) / height;
    const variance = rows.reduce((sum, value) => sum + (value - mean) ** 2, 0) / height;
    if (variance > bestVariance) {
      bestVariance = variance;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

function preprocessOcrCrop(image, crop, threshold = 0, correctSkew = true) {
  const maxSide = Math.max(crop.w, crop.h);
  const scale = Math.max(1.2, Math.min(3, 2000 / maxSide));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(crop.w * scale);
  canvas.height = Math.round(crop.h * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const skew = correctSkew && scoreOcrCrop(image, crop) > 12 ? estimateTextSkew(image, crop) : 0;
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(skew * Math.PI / 180);
  context.scale(scale, scale);
  context.filter = threshold ? 'grayscale(1) contrast(2.1) brightness(1.1)' : 'grayscale(1) contrast(1.65) brightness(1.08)';
  context.drawImage(image, crop.x, crop.y, crop.w, crop.h, -crop.w / 2, -crop.h / 2, crop.w, crop.h);
  context.restore();
  if (threshold) {
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < imageData.data.length; index += 4) {
      const value = .299 * imageData.data[index] + .587 * imageData.data[index + 1] + .114 * imageData.data[index + 2];
      const sharp = value > threshold ? 255 : 0;
      imageData.data[index] = imageData.data[index + 1] = imageData.data[index + 2] = sharp;
    }
    context.putImageData(imageData, 0, 0);
  }
  return canvas.toDataURL('image/png');
}

function ocrResultScore(parsed) {
  const medicine = parsed.medicine || {};
  return (medicine.name ? 2 : 0) + (medicine.usage ? 3 : 0) + (medicine.caution ? 2 : 0) + (medicine.spec ? 1 : 0) + (parsed.suggestion ? 1 : 0);
}

async function recognizeMedicineImage(image, generation) {
  await ensureOcrEngine();
  if (generation !== ocrGeneration) throw new Error('已取消识别');
  const sourceImage = await loadOcrImage(image);
  const crops = buildOcrCrops(sourceImage);
  let best = null;
  let passes = 0;
  const deskewedImages = new Map();
  const getDeskewedImage = skew => {
    if (!skew) return sourceImage;
    if (deskewedImages.has(skew)) return deskewedImages.get(skew);
    const canvas = document.createElement('canvas');
    canvas.width = sourceImage.width;
    canvas.height = sourceImage.height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(skew * Math.PI / 180);
    context.drawImage(sourceImage, -canvas.width / 2, -canvas.height / 2);
    const corrected = canvas;
    deskewedImages.set(skew, corrected);
    return corrected;
  };
  const runPass = async (crop, index, threshold = 0, psm = 6) => {
    if (generation !== ocrGeneration) throw new Error('已取消识别');
    passes++;
    const status = $('#ocrStatus');
    if (status) status.textContent = `第 ${index} 次核对：${crop.label}${threshold ? '（高对比）' : ''}…`;
    const skew = scoreOcrCrop(sourceImage, crop) > 12 ? estimateTextSkew(sourceImage, crop) : 0;
    const passImage = getDeskewedImage(skew);
    const variant = preprocessOcrCrop(passImage, crop, threshold, false);
    const result = await Tesseract.recognize(variant, 'chi_sim+eng', {
      workerPath: 'https://unpkg.com/tesseract.js@5.1.1/dist/worker.min.js',
      corePath: 'https://unpkg.com/tesseract.js-core@5.1.0',
      langPath: 'https://tessdata.projectnaptha.com/4.0.0',
      tessedit_pageseg_mode: psm,
      preserve_interword_spaces: 1,
      logger: message => {
        if (generation === ocrGeneration && Number.isFinite(message.progress)) {
          const progress = $('#ocrProgress');
          if (progress) progress.value = Math.round(Math.min(96, 8 + index * 13 + message.progress * 12));
        }
      }
    });
    const text = String(result.data.text || '').trim();
    const parsed = parseMedicineLabel(text);
    if (!best || ocrResultScore(parsed) >= ocrResultScore(best.parsed)) best = { text, parsed, confidence: result.data.confidence };
    return parsed;
  };
  for (let index = 0; index < crops.length; index++) {
    const parsed = await runPass(crops[index], index + 1);
    if (ocrResultScore(parsed) >= 7) break;
  }
  if (best && ocrResultScore(best.parsed) < 7 && crops.length > 1) {
    await runPass(crops[1], crops.length + 1, 168, 11);
  }
  if (generation !== ocrGeneration) throw new Error('已取消识别');
  if (!best) throw new Error('没有识别到文字');
  return { ...best, passes };
}

const sectionLabels = ['药品名称', '通用名称', '商品名称', '成份', '成分', '性状', '适应症', '功能主治', '规格', '用法用量', '不良反应', '禁忌', '注意事项', '药代动力学', '贮藏', '包装', '有效期', '生产企业', '批准文号'];
function extractLabeledSection(text, labels) {
  const normalized = text.replace(/\r/g, '').replace(/[ \t]+/g, '');
  const sections = new Map();
  for (const match of normalized.matchAll(/[【\[]([^】\]]{1,20})[】\]]\s*([\s\S]*?)(?=[【\[]([^】\]]{1,20})[】\]]|$)/g)) {
    sections.set(match[1].trim(), match[2].replace(/[|丨]/g, ' ').replace(/\s+/g, ' ').trim());
  }
  for (const label of labels) {
    const section = [...sections.entries()].find(([key]) => key.includes(label));
    if (section?.[1]) return section[1].slice(0, 500);
  }
  const labelPattern = sectionLabels.map(label => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|\\n)\\s*[【\\[]?\\s*${escaped}\\s*[】\\]]?\\s*[:：]?\\s*([\\s\\S]*?)(?=(?:\\n)\\s*[【\\[]?\\s*(?:${labelPattern})\\s*[】\\]]?\\s*[:：]?|$)`, 'i');
    const value = normalized.match(regex)?.[1]?.replace(/[|丨]/g, ' ').replace(/\s+/g, ' ').trim();
    if (value) return value.slice(0, 500);
  }
  return '';
}

function normalizeMedicineName(name) {
  return String(name || '').replace(/[\s【】\[\]()（）:：]/g, '').replace(/(?:说明书|药品名称|通用名称|商品名称)$/g, '');
}

function editDistance(left, right) {
  const a = [...left];
  const b = [...right];
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = old;
    }
  }
  return row[b.length];
}

function suggestMedicineName(name) {
  const candidate = normalizeMedicineName(name);
  if (candidate.length < 4) return null;
  let best = null;
  for (const medicine of medicineKnowledge) {
    const target = normalizeMedicineName(medicine.name);
    const distance = editDistance(candidate, target);
    const ratio = distance / Math.max(candidate.length, target.length);
    const sharedEnd = candidate.slice(-2) === target.slice(-2) ? 1 : 0;
    const score = ratio * 10 - sharedEnd - (distance === 1 ? .5 : 0);
    if (distance <= (candidate.length <= 4 ? 2 : 3) && ratio <= .5 && (!best || score < best.score)) best = { name: medicine.name, distance, score };
  }
  return best;
}

function detectDrugName(text) {
  const compact = text.replace(/\s/g, '');
  const known = medicineKnowledge.find(med => compact.includes(med.name.replace(/\s/g, '')));
  if (known) return known.name;
  const labeled = extractLabeledSection(text, ['药品名称', '通用名称', '商品名称']);
  const candidates = [labeled, ...text.split('\n')];
  for (const candidate of candidates) {
    const line = candidate.replace(/\s+/g, '').replace(/^[|丨]+/, '').replace(/(?:药品|通用|商品)名称[:：]?/g, '').replace(/说明书$/g, '');
    if (!line || line.length > 28 || /用法|用量|注意|禁忌|不良|规格|批准|生产|企业|地址|电话|条形码|功能|主治|成份|成分|性状|贮藏|包装|有效期|国药|OT[Cc]/.test(line)) continue;
    const match = line.match(/([\u4e00-\u9fa5A-Za-z0-9]{2,22}(?:片|胶囊|膏|丸|颗粒|口服液|软膏|贴剂|滴丸|散|酊|水|凝胶|喷雾剂))/);
    if (match) return match[1];
  }
  return '';
}

function parseMedicineLabel(text) {
  const name = detectDrugName(text);
  const knowledge = medicineKnowledge.find(med => med.name === name);
  const suggestion = knowledge ? null : suggestMedicineName(name);
  const usage = extractLabeledSection(text, ['用法用量']) || knowledge?.usage || '';
  const caution = extractLabeledSection(text, ['注意事项']) || knowledge?.caution || '';
  const spec = extractLabeledSection(text, ['规格']) || knowledge?.spec || '';
  const frequencyMatch = usage.match(/(?:每日|每天|一日|1日)\s*(\d+)\s*(?:[-~～至]\s*(\d+))?\s*次/);
  const doseMatch = usage.match(/(?:一次|每次)\s*([^，,。；;]{1,24}?)(?=[，,。；;]|(?:每日|每天|一日|1日)|$)/);
  const doseMg = spec.match(/\d+(?:\.\d+)?\s*(?:mg|毫克|g|克)/i)?.[0] || knowledge?.doseMg || '';
  const frequency = frequencyMatch ? `每天 ${frequencyMatch[1]}${frequencyMatch[2] ? `～${frequencyMatch[2]}` : ''} 次` : knowledge?.frequency || '按医嘱服用';
  const doseAmount = doseMatch?.[1]?.trim() || knowledge?.doseAmount || '按医嘱';
  const timing = /饭前/.test(usage) ? '请按说明书标注的饭前时间服用。' : /饭后/.test(usage) ? '请按说明书标注的饭后时间服用。' : /饭前饭后|餐前餐后/.test(usage) ? '饭前饭后均可，请保持规律。' : knowledge?.timing || '';
  const source = knowledge ? '内置同名药品资料 + 照片文字' : '照片文字识别';
  const lookupStatus = knowledge ? '已严格匹配同名药品资料' : suggestion ? `药名可能有误，请确认是否为“${suggestion.name}”` : name ? '未找到同名内置资料，请联网核查原说明书' : '药名识别不完整，请核对';
  return { text, suggestion, medicine: { name, category: knowledge?.category || '其他药品', spec, frequency, doseAmount, doseMg, time: knowledge?.time || '08:00', schedule: knowledge?.schedule || '按说明书或医嘱服用', timing, usage, caution, missed: knowledge?.missed || '忘服时不要自行加倍，请咨询医生或药师。' }, source, lookupStatus, error: name ? '' : '没有读清药名。请把药盒名称拍清楚后重试，或在大字框中修改。' };
}

function resizeImage(file, maxSide = 1200, quality = .78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function showMedicineForm(image, existing = null, recognized = null) {
  const med = recognized?.medicine || existing || {};
  let lookupName = med.name || '';
  let pendingSuggestion = recognized?.suggestion || null;
  const searchUrl = name => `https://www.baidu.com/s?wd=${encodeURIComponent(`${name} 说明书 用法用量`)}`;
  const statusText = recognized?.lookupStatus || '这是已保存的信息，您可以核对或修改';
  const statusClass = recognized?.error ? 'needs-check' : recognized ? 'recognized' : '';
  const preview = image ? `<img class="upload-preview-image" src="${image}" alt="刚上传的药盒照片"><p>照片只保存在本机。</p>` : '<div class="upload-preview-placeholder">未读取到照片</div>';
  openModal(existing ? '核对药品信息' : recognized?.error ? '识别结果需要您核对' : '已自动识别，请确认', `
    <div class="upload-form-layout">
      <div class="upload-preview-column">${preview}</div>
      <form id="medicineForm" class="medicine-form">
        <div class="recognition-status ${statusClass}"><strong>${recognized?.error ? '请先核对药名' : '✓ 药盒文字已读出'}</strong><span id="recognitionStatusText">${escapeHtml(statusText)}</span></div>
        ${pendingSuggestion ? `<div class="name-suggestion" role="alert"><strong>药名可能有误</strong><p>您拍的是不是“${escapeHtml(pendingSuggestion.name)}”？</p><button class="modal-action" type="button" id="confirmSuggestion">是，这就是我的药</button><small>需要您点一下确认，我们才会使用同名药品资料。</small></div>` : ''}
        ${recognized?.error ? `<p class="form-error">${escapeHtml(recognized.error)}</p>` : ''}
        <label class="large-field">药品名称<input name="name" value="${escapeHtml(med.name || '')}" placeholder="请输入药盒上的药品名称" required maxlength="60"></label>
        <div class="recognized-summary" aria-label="自动识别的用药信息">
          <div><span>服用频率</span><strong>${escapeHtml(med.frequency || '请核对说明书')}</strong></div>
          <div><span>每次用量</span><strong>${escapeHtml(med.doseAmount || '请核对说明书')}</strong></div>
          <div class="wide"><span>怎么吃</span><strong>${escapeHtml(med.usage || '没有完整读出，请核对原说明书')}</strong></div>
          <div class="wide"><span>要留意</span><strong>${escapeHtml(med.caution || '没有完整读出，请核对原说明书')}</strong></div>
        </div>
        ${recognized && lookupName ? `<div class="lookup-box" id="lookupBox"><strong>药品说明核查</strong><p>内置资料只按完全相同药名匹配，不会用相似药代替。您可以打开原说明书来源继续核查。</p><div class="lookup-links" id="lookupLinks"><a href="${searchUrl(lookupName)}" target="_blank" rel="noopener noreferrer">联网检索“${escapeHtml(lookupName)}”说明书</a><a href="https://www.nmpa.gov.cn/datasearch/home-index.html#category=yp" target="_blank" rel="noopener noreferrer">国家药监局数据查询</a></div></div>` : ''}
        <details class="advanced-edit" ${existing ? 'open' : ''}><summary>需要修改用法或注意事项？</summary>
          <div class="advanced-fields">
            <div class="form-row"><label>药品类别 <input name="category" value="${escapeHtml(med.category || '')}" maxlength="30"></label><label>规格 <input name="spec" value="${escapeHtml(med.spec || '')}" maxlength="50"></label></div>
            <div class="form-row"><label>服用频率 <input name="frequency" value="${escapeHtml(med.frequency || '按医嘱服用')}" maxlength="30"></label><label>每次用量 <input name="doseAmount" value="${escapeHtml(med.doseAmount || '按医嘱')}" maxlength="30"></label></div>
            <div class="form-row"><label>常用提醒时间 <input name="time" type="time" value="${escapeHtml(med.time || '08:00')}"></label><label>单次剂量（选填） <input name="doseMg" value="${escapeHtml(med.doseMg || '')}" maxlength="30"></label></div>
            <label>服用方式 <input name="schedule" value="${escapeHtml(med.schedule || '')}" maxlength="50"></label>
            <label>饭前饭后 / 服用时间说明 <textarea name="timing" rows="2" maxlength="160">${escapeHtml(med.timing || '')}</textarea></label>
            <label>怎么吃 <textarea name="usage" rows="3" maxlength="500">${escapeHtml(med.usage || '')}</textarea></label>
            <label>要留意 <textarea name="caution" rows="3" maxlength="500">${escapeHtml(med.caution || '')}</textarea></label>
            <label>忘了吃怎么办 <textarea name="missed" rows="2" maxlength="240">${escapeHtml(med.missed || '')}</textarea></label>
          </div>
        </details>
        <div class="privacy-note">${icons.shield}<span>识别结果仅供核对。若药名、用法或注意事项没有读清，请不要直接确认，请咨询医生或药师。</span></div>
        <button class="modal-action confirm-medicine" type="submit">${existing ? '保存修改' : '确认无误，保存到药箱'}</button>
        ${!existing ? '<button class="modal-action secondary" type="button" id="retryUpload">重新拍照或选照片</button>' : ''}
      </form>
    </div>
  `, existing ? '我的药品' : '添加药品', true);
  const form = $('#medicineForm');
  const nameInput = form.elements.name;
  const applyVerifiedMedicine = (name, confirmedSuggestion = false) => {
    const verified = medicineKnowledge.find(item => item.name === name);
    lookupName = name;
    nameInput.value = name;
    if (verified) {
      const data = verified;
      Object.entries(data).forEach(([key, value]) => {
        if (form.elements[key]) form.elements[key].value = value || '';
      });
      form.querySelector('[aria-label="自动识别的用药信息"] > div:nth-child(1) strong').textContent = data.frequency;
      form.querySelector('[aria-label="自动识别的用药信息"] > div:nth-child(2) strong').textContent = data.doseAmount;
      form.querySelector('[aria-label="自动识别的用药信息"] > div:nth-child(3) strong').textContent = data.usage;
      form.querySelector('[aria-label="自动识别的用药信息"] > div:nth-child(4) strong').textContent = data.caution;
      if (recognized) {
        recognized.medicine = { ...recognized.medicine, ...data, name };
        recognized.source = '已确认的同名药品资料 + 照片文字';
        recognized.lookupStatus = '药名已确认，已按完全相同名称补全药品资料';
        recognized.error = '';
      }
      pendingSuggestion = null;
      $('.name-suggestion')?.remove();
      const status = $('#recognitionStatusText');
      status.textContent = '已确认同名药，用法和注意事项已补全，请再核对一次';
      status.parentElement.classList.remove('needs-check');
      status.parentElement.classList.add('recognized');
      const sourceLink = verified.sourceUrl ? `<a href="${verified.sourceUrl}" target="_blank" rel="noopener noreferrer">查看已收录的说明书来源</a>` : '';
      const links = $('#lookupLinks');
      if (links) links.innerHTML = `<a href="${searchUrl(name)}" target="_blank" rel="noopener noreferrer">联网检索“${escapeHtml(name)}”说明书</a>${sourceLink}<a href="https://www.nmpa.gov.cn/datasearch/home-index.html#category=yp" target="_blank" rel="noopener noreferrer">国家药监局数据查询</a>`;
    } else if (confirmedSuggestion) {
      return;
    } else if (lookupName !== med.name) {
      pendingSuggestion = null;
      $('.name-suggestion')?.remove();
      const status = $('#recognitionStatusText');
      status.textContent = name ? '药名已由您修改，请核对用法和注意事项' : '请填写药盒上的药品名称';
      status.parentElement.classList.add('needs-check');
      const links = $('#lookupLinks');
      if (links) links.innerHTML = `<a href="${searchUrl(name)}" target="_blank" rel="noopener noreferrer">联网检索“${escapeHtml(name)}”说明书</a><a href="https://www.nmpa.gov.cn/datasearch/home-index.html#category=yp" target="_blank" rel="noopener noreferrer">国家药监局数据查询</a>`;
    }
  };
  $('#confirmSuggestion')?.addEventListener('click', () => applyVerifiedMedicine(pendingSuggestion.name, true));
  nameInput.addEventListener('input', () => applyVerifiedMedicine(nameInput.value.trim()));
  $('#medicineForm').addEventListener('submit', event => {
    event.preventDefault();
    if (pendingSuggestion && nameInput.value.trim() !== pendingSuggestion.name) {
      nameInput.focus();
      toast('请先确认或改正药名，再保存到药箱');
      return;
    }
    const form = new FormData(event.currentTarget);
    const value = name => String(form.get(name) || '').trim();
    const medicine = {
      id: existing?.id || `med-${Date.now()}`,
      name: value('name'),
      category: value('category') || '其他药品',
      spec: value('spec'),
      frequency: value('frequency') || '按医嘱服用',
      doseAmount: value('doseAmount') || '按医嘱',
      doseMg: value('doseMg'),
      time: value('time') || '08:00',
      schedule: value('schedule') || '按医嘱服用',
      timing: value('timing'),
      usage: value('usage'),
      caution: value('caution'),
      missed: value('missed'),
      active: existing?.active ?? true,
      isSample: existing?.isSample ?? false,
      image,
      source: recognized?.source || existing?.source || '手动核对',
      lookupStatus: recognized?.lookupStatus || existing?.lookupStatus || ''
    };
    if (existing) state.cabinet = state.cabinet.map(item => item.id === existing.id ? medicine : item);
    else state.cabinet.push(medicine);
    state.currentMedId = medicine.id;
    if (medicine.active && !state.interactionMeds.includes(medicine.id)) state.interactionMeds.push(medicine.id);
    storage.set('interactionMeds', state.interactionMeds);
    saveCabinet();
    renderAll();
    closeModal();
    toast(existing ? '药品信息已更新' : '已保存到我的药箱，并切换到这瓶药');
  });
  $('#retryUpload')?.addEventListener('click', () => modalViews.upload());
}

$('#shareButton').addEventListener('click', async () => {
  const med = currentMedicine();
  if (!med) return;
  const card = `银安药伴 · 用药卡\n\n药品：${med.name}\n规格：${med.spec || '未填写'}\n用法：${med.frequency}，每次${med.doseAmount}。${med.schedule}。${med.timing}\n注意：${med.caution}\n提醒：${med.active ? '正在使用' : '已停用，信息保留'}。请以医生或药师意见为准。`;
  if (navigator.share) {
    try { await navigator.share({ title: '银安药伴 · 用药卡', text: card }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  const blob = new Blob([card], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '银安药伴-用药卡.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('用药卡已保存，可打印给家人看');
});

$$('[data-font]').forEach(button => button.addEventListener('click', () => {
  state.font = button.dataset.font;
  storage.set('font', state.font);
  applyPreferences();
  toast(state.font === 'standard' ? '已切换为标准字体' : state.font === 'large' ? '已切换为大字体' : '已切换为特大字体');
}));
$('#themeToggle').addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  storage.set('theme', state.theme);
  applyPreferences();
  toast(state.theme === 'dark' ? '已开启深色护眼模式' : '已恢复明亮模式');
});

function updateDate() {
  const now = new Date();
  const week = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][now.getDay()];
  $('.eyebrow').textContent = `今天是 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${week}`;
  const hour = now.getHours();
  $('#welcome-title').textContent = `您好，${hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'}`;
}
function checkReminder() {
  if (!state.reminder.enabled) return;
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const key = `reminded-${todayKey}`;
  const due = activeMedicines().filter(med => !takenRecord(med.id) && (med.time === time || state.reminder.time === time));
  if (due.length && !storage.get(key, false)) {
    storage.set(key, true);
    const names = due.map(med => `${med.name} ${med.doseAmount}`).join('、');
    toast(`该吃药了：${names}`);
    speak(`该吃药了。${due.map(med => `${med.name}，${med.doseAmount}`).join('。')}`);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('银安药伴提醒', { body: '有药物到服用时间了' });
    // 老人到点未确认服用，通知已绑定家人；成人仅做本机提醒
    if (state.profile === 'elder') notifyMissedFamily(due, time);
  }
}

async function notifyMissedFamily(due, medTime) {
  try {
    const res = await fetch('/api/reminder/notify-missed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drug: due.map(m => m.name).join('、'), time: medTime })
    });
    const data = await res.json();
    if (data.ok && data.sent > 0) toast(data.message || '已向家人发送漏服提醒');
  } catch (error) {
    // 网络异常不影响本机提醒
  }
}

applyPreferences();
renderAll();
updateDate();
checkReminder();
loadKnowledge().then(() => renderAll());
setInterval(checkReminder, 15000);
window.addEventListener('beforeunload', stopSpeech);
function bindFamilyEvents() {
  const save = $('#famSave');
  if (!save) return;
  const sendCodeBtn = $('#famSendCode');
  let codeTimer = null, countdown = 0;

  const startCountdown = () => {
    countdown = 60;
    if (sendCodeBtn) sendCodeBtn.disabled = true;
    codeTimer = setInterval(() => {
      countdown -= 1;
      if (sendCodeBtn) sendCodeBtn.textContent = `重新发送(${countdown}s)`;
      if (countdown <= 0) {
        clearInterval(codeTimer);
        if (sendCodeBtn) { sendCodeBtn.disabled = false; sendCodeBtn.textContent = '获取验证码'; }
      }
    }, 1000);
  };

  if (sendCodeBtn) sendCodeBtn.addEventListener('click', async () => {
    const phone = ($('#famPhone').value || '').trim();
    if (!/^1\d{10}$/.test(phone)) { toast('请先填写正确的 11 位手机号', 'error'); return; }
    sendCodeBtn.disabled = true;
    try {
      const res = await fetch('/api/family/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      const data = await res.json();
      if (data.ok) {
        toast(data.demoCode ? `演示验证码：${data.demoCode}（5 分钟内有效）` : data.message);
        startCountdown();
      } else {
        toast(data.message || '验证码发送失败', 'error');
        sendCodeBtn.disabled = false;
      }
    } catch (error) {
      toast('网络异常，验证码发送失败', 'error');
      sendCodeBtn.disabled = false;
    }
  });

  save.addEventListener('click', async () => {
    const name = ($('#famName').value || '').trim();
    const phone = ($('#famPhone').value || '').trim();
    const relation = $('#famRelation').value;
    const code = ($('#famCode').value || '').trim();
    if (!name) { toast('请填写家人称呼或姓名', 'error'); return; }
    if (!/^1\d{10}$/.test(phone)) { toast('请填写正确的 11 位手机号', 'error'); return; }
    if (!code) { toast('请先获取并填写短信验证码', 'error'); return; }
    save.disabled = true;
    try {
      const res = await fetch('/api/family', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, relation, code })
      });
      const data = await res.json();
      toast(data.message || (data.ok ? '已保存' : '保存失败'), data.ok ? 'success' : 'error');
      if (data.ok) { $('#famName').value = ''; $('#famPhone').value = ''; $('#famCode').value = ''; refreshFamilyContacts(); }
    } catch (error) {
      toast('网络异常，保存失败', 'error');
    }
    save.disabled = false;
  });
}

async function refreshFamilyContacts() {
  const list = $('#familyList');
  if (!list) return;
  try {
    const contacts = await fetch('/api/family').then(r => r.json());
    if (!contacts.length) { list.innerHTML = '<div class="cabinet-empty">还没有绑定家人，在下方添加。</div>'; return; }
    list.innerHTML = contacts.map(c => `
      <div class="med-option selected">
        <span class="med-option-icon">${escapeHtml((c.name || '').slice(0, 1))}</span>
        <span><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(c.relation || '')} · ${escapeHtml(c.phone)}</small></span>
        <span class="med-check"><button class="link-btn" data-fam-del="${c.id}">解绑</button></span>
      </div>`).join('');
    $$('[data-fam-del]', list).forEach(btn => btn.addEventListener('click', () => deleteFamilyContact(btn.dataset.famDel)));
  } catch (error) {
    list.innerHTML = '<div class="cabinet-empty">联系方式加载失败</div>';
  }
}

async function deleteFamilyContact(id) {
  await fetch(`/api/family/${id}`, { method: 'DELETE' });
  toast('已解绑该家人');
  refreshFamilyContacts();
}

async function refreshFamilyLogs() {
  const box = $('#familyLogs');
  if (!box) return;
  try {
    const logs = await fetch('/api/family/logs').then(r => r.json());
    if (!logs.length) { box.innerHTML = '<div class="cabinet-empty">暂无发送记录</div>'; return; }
    const statusText = { sent: '已发送', mock: '演示留痕', failed: '发送失败' };
    box.innerHTML = logs.map(l => `
      <div class="record-item ${l.status === 'sent' ? '' : 'pending'}">
        <div class="record-item-head"><strong>${escapeHtml(l.contact_name || l.phone)}</strong><span>${statusText[l.status] || l.status}</span></div>
        <p>${escapeHtml(l.content)}<br><small>${escapeHtml(l.created_at || '')}</small></p>
      </div>`).join('');
  } catch (error) {
    box.innerHTML = '<div class="cabinet-empty">记录加载失败</div>';
  }
}
function answerByKeyword(text, med) {
  const q = (text || '').toLowerCase();
  const has = (...ks) => ks.some(k => q.includes(k));
  if (has('饭前', '饭后', '空腹', '餐前', '餐后', '什么时候吃', '何时吃', '几点吃')) {
    return { answer: `${med.name}。${med.timing || '服用时间请按医生或药师交代。'}` };
  }
  if (has('一天', '几次', '频次', '多久一次', '每日', '频率')) {
    return { answer: `${med.name}的服用频次：${med.frequency || '请按医生或药师交代。'}` };
  }
  if (has('用量', '剂量', '一次', '几片', '几粒', '毫升', '用法', '怎么吃', '吃多少', '多少量', 'mg', '规格', '说明书怎么写')) {
    return { answer: `${med.name}：${med.usage || med.doseAmount || '用法用量请按说明书或医嘱。'}` };
  }
  if (has('忘', '漏服', '错过', '没吃', '忘记', '迟了')) {
    return { answer: med.missed || '忘服时不要自行加倍，请咨询医生或药师。' };
  }
  if (has('禁忌', '注意事项', '不能', '不宜', '忌口', '副作用', '不适', '不良反应', '警告', '小心', '禁忌证')) {
    return { answer: `${med.caution || '请按说明书核对注意事项。'} 如果不适严重或持续，请及时就医。` };
  }
  if (has('一起吃', '联用', '搭配', '其他药', '冲突', '相互作用', '混着', '同时吃', '能不能和')) {
    return { answer: '请不要自行叠加或停用药物。您可以打开“用药冲突自查”，把正在吃的药都选上；最终请让医生或药师核对。' };
  }
  return { answer: `我目前只能根据「${med.name}」的说明书信息回答服用时间、用法用量、频次、漏服处理、注意事项和联用问题。您可以换个说法，或点选下方常见问题。` };
}
