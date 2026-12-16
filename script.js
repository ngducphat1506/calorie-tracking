const STORAGE_KEY = "tdee_food_tracker_state_v1";
const USDA_KEY_STORAGE = "tdee_usda_api_key_v1";
const CUSTOM_FOOD_STORAGE = "tdee_custom_foods_v1";
const DELETED_FOOD_STORAGE = "tdee_deleted_foods_v1";
const GEMINI_KEY_STORAGE = "tdee_gemini_api_key_v1"; // New: Gemini API key storage
const GEMINI_MODEL_STORAGE = "tdee_gemini_model_v1";
const GEMINI_CHAT_HISTORY_STORAGE = "tdee_gemini_chat_history_v1"; // New: Gemini chat history storage
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash"
];

let FOOD_DATABASE = [
  {
    id: "com_trang",
    name: "Cơm trắng",
    baseAmount: 100,
    unit: "g",
    calories: 130,
    protein: 2.7,
    carb: 28.2,
    fat: 0.3
  },
  {
    id: "uc_ga",
    name: "Ức gà (luộc)",
    baseAmount: 100,
    unit: "g",
    calories: 165,
    protein: 31,
    carb: 0,
    fat: 3.6
  },
  {
    id: "trung_ga",
    name: "Trứng gà",
    baseAmount: 50,
    unit: "g (1 quả vừa ~50g)",
    calories: 72,
    protein: 6.3,
    carb: 0.4,
    fat: 4.8
  },
  {
    id: "thi_bo_nac",
    name: "Thịt bò nạc",
    baseAmount: 100,
    unit: "g",
    calories: 217,
    protein: 26,
    carb: 0,
    fat: 12
  },
  {
    id: "ca_hoi",
    name: "Cá hồi",
    baseAmount: 100,
    unit: "g",
    calories: 208,
    protein: 20,
    carb: 0,
    fat: 13
  },
  {
    id: "khoai_lang",
    name: "Khoai lang",
    baseAmount: 100,
    unit: "g",
    calories: 86,
    protein: 1.6,
    carb: 20,
    fat: 0.1
  },
  {
    id: "yen_mach",
    name: "Yến mạch",
    baseAmount: 40,
    unit: "g",
    calories: 154,
    protein: 5.6,
    carb: 27,
    fat: 3
  },
  {
    id: "ca_com_kho",
    name: "Cá cơm khô",
    baseAmount: 100,
    unit: "g",
    calories: 410,
    protein: 62,
    carb: 0,
    fat: 17
  },
  {
    id: "tep_kho",
    name: "Tép khô",
    baseAmount: 100,
    unit: "g",
    calories: 300,
    protein: 60,
    carb: 2,
    fat: 4
  },
  {
    id: "ca_nuc",
    name: "Cá nục (nấu chín)",
    baseAmount: 100,
    unit: "g",
    calories: 200,
    protein: 24,
    carb: 0,
    fat: 11
  }
];

// Nhóm thực phẩm + natri (mg / lượng cơ bản) cho món có sẵn
const CATEGORY_LABELS = { protein: "Đạm", carb: "Tinh bột", veg: "Rau củ", spice: "Gia vị" };
const FOOD_USAGE_STORAGE = "tdee_food_usage_v1";
const FREQUENT_THRESHOLD = 3; // dùng >= 3 lần thì coi là món thường xuyên
const BUILTIN_META = {
  com_trang: ["carb", 1],
  uc_ga: ["protein", 74],
  trung_ga: ["protein", 71],
  thi_bo_nac: ["protein", 72],
  ca_hoi: ["protein", 59],
  khoai_lang: ["carb", 55],
  yen_mach: ["carb", 2],
  ca_com_kho: ["protein", 3000],
  tep_kho: ["protein", 2000],
  ca_nuc: ["protein", 100]
};
FOOD_DATABASE.forEach((f) => {
  const m = BUILTIN_META[f.id];
  if (m) { f.category = m[0]; f.sodium = m[1]; }
});
const BUILTIN_FOOD_IDS = new Set(FOOD_DATABASE.map((f) => f.id));

function loadDeletedFoodIds() {
  try {
    const raw = localStorage.getItem(DELETED_FOOD_STORAGE);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveDeletedFoodIds() {
  try {
    localStorage.setItem(DELETED_FOOD_STORAGE, JSON.stringify(Array.from(deletedFoodIds)));
  } catch (err) {
    console.error("Không thể lưu danh sách món đã xoá:", err);
  }
}

let deletedFoodIds = loadDeletedFoodIds();
function normalizeFood(f) {
  if (!CATEGORY_LABELS[f.category]) f.category = f.protein >= f.carb ? "protein" : "carb";
  f.sodium = Number(f.sodium) || 0;
  return f;
}
let foodUsage = (() => {
  try { return JSON.parse(localStorage.getItem(FOOD_USAGE_STORAGE)) || {}; } catch { return {}; }
})();
let activeCategory = "protein";
function saveFoodUsage() {
  try { localStorage.setItem(FOOD_USAGE_STORAGE, JSON.stringify(foodUsage)); } catch {}
}
function round1(n) { return Math.round(n * 10) / 10; }

// Helper function to get local YYYY-MM-DD string
function getLocalISOString(date) {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Helper function to parse YYYY-MM-DD string into a local Date object
function parseLocalISOString(isoString) {
  const [year, month, day] = isoString.split('-').map(Number);
  return new Date(year, month - 1, day); // month - 1 because Date month is 0-indexed
}

const defaultState = {
  profile: {
    gender: "male",
    age: 25,
    height: 170,
    weight: 65,
    activity: 1.375,
    goalDelta: -500,
    tdee: 0,
    targetCalories: 0,
    bmi: 0,
    trainingMode: "custom"
  },
  macroSettings: {
    proteinPerKg: 2,
    fatPerKg: 0.8,
    targetCalories: 0,
    targetProtein: 0,
    targetCarb: 0,
    targetFat: 0
  },
  foodEntries: {}, // Changed to object keyed by date
  dailyTotals: {}, // Stores daily nutrition totals, keyed by date
  dailyWeight: {}, // New: Stores daily weight, keyed by date
  currentDate: getLocalISOString(new Date()), // Tracks the current day for food entry
  calendarViewDate: getLocalISOString(new Date()), // Tracks the month/year currently displayed in calendar
  collapseStates: { // New: Stores collapse state for sections
    tdeeContent: false,
    macroContent: false,
    foodTrackerContent: false,
    usdaContent: false, // New collapse state for USDA section
    manualFoodContent: false, // New collapse state for Manual Food section
    geminiChatbotContent: false // New: Collapse state for Gemini Chatbot
  },
  geminiApiKey: "", // New: Gemini API key
  chatHistory: [], // New: Chat history for Gemini
  profileConfirmed: false
};

let state = loadState();

// DOM refs
const genderButtons = document.querySelectorAll(".seg[data-gender]");
const genderInput = document.getElementById("gender");
const ageInput = document.getElementById("age");
const heightInput = document.getElementById("height");
const weightInput = document.getElementById("weight");
const activitySelect = document.getElementById("activity");
const goalSelect = document.getElementById("goal");
const trainingModeSelect = document.getElementById("trainingMode");
const tdeeForm = document.getElementById("tdeeForm");

const tdeeValueEl = document.getElementById("tdeeValue");
const targetCaloriesValueEl = document.getElementById("targetCaloriesValue");
const bmiValueEl = document.getElementById("bmiValue");
const trainingModeLabelEl = document.getElementById("trainingModeLabel");

const proteinPerKgInput = document.getElementById("proteinPerKg");
const fatPerKgInput = document.getElementById("fatPerKg");
const applyMacroBtn = document.getElementById("applyMacroBtn");

const caloriesSummaryEl = document.getElementById("caloriesSummary");
const proteinSummaryEl = document.getElementById("proteinSummary");
const carbSummaryEl = document.getElementById("carbSummary");
const fatSummaryEl = document.getElementById("fatSummary");

const caloriesProgressEl = document.getElementById("caloriesProgress");
const proteinProgressEl = document.getElementById("proteinProgress");
const carbProgressEl = document.getElementById("carbProgress");
const fatProgressEl = document.getElementById("fatProgress");

const foodListEl = document.getElementById("foodList");
const foodSearchInput = document.getElementById("foodSearch");
const foodUnitEl = document.getElementById("foodUnit");
const addFoodSubmit = document.getElementById("addFoodSubmit");
const foodAmountInput = document.getElementById("foodAmount");
const foodBaseInfo = document.getElementById("foodBaseInfo");
const foodForm = document.getElementById("foodForm");
const entryListEl = document.getElementById("entryList");
const entryEmptyEl = document.getElementById("entryEmpty");
const quickChipsEl = document.getElementById("quickChips");
let selectedFoodId = null;

const resetDayBtn = document.getElementById("resetDayBtn");
const resetAllBtn = document.getElementById("resetAllBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn"); // New: Export CSV button
const exportMenuBtn = document.getElementById("exportMenuBtn");
const importMenuBtn = document.getElementById("importMenuBtn");
const importMenuInput = document.getElementById("importMenuInput");
const menuCountHintEl = document.getElementById("menuCountHint");

// USDA elements
const usdaApiKeyInput = document.getElementById("usdaApiKey");
const usdaStatusEl = document.getElementById("usdaStatus");
const saveUsdaKeyBtn = document.getElementById("saveUsdaKeyBtn");
const usdaSearchInput = document.getElementById("usdaSearch");
const usdaSearchBtn = document.getElementById("usdaSearchBtn");
const usdaResultsSelect = document.getElementById("usdaResults");
const addUsdaFoodBtn = document.getElementById("addUsdaFoodBtn");

// Manual Food elements
const manualFoodNameInput = document.getElementById("manualFoodName");
const manualFoodBaseAmountInput = document.getElementById("manualFoodBaseAmount");
const manualFoodUnitInput = document.getElementById("manualFoodUnit");
const manualFoodCaloriesInput = document.getElementById("manualFoodCalories");
const manualFoodProteinInput = document.getElementById("manualFoodProtein");
const manualFoodCarbInput = document.getElementById("manualFoodCarb");
const manualFoodFatInput = document.getElementById("manualFoodFat");
const manualFoodSodiumInput = document.getElementById("manualFoodSodium");
const manualFoodCategorySelect = document.getElementById("manualFoodCategory");
const totalSodiumEl = document.getElementById("totalSodium");
const categoryTabs = document.querySelectorAll("#categoryTabs .seg");
const manualFoodPasteInput = document.getElementById("manualFoodPaste");
const parseManualFoodBtn = document.getElementById("parseManualFoodBtn");
const parseAndAddFoodBtn = document.getElementById("parseAndAddFoodBtn");
const addManualFoodBtn = document.getElementById("addManualFoodBtn");


// Daily Chart elements
const dailyChartContainer = document.getElementById("dailyChartContainer");

// Daily Weight elements
const dailyWeightInput = document.getElementById("dailyWeightInput");
const saveDailyWeightBtn = document.getElementById("saveDailyWeightBtn");
const currentDailyWeightDisplay = document.getElementById("currentDailyWeightDisplay");

// Gemini Chatbot elements
const geminiApiKeyInput = document.getElementById("geminiApiKey");
const saveGeminiKeyBtn = document.getElementById("saveGeminiKeyBtn");
const geminiModelInput = document.getElementById("geminiModel");
const saveGeminiModelBtn = document.getElementById("saveGeminiModelBtn");
const geminiStatusEl = document.getElementById("geminiStatus");
const chatMessagesEl = document.getElementById("chatMessages");
const chatInputEl = document.getElementById("chatInput");
const sendChatBtn = document.getElementById("sendChatBtn");
const refreshChatBtn = document.getElementById("refreshChatBtn"); // New: Refresh Chat button
const chatImageBtn = document.getElementById("chatImageBtn");
const chatImageInput = document.getElementById("chatImageInput");
const chatImagePreviewEl = document.getElementById("chatImagePreview");
const chatImagePreviewThumbEl = document.getElementById("chatImagePreviewThumb");
const clearChatImageBtn = document.getElementById("clearChatImageBtn");
let pendingChatImage = null;


// Calendar elements
const currentMonthYearEl = document.getElementById("currentMonthYear");
const prevMonthBtn = document.getElementById("prevMonthBtn");
const nextMonthBtn = document.getElementById("nextMonthBtn");
const calendarDaysGrid = document.getElementById("calendarDaysGrid");

// New UI shell elements (Lịch bloc)
const dateSheetEl = document.getElementById("dateSheet");
const sheetMonthEl = document.getElementById("sheetMonth");
const sheetDayEl = document.getElementById("sheetDay");
const sheetWeekdayEl = document.getElementById("sheetWeekday");
const prevDayBtn = document.getElementById("prevDayBtn");
const nextDayBtn = document.getElementById("nextDayBtn");
const goTodayBtn = document.getElementById("goTodayBtn");
const remainingLabelEl = document.getElementById("remainingLabel");
const remainingValueEl = document.getElementById("remainingValue");
const firstRunCardEl = document.getElementById("firstRunCard");
const addFoodDialog = document.getElementById("addFoodDialog");
const addFoodDateEl = document.getElementById("addFoodDate");
const foodModeMenu = document.getElementById("foodModeMenu");
const foodModeBtn = document.getElementById("foodModeBtn");
const foodModeLabelEl = document.getElementById("foodModeLabel");
const foodModeDropdown = document.getElementById("foodModeDropdown");
const foodScrollEl = document.getElementById("foodScroll");
const chatDialog = document.getElementById("chatDialog");
const chatKeyNoticeEl = document.getElementById("chatKeyNotice");
const confirmDialog = document.getElementById("confirmDialog");
const confirmTextEl = document.getElementById("confirmText");
const confirmOkBtn = document.getElementById("confirmOk");
const toastEl = document.getElementById("toast");
const toastTextEl = document.getElementById("toastText");
const toastActionBtn = document.getElementById("toastAction");
const tabButtons = document.querySelectorAll(".tabbar .tab");
const viewSections = document.querySelectorAll("main .view");
const fabAddBtn = document.querySelector(".fab-add");

let usdaApiKey = loadUsdaKey();
let geminiApiKey = loadGeminiKey(); // New: Load Gemini key
let geminiModel = loadGeminiModel();
let usdaLastResults = [];

// mapping tiếng Việt -> tiếng Anh cho USDA
const VI_TO_EN_FOOD_KEYWORDS = [
  { vi: ["cơm", "cơm trắng", "com trang"], en: "white rice" },
  { vi: ["gạo", "gao"], en: "rice" },
  { vi: ["ức gà", "uc ga", "bộ ngực gà"], en: "chicken breast" },
  { vi: ["thịt gà", "thit ga"], en: "chicken" },
  { vi: ["thịt bò", "thit bo", "bò"], en: "beef" },
  { vi: ["thịt heo", "thit heo", "thịt lợn", "thit lon"], en: "pork" },
  { vi: ["cá hồi", "ca hoi"], en: "salmon" },
  { vi: ["cá cơm", "ca com"], en: "anchovy" },
  { vi: ["tép", "tep", "tôm khô", "tom kho"], en: "dried shrimp" },
  { vi: ["cá nục", "ca nuc"], en: "mackerel" },
  { vi: ["cá", "ca"], en: "fish" },
  { vi: ["trứng", "trung", "trứng gà", "trung ga"], en: "egg" },
  { vi: ["khoai lang"], en: "sweet potato" },
  { vi: ["yến mạch", "yen mach"], en: "oats" },
  { vi: ["bánh mì", "banh mi"], en: "bread" },
  { vi: ["phở", "pho"], en: "noodle soup" },
  { vi: ["bún", "bun"], en: "rice vermicelli" },
  { vi: ["sữa", "sua"], en: "milk" },
  { vi: ["táo", "tao"], en: "apple" },
  { vi: ["chuối", "chuoi"], en: "banana" }
];

// Ánh xạ chế độ -> gợi ý goalDelta (kcal)
const TRAINING_MODE_CONFIG = {
  recomp: {
    label: "Tăng cơ giảm mỡ",
    goalDelta: -250
  },
  fat_loss: {
    label: "Giảm mỡ",
    goalDelta: -500
  },
  weight_loss: {
    label: "Giảm cân mạnh",
    goalDelta: -750
  },
  muscle_gain: {
    label: "Tăng cơ",
    goalDelta: 250
  },
  weight_gain: {
    label: "Tăng cân",
    goalDelta: 300
  },
  high_protein_low_carb: { // New mode
    label: "High Protein - Low Carb (Tập tạ)",
    goalDelta: -500, // Fixed goal for this mode (Giảm mỡ)
    proteinPerKg: 2.5, // Fixed protein for this mode (average of 2.2-2.6)
    fatPerKg: 0.9     // Fixed fat for this mode (average of 0.8-1)
  },
  custom: {
    label: "Tự chỉnh",
    goalDelta: null
  }
};

function normalizeVi(str) {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function mapViToEnKeyword(rawQuery) {
  const norm = normalizeVi(rawQuery);
  if (!norm) return rawQuery;
  for (const item of VI_TO_EN_FOOD_KEYWORDS) {
    for (const viKey of item.vi) {
      const normKey = normalizeVi(viKey);
      if (norm.includes(normKey)) return item.en;
    }
  }
  return rawQuery;
}

// Giới tính
genderButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const gender = btn.getAttribute("data-gender");
    genderInput.value = gender;
    state.profile.gender = gender;
    genderButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    saveState();
  });
});

// Thay đổi chế độ luyện tập -> cập nhật goalDelta gợi ý và macro per kg
trainingModeSelect.addEventListener("change", () => {
  const mode = trainingModeSelect.value;
  state.profile.trainingMode = mode;

  const cfg = TRAINING_MODE_CONFIG[mode] || TRAINING_MODE_CONFIG.custom;

  // Set goalDelta
  if (cfg.goalDelta !== null) {
    goalSelect.value = String(cfg.goalDelta);
    state.profile.goalDelta = cfg.goalDelta;
  } else {
    // If custom, use current value or default
    state.profile.goalDelta = Number(goalSelect.value) || defaultState.profile.goalDelta;
  }

  // Set proteinPerKg and fatPerKg inputs if defined for the mode
  if (cfg.proteinPerKg !== undefined) {
    proteinPerKgInput.value = cfg.proteinPerKg;
    fatPerKgInput.value = cfg.fatPerKg;
  } else {
    // Restore previous custom values if available, or default
    proteinPerKgInput.value = state.macroSettings.proteinPerKg;
    fatPerKgInput.value = state.macroSettings.fatPerKg;
  }

  saveState();
  calculateTDEEAndUpdateState();
  applyMacroFromPerKg(); // This will now use the updated input values or fixed values
  renderAll();
});

goalSelect.addEventListener("change", () => {
  const delta = Number(goalSelect.value) || 0;
  state.profile.goalDelta = delta;
  saveState();
  calculateTDEEAndUpdateState();
  applyMacroFromPerKg();
  renderAll();
});

tdeeForm.addEventListener("submit", (e) => {
  e.preventDefault();
  updateProfileFromInputs();
  calculateTDEEAndUpdateState();
  applyMacroFromPerKg();
  state.profileConfirmed = true;
  renderAll();
  saveState();
  showToast(`Đã lưu. Mục tiêu mới: ${state.profile.targetCalories.toLocaleString("vi-VN")} kcal/ngày`);
});

applyMacroBtn.addEventListener("click", (e) => {
  e.preventDefault();
  updateProfileFromInputs();
  applyMacroFromPerKg();
  renderAll();
  saveState();
  showToast("Đã áp dụng macro mới");
});

function updateProfileFromInputs() {
  state.profile.age = Number(ageInput.value) || state.profile.age;
  state.profile.height = Number(heightInput.value) || state.profile.height;
  state.profile.weight = Number(weightInput.value) || state.profile.weight;
  state.profile.activity = Number(activitySelect.value) || state.profile.activity;
  state.profile.goalDelta = Number(goalSelect.value) || state.profile.goalDelta;
  state.profile.trainingMode = trainingModeSelect.value || state.profile.trainingMode || "custom";
}

function calculateTDEEAndUpdateState() {
  const { gender, age, height, weight, activity, goalDelta } = state.profile;
  let bmr;
  if (gender === "male") {
    bmr = 10 * weight + 6.25 * height - 5 * age + 5;
  } else {
    bmr = 10 * weight + 6.25 * height - 5 * age - 161;
  }
  const tdee = bmr * activity;
  let targetCalories = tdee + goalDelta;
  if (targetCalories < 1000) targetCalories = 1000;

  const heightM = height / 100;
  const bmi = weight / (heightM * heightM);

  state.profile.tdee = Math.round(tdee);
  state.profile.targetCalories = Math.round(targetCalories);
  state.profile.bmi = Number.isFinite(bmi) ? bmi : 0;
  state.macroSettings.targetCalories = state.profile.targetCalories;
}

function applyMacroFromPerKg() {
  // These values are now set by the trainingModeSelect handler or user input
  const proteinPerKg = Number(proteinPerKgInput.value) || state.macroSettings.proteinPerKg;
  const fatPerKg = Number(fatPerKgInput.value) || state.macroSettings.fatPerKg;

  state.macroSettings.proteinPerKg = proteinPerKg;
  state.macroSettings.fatPerKg = fatPerKg;

  const weight = state.profile.weight;
  const targetCalories = state.profile.targetCalories || state.macroSettings.targetCalories || 0;

  const targetProtein = proteinPerKg * weight;
  const targetFat = fatPerKg * weight;

  const caloriesFromProtein = targetProtein * 4;
  const caloriesFromFat = targetFat * 9;

  let caloriesForCarb = targetCalories - caloriesFromProtein - caloriesFromFat;
  if (caloriesForCarb < 0) caloriesForCarb = 0;
  const targetCarb = caloriesForCarb / 4;

  state.macroSettings.targetCalories = Math.round(targetCalories);
  state.macroSettings.targetProtein = Math.round(targetProtein);
  state.macroSettings.targetFat = Math.round(targetFat);
  state.macroSettings.targetCarb = Math.round(targetCarb);
}

function renderTDEE() {
  if (state.profile.tdee > 0) {
    tdeeValueEl.textContent = `${state.profile.tdee.toLocaleString("vi-VN")} kcal`;
  } else {
    tdeeValueEl.textContent = "- kcal";
  }

  if (state.profile.targetCalories > 0) {
    targetCaloriesValueEl.textContent = `${state.profile.targetCalories.toLocaleString("vi-VN")} kcal`;
  } else {
    targetCaloriesValueEl.textContent = "- kcal";
  }

  if (state.profile.bmi > 0) {
    bmiValueEl.textContent = `${state.profile.bmi.toFixed(1)}`;
  } else {
    bmiValueEl.textContent = "-";
  }

  const modeKey = state.profile.trainingMode || "custom";
  const cfg = TRAINING_MODE_CONFIG[modeKey] || TRAINING_MODE_CONFIG.custom;
  trainingModeLabelEl.textContent = cfg.label;
}

function renderMacro() {
  const tCals = state.macroSettings.targetCalories || 0;
  const tP = state.macroSettings.targetProtein || 0;
  const tC = state.macroSettings.targetCarb || 0;
  const tF = state.macroSettings.targetFat || 0;

  const currentDayTotals = state.dailyTotals[state.currentDate] || { calories: 0, protein: 0, carb: 0, fat: 0 };
  const cals = currentDayTotals.calories;
  const p = currentDayTotals.protein;
  const c = currentDayTotals.carb;
  const f = currentDayTotals.fat;

  const fmt = (n) => Math.round(n).toLocaleString("vi-VN");
  caloriesSummaryEl.textContent = `Đã ăn ${fmt(cals)} / ${fmt(tCals)} kcal`;
  const remaining = Math.round(tCals - cals);
  const over = remaining < 0;
  remainingLabelEl.textContent = over ? "Vượt mục tiêu" : "Còn lại";
  remainingValueEl.textContent = fmt(Math.abs(remaining));
  dateSheetEl.classList.toggle("is-over", over);

  const setMacro = (summaryEl, progressEl, value, target) => {
    summaryEl.textContent = `${fmt(value)} / ${fmt(target)} g`;
    progressEl.style.width = `${target > 0 ? Math.min(100, (value / target) * 100) : 0}%`;
    summaryEl.closest(".macro").classList.toggle("is-over", target > 0 && value > target * 1.1);
  };
  setMacro(proteinSummaryEl, proteinProgressEl, p, tP);
  setMacro(carbSummaryEl, carbProgressEl, c, tC);
  setMacro(fatSummaryEl, fatProgressEl, f, tF);

  caloriesProgressEl.style.width = `${tCals > 0 ? Math.min(100, (cals / tCals) * 100) : 0}%`;
}

function isFrequentFood(f) {
  return (foodUsage[f.id] || 0) >= FREQUENT_THRESHOLD;
}

function sortFoods(list) {
  const usage = (f) => foodUsage[f.id] || 0;
  return list.sort((a, b) => {
    const diff = usage(b) - usage(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name, "vi");
  });
}

function svgIcon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${id}`);
  svg.appendChild(use);
  return svg;
}

function populateFoodSelect(selectId) {
  const q = normalizeVi(foodSearchInput.value || "");
  categoryTabs.forEach((b) => {
    const on = !q && b.dataset.category === activeCategory;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });

  const all = FOOD_DATABASE.map(normalizeFood);
  const list = sortFoods(q ? all.filter((f) => normalizeVi(f.name).includes(q)) : all.filter((f) => f.category === activeCategory));

  if (selectId) selectedFoodId = selectId;
  if (!list.some((f) => f.id === selectedFoodId)) selectedFoodId = list.length ? list[0].id : null;

  foodListEl.innerHTML = "";
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "food-empty";
    li.textContent = q
      ? `Không có món nào khớp “${foodSearchInput.value.trim()}”. Thử tìm trên USDA hoặc tạo món thủ công bên dưới.`
      : "Chưa có món trong nhóm này. Tạo món thủ công bên dưới.";
    foodListEl.appendChild(li);
  }

  const SWIPE_WIDTH = 68;
  const closeOtherRows = (exceptRow) => {
    foodListEl.querySelectorAll(".food-row.is-open").forEach((r) => {
      if (r !== exceptRow) {
        r.classList.remove("is-open");
        const inner = r.querySelector(".food-item");
        if (inner) inner.style.transform = "";
      }
    });
  };

  list.forEach((food) => {
    const li = document.createElement("li");
    li.className = "food-row";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "food-delete-btn";
    delBtn.setAttribute("aria-label", `Xoá ${food.name} khỏi menu`);
    delBtn.appendChild(svgIcon("i-trash"));
    delBtn.addEventListener("click", () => deleteFoodFromMenu(food));

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "food-item";
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", String(food.id === selectedFoodId));
    btn.dataset.id = food.id;

    const name = document.createElement("span");
    name.className = "fi-name";
    if (isFrequentFood(food)) name.appendChild(svgIcon("i-star"));
    name.appendChild(document.createTextNode(food.name));
    if (q) {
      const tag = document.createElement("span");
      tag.className = "fi-tag";
      tag.textContent = CATEGORY_LABELS[food.category];
      name.appendChild(tag);
    }

    const sub = document.createElement("span");
    sub.className = "fi-sub";
    const usedCount = foodUsage[food.id] || 0;
    sub.textContent = `${food.baseAmount}${food.unit} · P ${food.protein} · C ${food.carb} · F ${food.fat}${usedCount > 0 ? ` · ${usedCount} lần` : ""}`;

    const kcal = document.createElement("span");
    kcal.className = "fi-kcal";
    kcal.textContent = `${food.calories} kcal`;

    btn.append(name, sub, kcal);

    let startX = 0;
    let startY = 0;
    let baseOffset = 0;
    let currentOffset = 0;
    let dragging = false;
    let lockedVertical = false;
    let suppressClick = false;
    let activePointerId = null;

    btn.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      startX = e.clientX;
      startY = e.clientY;
      baseOffset = li.classList.contains("is-open") ? -SWIPE_WIDTH : 0;
      currentOffset = baseOffset;
      dragging = false;
      lockedVertical = false;
      suppressClick = false;
      activePointerId = e.pointerId;
    });

    btn.addEventListener("pointermove", (e) => {
      if (e.pointerId !== activePointerId || lockedVertical) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          lockedVertical = true;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          dragging = true;
          suppressClick = true;
          closeOtherRows(li);
          li.classList.add("is-dragging");
          try { btn.setPointerCapture(e.pointerId); } catch {}
        } else {
          return;
        }
      }
      currentOffset = Math.max(-SWIPE_WIDTH, Math.min(0, baseOffset + dx));
      btn.style.transform = `translateX(${currentOffset}px)`;
    });

    const finishDrag = (e) => {
      if (e.pointerId !== activePointerId) return;
      activePointerId = null;
      if (!dragging) return;
      dragging = false;
      li.classList.remove("is-dragging");
      const shouldOpen = currentOffset < -SWIPE_WIDTH / 2;
      li.classList.toggle("is-open", shouldOpen);
      btn.style.transform = "";
      try { if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId); } catch {}
    };

    btn.addEventListener("pointerup", finishDrag);
    btn.addEventListener("pointercancel", finishDrag);

    btn.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (li.classList.contains("is-open")) {
        li.classList.remove("is-open");
        return;
      }
      closeOtherRows(null);
      selectedFoodId = food.id;
      foodAmountInput.value = food.baseAmount;
      foodListEl.querySelectorAll(".food-item").forEach((el) => el.setAttribute("aria-selected", String(el.dataset.id === food.id)));
      updateFoodBaseInfo();
    });

    li.append(delBtn, btn);
    foodListEl.appendChild(li);
  });
  updateFoodBaseInfo();
}

function deleteFoodFromMenu(food) {
  const idx = FOOD_DATABASE.findIndex((f) => f.id === food.id);
  if (idx === -1) return;

  const removed = FOOD_DATABASE.splice(idx, 1)[0];
  const isBuiltin = BUILTIN_FOOD_IDS.has(removed.id);
  if (isBuiltin) {
    deletedFoodIds.add(removed.id);
    saveDeletedFoodIds();
  } else {
    saveCustomFoodsToStorage();
  }

  if (selectedFoodId === removed.id) selectedFoodId = null;
  populateFoodSelect();
  renderMenuCount();

  showToast(`Đã xoá "${removed.name}" khỏi menu`, {
    actionLabel: "Hoàn tác",
    onAction: () => {
      if (FOOD_DATABASE.some((f) => f.id === removed.id)) return;
      FOOD_DATABASE.splice(Math.min(idx, FOOD_DATABASE.length), 0, removed);
      if (isBuiltin) {
        deletedFoodIds.delete(removed.id);
        saveDeletedFoodIds();
      } else {
        saveCustomFoodsToStorage();
      }
      populateFoodSelect(removed.id);
      renderMenuCount();
    }
  });
}

categoryTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeCategory = btn.dataset.category;
    foodSearchInput.value = "";
    populateFoodSelect();
  });
});

foodSearchInput.addEventListener("input", () => populateFoodSelect());

function showFoodCategory(food) {
  activeCategory = food.category;
  foodSearchInput.value = "";
  populateFoodSelect(food.id);
  foodAmountInput.value = food.baseAmount;
  updateFoodBaseInfo();
}

function updateFoodBaseInfo() {
  const food = getSelectedFood();
  addFoodSubmit.disabled = !food;
  if (!food) {
    foodBaseInfo.textContent = "Chọn một món để xem dinh dưỡng.";
    foodUnitEl.textContent = "g";
    return;
  }
  foodUnitEl.textContent = String(food.unit).split(" ")[0] || "g";
  const amount = Number(foodAmountInput.value) || 0;
  const r = amount / food.baseAmount;
  foodBaseInfo.textContent = "";
  const strong = document.createElement("strong");
  strong.textContent = `${Math.round(food.calories * r)} kcal`;
  foodBaseInfo.append(
    strong,
    document.createTextNode(` · P ${round1(food.protein * r)}g · C ${round1(food.carb * r)}g · F ${round1(food.fat * r)}g · Na ${Math.round((food.sodium || 0) * r)}mg`)
  );
}

function getSelectedFood() {
  return FOOD_DATABASE.find((f) => f.id === selectedFoodId);
}

foodAmountInput.addEventListener("input", updateFoodBaseInfo);

document.querySelectorAll("[data-step]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = Math.max(1, round1((Number(foodAmountInput.value) || 0) + Number(btn.dataset.step)));
    foodAmountInput.value = next;
    updateFoodBaseInfo();
  });
});

document.querySelectorAll("[data-amount]").forEach((btn) => {
  btn.addEventListener("click", () => {
    foodAmountInput.value = btn.dataset.amount;
    updateFoodBaseInfo();
  });
});

function addEntryForFood(food, amount) {
  const ratio = amount / food.baseAmount;
  const entry = {
    id: `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    foodId: food.id,
    name: food.name,
    amount,
    calories: food.calories * ratio,
    protein: food.protein * ratio,
    carb: food.carb * ratio,
    fat: food.fat * ratio,
    sodium: (food.sodium || 0) * ratio
  };

  foodUsage[food.id] = (foodUsage[food.id] || 0) + 1;
  saveFoodUsage();

  const date = state.currentDate;
  if (!state.foodEntries[date]) state.foodEntries[date] = [];
  state.foodEntries[date].push(entry);
  recalcTotals();
  renderAll();
  saveState();

  showToast(`Đã thêm ${food.name} · ${Math.round(entry.calories)} kcal`, {
    actionLabel: "Hoàn tác",
    onAction: () => {
      state.foodEntries[date] = (state.foodEntries[date] || []).filter((x) => x.id !== entry.id);
      foodUsage[food.id] = Math.max(0, (foodUsage[food.id] || 1) - 1);
      saveFoodUsage();
      recalcTotals();
      renderAll();
      saveState();
    }
  });
}

foodForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const food = getSelectedFood();
  if (!food) return;

  const amount = round1(Number(foodAmountInput.value));
  if (!amount || amount <= 0) {
    foodAmountInput.classList.add("invalid");
    foodAmountInput.focus();
    return;
  }
  foodAmountInput.classList.remove("invalid");
  closeDialog(addFoodDialog);
  addEntryForFood(food, amount);
});

resetDayBtn.addEventListener("click", async () => {
  const date = state.currentDate;
  const backup = state.foodEntries[date] || [];
  if (!backup.length) return;
  if (!(await confirmAction(`Xoá ${backup.length} món của ngày ${formatDate(date)}?`, "Xoá cả ngày"))) return;
  state.foodEntries[date] = [];
  recalcTotals();
  renderAll();
  saveState();
  showToast("Đã xoá các món trong ngày", {
    actionLabel: "Hoàn tác",
    onAction: () => {
      state.foodEntries[date] = backup;
      recalcTotals();
      renderAll();
      saveState();
    }
  });
});

resetAllBtn.addEventListener("click", async () => {
  if (!(await confirmAction("Xoá toàn bộ hồ sơ, macro, món đã ăn và cân nặng? Không thể hoàn tác.", "Xoá hết"))) return;
  state = structuredClone(defaultState);
  state.currentDate = getLocalISOString(new Date());
  state.calendarViewDate = getLocalISOString(new Date());
  syncInputsFromState();
  calculateTDEEAndUpdateState();
  applyMacroFromPerKg();
  recalcTotals();
  renderAll();
  saveState();
  showView("today");
  showToast("Đã xoá toàn bộ dữ liệu");
});

// USDA API handling
saveUsdaKeyBtn.addEventListener("click", () => {
  const key = (usdaApiKeyInput.value || "").trim();
  usdaApiKey = key;
  saveUsdaKey(key);
  updateUsdaStatus();
  showToast(key ? "Đã lưu USDA API key" : "Đã xoá USDA API key");
});

usdaSearchBtn.addEventListener("click", async () => {
  const userQuery = (usdaSearchInput.value || "").trim();
  if (!usdaApiKey) {
    showToast("Cần USDA API key. Mở Hồ sơ để thêm.", { error: true, actionLabel: "Mở Hồ sơ", onAction: () => { closeDialog(addFoodDialog); showView("profile"); usdaApiKeyInput.focus(); } });
    return;
  }
  if (!userQuery) return;

  usdaResultsSelect.innerHTML = "";
  const loadingOption = document.createElement("option");
  loadingOption.textContent = "Đang tìm kiếm...";
  loadingOption.value = "";
  usdaResultsSelect.appendChild(loadingOption);
  addUsdaFoodBtn.disabled = true;
  usdaStatusEl.textContent = "Đang gọi API...";
  usdaStatusEl.classList.remove("ok");
  usdaStatusEl.classList.add("warn");

  try {
    const foods = await searchUsdaFoods(mapViToEnKeyword(userQuery), usdaApiKey);

    usdaLastResults = foods.map((f) => ({
      ...f,
      viName: userQuery
    }));

    usdaResultsSelect.innerHTML = "";
    if (!foods.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Không tìm thấy món phù hợp.";
      usdaResultsSelect.appendChild(opt);
      addUsdaFoodBtn.disabled = true;
    } else {
      usdaLastResults.forEach((f, idx) => {
        const opt = document.createElement("option");
        opt.value = String(idx);
        const labelBase = f.description || "USDA food";
        opt.textContent = `${labelBase} (≈100g: ${Math.round(f.calories)} kcal, P:${Math.round(f.protein)}g C:${Math.round(f.carb)}g F:${Math.round(f.fat)}g)`;
        usdaResultsSelect.appendChild(opt);
      });
      addUsdaFoodBtn.disabled = false;
    }

    usdaStatusEl.textContent = "API sẵn sàng";
    usdaStatusEl.classList.add("ok");
    usdaStatusEl.classList.remove("warn");
  } catch (err) {
    console.error(err);
    usdaResultsSelect.innerHTML = "";
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Lỗi khi gọi API (kiểm tra key / mạng).";
    usdaResultsSelect.appendChild(opt);
    addUsdaFoodBtn.disabled = true;
    usdaStatusEl.textContent = "Lỗi API";
    usdaStatusEl.classList.remove("ok");
    usdaStatusEl.classList.add("warn");
  }
});

addUsdaFoodBtn.addEventListener("click", () => {
  const idxStr = usdaResultsSelect.value;
  if (!idxStr) return;
  const idx = Number(idxStr);
  const food = usdaLastResults[idx];
  if (!food) return;

  const id = `usda_${food.fdcId}`;
  const newFood = {
    id,
    name: food.viName || food.description,
    baseAmount: 100,
    unit: "g",
    calories: Math.round(food.calories),
    protein: Number(food.protein.toFixed(1)),
    carb: Number(food.carb.toFixed(1)),
    fat: Number(food.fat.toFixed(1)),
    sodium: Math.round(food.sodium || 0),
    category: activeCategory
  };

  const exists = FOOD_DATABASE.some((f) => f.id === id);
  if (!exists) {
    FOOD_DATABASE.push(newFood);
    saveCustomFoodsToStorage();
    showFoodCategory(newFood);
    renderMenuCount();
    setAddFoodMode("pick");
    showToast(`Đã lưu "${newFood.name}" (100g) vào danh sách món`);
  } else {
    showToast("Món này đã có trong danh sách");
  }
});

// Manual Food handling
function parseDecimal(str) {
  const m = String(str).match(/(\d+(?:[.,]\d+)?)/);
  return m ? Number(m[1].replace(",", ".")) : null;
}

function detectFoodCategory(raw) {
  const norm = normalizeVi(raw);
  if (!norm) return null;
  if (/\b(rau|cu|qua|trai cay|salad|nam|veg|vegetable|fruit)\b/.test(norm)) return "veg";
  if (/\b(gia vi|sot|nuoc cham|nuoc mam|tuong|dau|muoi|duong|bo|spice|sauce|condiment|seasoning)\b/.test(norm)) return "spice";
  if (/\b(tinh bot|carb|com|gao|banh|mi|bun|pho|khoai|yen mach|ngu coc)\b/.test(norm)) return "carb";
  if (/\b(dam|protein|thit|ca|trung|sua|dau hu|hai san|ga|heo|tom|muc)\b/.test(norm)) return "protein";
  return null;
}

function parseManualFoodText(raw) {
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s\-•*·]+/, "").trim())
    .filter(Boolean);

  if (!lines.length) return null;

  const result = {
    name: "",
    category: null,
    baseAmount: 100,
    unit: "g",
    calories: 0,
    protein: 0,
    carb: 0,
    fat: 0,
    sodium: 0,
    matchedFields: 0
  };

  for (const line of lines) {
    const colonIdx = line.indexOf(":");
    const hasColon = colonIdx > 0;
    const rawKey = hasColon ? line.slice(0, colonIdx).trim() : "";
    const rawVal = hasColon ? line.slice(colonIdx + 1).trim() : line;
    const key = normalizeVi(rawKey);
    const fullNorm = normalizeVi(line);

    if (hasColon && /^(ten|ten mon|mon|name|food)$/.test(key)) {
      result.name = rawVal;
      continue;
    }
    if (hasColon && /^(loai|nhom|danh muc|phan loai|category|type)$/.test(key)) {
      const cat = detectFoodCategory(rawVal);
      if (cat) { result.category = cat; result.matchedFields++; }
      continue;
    }
    if (hasColon && /^(luong|khau phan|dinh luong|khoi luong|serving|amount|weight)$/.test(key)) {
      const num = parseDecimal(rawVal);
      if (num && num > 0) {
        result.baseAmount = num;
        const unitMatch = rawVal.replace(/(\d+(?:[.,]\d+)?)/, "").trim();
        if (unitMatch) result.unit = unitMatch;
        result.matchedFields++;
      }
      continue;
    }
    if (/^(calories|calorie|calo|kcal|nang luong|energy)\b/.test(key || fullNorm)) {
      const num = parseDecimal(rawVal);
      if (num !== null) { result.calories = num; result.matchedFields++; }
      continue;
    }
    if (/^(protein|chat dam|dam)\b/.test(key || fullNorm)) {
      const num = parseDecimal(rawVal);
      if (num !== null) { result.protein = num; result.matchedFields++; }
      continue;
    }
    if (/^(carbonhydrate|carbohydrate|carbohydrates|carbs|carb|tinh bot|duong bot|glucid)\b/.test(key || fullNorm)) {
      const num = parseDecimal(rawVal);
      if (num !== null) { result.carb = num; result.matchedFields++; }
      continue;
    }
    if (/^(fat|chat beo|beo|lipid)\b/.test(key || fullNorm)) {
      const num = parseDecimal(rawVal);
      if (num !== null) { result.fat = num; result.matchedFields++; }
      continue;
    }
    if (/^(natri|sodium|na|muoi)\b/.test(key || fullNorm)) {
      const num = parseDecimal(rawVal);
      if (num !== null) {
        const isGramsOnly = /\bg\b/i.test(rawVal) && !/\bmg\b/i.test(rawVal);
        result.sodium = isGramsOnly ? round1(num * 1000) : num;
        result.matchedFields++;
      }
      continue;
    }

    if (!result.name && !hasColon) {
      const amtMatch = line.match(/\((\d+(?:[.,]\d+)?)\s*([a-zA-ZÀ-ỹ]+)\)\s*$/);
      if (amtMatch) {
        const num = Number(amtMatch[1].replace(",", "."));
        if (num > 0) {
          result.baseAmount = num;
          result.unit = amtMatch[2];
        }
        result.name = line.slice(0, amtMatch.index).trim();
      } else {
        result.name = line;
      }
    }
  }

  if (!result.category) {
    result.category = detectFoodCategory(result.name) || (result.protein >= result.carb ? "protein" : "carb");
  }

  return result;
}

function applyParsedManualFood(parsed) {
  manualFoodNameInput.value = parsed.name;
  manualFoodBaseAmountInput.value = String(parsed.baseAmount);
  manualFoodUnitInput.value = parsed.unit;
  manualFoodCategorySelect.value = parsed.category;
  manualFoodCaloriesInput.value = String(parsed.calories);
  manualFoodProteinInput.value = String(parsed.protein);
  manualFoodCarbInput.value = String(parsed.carb);
  manualFoodFatInput.value = String(parsed.fat);
  manualFoodSodiumInput.value = String(parsed.sodium);
}

function saveManualFoodFromInputs() {
  const name = manualFoodNameInput.value.trim();
  const baseAmount = Number(manualFoodBaseAmountInput.value);
  const unit = manualFoodUnitInput.value.trim();
  const calories = Number(manualFoodCaloriesInput.value);
  const protein = Number(manualFoodProteinInput.value);
  const carb = Number(manualFoodCarbInput.value);
  const fat = Number(manualFoodFatInput.value);
  const sodium = Number(manualFoodSodiumInput.value);
  const category = manualFoodCategorySelect.value;

  if (!name || !baseAmount || baseAmount <= 0 || !unit) {
    showToast("Nhập đủ tên món, lượng cơ bản và đơn vị", { error: true });
    return false;
  }
  if (isNaN(calories) || isNaN(protein) || isNaN(carb) || isNaN(fat) || calories < 0 || protein < 0 || carb < 0 || fat < 0 || isNaN(sodium) || sodium < 0) {
    showToast("Calo, protein, carb, fat, natri phải là số không âm", { error: true });
    return false;
  }

  const id = `manual_${Date.now()}`;
  const newFood = {
    id,
    name,
    baseAmount,
    unit,
    calories: Math.round(calories),
    protein: Number(protein.toFixed(1)),
    carb: Number(carb.toFixed(1)),
    fat: Number(fat.toFixed(1)),
    sodium: Number(sodium.toFixed(1)),
    category
  };

  const exists = FOOD_DATABASE.some((f) => f.name.toLowerCase() === name.toLowerCase() && f.baseAmount === baseAmount && f.unit === unit);
  if (!exists) {
    FOOD_DATABASE.push(newFood);
    saveCustomFoodsToStorage();
    showFoodCategory(newFood);
    renderMenuCount();
    setAddFoodMode("pick");
    showToast(`Đã lưu "${newFood.name}" vào nhóm ${CATEGORY_LABELS[category]}`);
    manualFoodPasteInput.value = "";
    manualFoodNameInput.value = "";
    manualFoodBaseAmountInput.value = "100";
    manualFoodUnitInput.value = "g";
    manualFoodCaloriesInput.value = "0";
    manualFoodProteinInput.value = "0";
    manualFoodCarbInput.value = "0";
    manualFoodFatInput.value = "0";
    manualFoodSodiumInput.value = "0";
    return true;
  }
  showToast("Món này (cùng lượng và đơn vị) đã có trong danh sách");
  return false;
}

manualFoodPasteInput.addEventListener("paste", () => {
  setTimeout(() => {
    const parsed = parseManualFoodText(manualFoodPasteInput.value);
    if (parsed && (parsed.name || parsed.matchedFields > 0)) {
      applyParsedManualFood(parsed);
      showToast(`Đã nhận diện "${parsed.name || "món mới"}" · ${CATEGORY_LABELS[parsed.category]}`);
    }
  }, 0);
});

parseManualFoodBtn.addEventListener("click", () => {
  const parsed = parseManualFoodText(manualFoodPasteInput.value);
  if (!parsed || (!parsed.name && parsed.matchedFields === 0)) {
    showToast("Chưa nhận diện được thông tin món ăn", { error: true });
    return;
  }
  applyParsedManualFood(parsed);
  showToast(`Đã điền "${parsed.name || "món mới"}" vào form (${CATEGORY_LABELS[parsed.category]})`);
});

parseAndAddFoodBtn.addEventListener("click", () => {
  const parsed = parseManualFoodText(manualFoodPasteInput.value);
  if (!parsed || !parsed.name) {
    showToast("Cần có tên món ở dòng đầu hoặc dạng 'Tên món: ...'", { error: true });
    return;
  }
  applyParsedManualFood(parsed);
  saveManualFoodFromInputs();
});

addManualFoodBtn.addEventListener("click", saveManualFoodFromInputs);


// USDA helpers
async function searchUsdaFoods(query, apiKey) {
  const params = new URLSearchParams({
    api_key: apiKey,
    query,
    pageSize: "10",
    dataType: "Survey (FNDDS),SR Legacy"
  });
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?${params.toString()}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`USDA API error: ${res.status}`);
  }
  const data = await res.json();
  const foods = Array.isArray(data.foods) ? data.foods : [];

  return foods
    .map((food) => {
      const nutrients = food.foodNutrients || [];
      const getNutrient = (id) => {
        const n = nutrients.find((x) => x.nutrientId === id || x.nutrientNumber === String(id));
        return n ? Number(n.value) || 0 : 0;
      };

      const sodium = getNutrient(1093);
      const calories = getNutrient(1008);
      const protein = getNutrient(1003);
      const carb = getNutrient(1005);
      const fat = getNutrient(1004);

      return {
        fdcId: food.fdcId,
        description: food.description || "USDA food",
        calories,
        protein,
        carb,
        fat,
        sodium
      };
    })
    .filter((f) => f.calories > 0);
}

function saveUsdaKey(key) {
  try {
    if (!key) {
      localStorage.removeItem(USDA_KEY_STORAGE);
    } else {
      localStorage.setItem(USDA_KEY_STORAGE, key);
    }
  } catch (err) {
    console.error("Không thể lưu USDA key:", err);
  }
}

function loadUsdaKey() {
  try {
    return localStorage.getItem(USDA_KEY_STORAGE) || "";
  } catch {
    return "";
  }
}

function updateUsdaStatus() {
  if (usdaApiKey) {
    usdaStatusEl.textContent = "Đã cấu hình API key";
    usdaStatusEl.classList.add("ok");
    usdaStatusEl.classList.remove("warn");
  } else {
    usdaStatusEl.textContent = "Chưa cấu hình";
    usdaStatusEl.classList.remove("ok");
    usdaStatusEl.classList.add("warn");
  }
}

function saveCustomFoodsToStorage() {
  try {
    // Save both USDA and manually added custom foods
    const customs = FOOD_DATABASE.filter((f) => f.id.startsWith("usda_") || f.id.startsWith("manual_"));
    localStorage.setItem(CUSTOM_FOOD_STORAGE, JSON.stringify(customs));
  } catch (err) {
    console.error("Không thể lưu custom foods:", err);
  }
}

function loadCustomFoodsFromStorage() {
  try {
    const raw = localStorage.getItem(CUSTOM_FOOD_STORAGE);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr;
  } catch {
    return [];
  }
}

function recalcTotals() {
  const currentDayFoodEntries = state.foodEntries[state.currentDate] || [];
  const totals = {
    calories: 0,
    protein: 0,
    carb: 0,
    fat: 0
  };

  currentDayFoodEntries.forEach((e) => {
    totals.calories += e.calories;
    totals.protein += e.protein;
    totals.carb += e.carb;
    totals.fat += e.fat;
  });

  state.dailyTotals[state.currentDate] = {
    calories: Math.round(totals.calories),
    protein: Math.round(totals.protein),
    carb: Math.round(totals.carb),
    fat: Math.round(totals.fat)
  };
}

function renderFoodList() {
  entryListEl.innerHTML = "";
  const date = state.currentDate;
  const entries = state.foodEntries[date] || [];
  totalSodiumEl.textContent = `${Math.round(entries.reduce((s, e) => s + (e.sodium || 0), 0)).toLocaleString("vi-VN")} mg`;
  resetDayBtn.hidden = entries.length === 0;
  entryEmptyEl.hidden = entries.length > 0;

  if (entries.length === 0) {
    renderQuickChips();
    return;
  }

  entries.forEach((e, index) => {
    const li = document.createElement("li");
    li.className = "entry";

    const name = document.createElement("span");
    name.className = "entry-name";
    name.textContent = e.name;

    const sub = document.createElement("span");
    sub.className = "entry-sub";
    sub.textContent = `${round1(e.amount)} g · `;
    [["p", "P", e.protein], ["c", "C", e.carb], ["f", "F", e.fat]].forEach(([cls, label, val], i) => {
      const b = document.createElement("b");
      b.className = cls;
      b.textContent = `${label} ${Math.round(val)}`;
      sub.appendChild(b);
      if (i < 2) sub.appendChild(document.createTextNode(" · "));
    });

    const kcal = document.createElement("span");
    kcal.className = "entry-kcal";
    kcal.textContent = Math.round(e.calories).toLocaleString("vi-VN");
    const small = document.createElement("small");
    small.textContent = "kcal";
    kcal.appendChild(small);

    const del = document.createElement("button");
    del.className = "icon-btn";
    del.setAttribute("aria-label", `Xoá ${e.name}`);
    del.appendChild(svgIcon("i-trash"));
    del.addEventListener("click", () => {
      state.foodEntries[date] = (state.foodEntries[date] || []).filter((x) => x.id !== e.id);
      recalcTotals();
      renderAll();
      saveState();
      showToast(`Đã xoá ${e.name}`, {
        actionLabel: "Hoàn tác",
        onAction: () => {
          const list = state.foodEntries[date] || (state.foodEntries[date] = []);
          list.splice(Math.min(index, list.length), 0, e);
          recalcTotals();
          renderAll();
          saveState();
        }
      });
    });

    li.append(name, kcal, del, sub);
    entryListEl.appendChild(li);
  });
}

function renderQuickChips() {
  quickChipsEl.innerHTML = "";
  const frequent = sortFoods(FOOD_DATABASE.filter(isFrequentFood)).slice(0, 4);
  frequent.forEach((food) => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.appendChild(svgIcon("i-plus"));
    chip.appendChild(document.createTextNode(`${food.name} · ${food.baseAmount}${String(food.unit).split(" ")[0]}`));
    chip.addEventListener("click", () => addEntryForFood(food, food.baseAmount));
    quickChipsEl.appendChild(chip);
  });
  quickChipsEl.hidden = frequent.length === 0;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error("Không thể lưu localStorage:", err);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);

    // Migration for old state where foodEntries was an array
    if (Array.isArray(parsed.foodEntries)) {
      const today = getLocalISOString(new Date()); // Use local ISO string for migration
      parsed.foodEntries = { [today]: parsed.foodEntries };
      // Also migrate old totals if it was a single object
      if (parsed.totals && !parsed.dailyTotals) {
        parsed.dailyTotals = { [today]: parsed.totals };
      }
    }

    const loadedState = {
      profile: { ...defaultState.profile, ...(parsed.profile || {}) },
      macroSettings: { ...defaultState.macroSettings, ...(parsed.macroSettings || {}) },
      foodEntries: parsed.foodEntries || {},
      dailyTotals: parsed.dailyTotals || {},
      dailyWeight: parsed.dailyWeight || {}, // Load dailyWeight
      currentDate: parsed.currentDate || defaultState.currentDate,
      calendarViewDate: parsed.calendarViewDate || defaultState.calendarViewDate,
      collapseStates: { ...defaultState.collapseStates, ...(parsed.collapseStates || {}) }, // Load collapse states
      geminiApiKey: parsed.geminiApiKey || "", // New: Load Gemini API key
      chatHistory: parsed.chatHistory || [], // New: Load chat history
      profileConfirmed: parsed.profileConfirmed ?? Boolean(parsed.profile && parsed.profile.tdee > 0)
    };

    return loadedState;
  } catch {
    return structuredClone(defaultState);
  }
}

function syncInputsFromState() {
  genderInput.value = state.profile.gender;
  genderButtons.forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-gender") === state.profile.gender);
  });

  ageInput.value = state.profile.age;
  heightInput.value = state.profile.height;
  weightInput.value = state.profile.weight;
  activitySelect.value = String(state.profile.activity);
  
  // Set training mode and related inputs
  trainingModeSelect.value = state.profile.trainingMode || "custom";
  
  // Always set goalSelect value from the stored state.profile.goalDelta
  // The change listener for trainingModeSelect will update state.profile.goalDelta
  // if a predefined mode is selected, and the goalSelect change listener handles manual changes.
  goalSelect.value = String(state.profile.goalDelta);

  // The currentModeCfg is still useful for setting protein/fat per kg if not custom
  const currentModeCfg = TRAINING_MODE_CONFIG[state.profile.trainingMode] || TRAINING_MODE_CONFIG.custom;

  if (currentModeCfg.proteinPerKg !== undefined) {
    proteinPerKgInput.value = currentModeCfg.proteinPerKg;
    fatPerKgInput.value = currentModeCfg.fatPerKg;
  } else {
    proteinPerKgInput.value = state.macroSettings.proteinPerKg;
    fatPerKgInput.value = state.macroSettings.fatPerKg;
  }

  usdaApiKeyInput.value = usdaApiKey;
  updateUsdaStatus();

  geminiApiKeyInput.value = geminiApiKey; // New: Sync Gemini API key input
  geminiModelInput.value = geminiModel;
  updateGeminiStatus(); // New: Update Gemini status
}

// Render daily nutrition and weight bar chart
function renderDailyChart() {
  dailyChartContainer.innerHTML = "";
  dailyChartContainer.classList.remove("is-empty");

  const datesWithData = Object.keys(state.dailyTotals).filter(date => {
    const dayData = state.dailyTotals[date];
    return dayData && dayData.calories > 0;
  }).sort();
  
  const allDatesWithWeight = Object.keys(state.dailyWeight).filter(date => state.dailyWeight[date] !== undefined).sort();

  const allDatesInChartSet = new Set([...datesWithData, ...allDatesWithWeight]);
  const sortedAllDates = Array.from(allDatesInChartSet).sort();
  const last7AllDates = sortedAllDates.slice(Math.max(0, sortedAllDates.length - 7));

  if (last7AllDates.length === 0) {
    dailyChartContainer.classList.add("is-empty");
    dailyChartContainer.textContent = "Chưa có dữ liệu dinh dưỡng hoặc cân nặng hàng ngày.";
    return;
  }

  let maxTotalMacroCals = 0;
  let maxWeight = 0;

  last7AllDates.forEach(date => {
    const dayData = state.dailyTotals[date];
    if (dayData) {
      const pCals = dayData.protein * 4;
      const cCals = dayData.carb * 4;
      const fCals = dayData.fat * 9;
      const currentDayMacroCals = pCals + cCals + fCals;
      if (currentDayMacroCals > maxTotalMacroCals) {
        maxTotalMacroCals = currentDayMacroCals;
      }
    }
    const dayWeight = state.dailyWeight[date];
    if (dayWeight && dayWeight > maxWeight) {
      maxWeight = dayWeight;
    }
  });

  if (maxTotalMacroCals === 0) maxTotalMacroCals = 1;
  if (maxWeight === 0) maxWeight = 1;

  // Create SVG element for lines
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.style.position = "absolute";
  svg.style.top = "0";
  svg.style.left = "0";
  svg.style.overflow = "visible"; // Allow lines to extend slightly if needed
  svg.style.zIndex = "2"; // Ensure SVG is below dots and text
  dailyChartContainer.appendChild(svg);

  let prevDotCenter = null; // To store {x, y, weight} of the previous dot

  // Store references to weight bars and their associated data for post-rendering calculations
  const weightBarElements = [];

  last7AllDates.forEach((date, index) => {
    const dayData = state.dailyTotals[date] || { calories: 0, protein: 0, carb: 0, fat: 0 };
    const dayWeight = state.dailyWeight[date];

    const dailyChartGroup = document.createElement("div");
    dailyChartGroup.className = "daily-chart-group";

    const barsContainer = document.createElement("div");
    barsContainer.className = "bars-container";

    // --- Nutrition Bar ---
    const proteinCals = dayData.protein * 4;
    const carbCals = dayData.carb * 4;
    const fatCals = dayData.fat * 9;
    const totalMacroCals = proteinCals + carbCals + fatCals;

    const nutritionBarWrapper = document.createElement("div");
    nutritionBarWrapper.className = "chart-bar-wrapper";

    const nutritionMainBar = document.createElement("div");
    nutritionMainBar.className = "chart-bar";
    nutritionMainBar.style.height = `${(totalMacroCals / maxTotalMacroCals) * 100}%`;

    const createSegment = (value, totalForDay, className) => {
      if (value <= 0 || totalForDay <= 0) return null;
      const segment = document.createElement("div");
      segment.className = `chart-segment ${className}`;
      segment.style.height = `${(value / totalForDay) * 100}%`;
      return segment;
    };

    const fatSegment = createSegment(fatCals, totalMacroCals, 'fat');
    if (fatSegment) nutritionMainBar.appendChild(fatSegment);
    const carbSegment = createSegment(carbCals, totalMacroCals, 'carb');
    if (carbSegment) nutritionMainBar.appendChild(carbSegment);
    const proteinSegment = createSegment(proteinCals, totalMacroCals, 'protein');
    if (proteinSegment) nutritionMainBar.appendChild(proteinSegment);

    const nutritionValueLabel = document.createElement("span");
    nutritionValueLabel.className = "bar-value";
    nutritionValueLabel.textContent = `${Math.round(totalMacroCals)} kcal`;
    nutritionMainBar.appendChild(nutritionValueLabel);
    nutritionBarWrapper.appendChild(nutritionMainBar);
    barsContainer.appendChild(nutritionBarWrapper);

    // --- Weight Bar ---
    const weightBarWrapper = document.createElement("div");
    weightBarWrapper.className = "chart-bar-wrapper";

    const weightMainBar = document.createElement("div");
    weightMainBar.className = "chart-bar weight";
    if (dayWeight !== undefined) {
      weightMainBar.style.height = `${(dayWeight / maxWeight) * 100}%`;
    } else {
      weightMainBar.style.height = `0%`; // No weight data
    }

    const weightValueLabel = document.createElement("span");
    weightValueLabel.className = "bar-value";
    weightValueLabel.textContent = dayWeight !== undefined ? `${dayWeight} kg` : '-';
    weightMainBar.appendChild(weightValueLabel);
    weightBarWrapper.appendChild(weightMainBar);
    barsContainer.appendChild(weightBarWrapper);

    // --- Red Dot on Weight Bar ---
    if (dayWeight !== undefined) {
      const weightDot = document.createElement("div");
      weightDot.className = "weight-dot";
      weightMainBar.appendChild(weightDot); // Append to the bar itself
    }

    // Store reference to the weight bar for later position calculation
    weightBarElements.push({ element: weightMainBar, weight: dayWeight, date: date });

    // --- Date Label ---
    const dateLabel = document.createElement("span");
    dateLabel.className = "bar-date";
    dateLabel.textContent = parseLocalISOString(date).toLocaleDateString("vi-VN", { day: 'numeric', month: 'numeric' });
    
    dailyChartGroup.appendChild(barsContainer);
    dailyChartGroup.appendChild(dateLabel);
    dailyChartContainer.appendChild(dailyChartGroup);
  });

  // --- Draw lines and difference labels after all bars are in DOM ---
  const containerRect = dailyChartContainer.getBoundingClientRect();

  weightBarElements.forEach((barInfo, index) => {
    if (barInfo.weight === undefined) {
      prevDotCenter = null; // Reset if there's a gap in weight data
      return;
    }

    const barRect = barInfo.element.getBoundingClientRect();
    
    // Calculate the center of the dot relative to the dailyChartContainer
    // The dot is 8px high, positioned -4px from the top of the bar.
    // This means the center of the dot is at the top edge of the bar.
    const dotX = (barRect.left + barRect.right) / 2 - containerRect.left;
    const dotY = barRect.top - containerRect.top; // Top of the bar, which is the center of the dot

    const currentDotCenter = { x: dotX, y: dotY, weight: barInfo.weight };

    if (prevDotCenter && prevDotCenter.weight !== undefined && currentDotCenter.weight !== undefined) {
      // Draw SVG line
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", prevDotCenter.x);
      line.setAttribute("y1", prevDotCenter.y);
      line.setAttribute("x2", currentDotCenter.x);
      line.setAttribute("y2", currentDotCenter.y);
      line.setAttribute("stroke", "var(--ink)");
      line.setAttribute("stroke-width", "2");
      svg.appendChild(line);

      // Add difference text
      const diff = currentDotCenter.weight - prevDotCenter.weight;
      const diffText = document.createElement("span");
      diffText.className = "weight-diff";
      diffText.textContent = `${diff > 0 ? '+' : ''}${diff.toFixed(1)} kg`;
      diffText.classList.add(diff > 0 ? 'diff-increase' : 'diff-decrease');

      // Position difference text at the midpoint of the line
      const midX = (prevDotCenter.x + currentDotCenter.x) / 2;
      const midY = (prevDotCenter.y + currentDotCenter.y) / 2;
      
      diffText.style.left = `${midX}px`;
      diffText.style.top = `${midY}px`; // Position at midpoint
      diffText.style.transform = `translate(-50%, -50%)`; // Center text both horizontally and vertically
      dailyChartContainer.appendChild(diffText);
    }
    prevDotCenter = currentDotCenter;
  });
}

// Render daily weight input and display
function renderDailyWeightInput() {
  const currentWeight = state.dailyWeight[state.currentDate];
  if (currentWeight !== undefined) {
    dailyWeightInput.value = currentWeight;
    currentDailyWeightDisplay.textContent = `Cân nặng hôm nay: ${currentWeight} kg`;
  } else {
    dailyWeightInput.value = "";
    currentDailyWeightDisplay.textContent = "Cân nặng hôm nay: - kg";
  }
}

// Event listener for saving daily weight
saveDailyWeightBtn.addEventListener("click", () => {
  const weight = Number(dailyWeightInput.value);
  if (isNaN(weight) || weight <= 0) {
    dailyWeightInput.classList.add("invalid");
    showToast("Nhập cân nặng là số dương, VD: 65.2", { error: true });
    return;
  }
  state.dailyWeight[state.currentDate] = weight;
  saveState();
  renderAll(); // Re-render to update display
  dailyWeightInput.classList.remove("invalid");
  showToast(`Đã lưu ${weight} kg cho ngày ${formatDate(state.currentDate)}`);
});

// New: Function to export data to CSV
function exportDataToCsv() {
  let csvContent = "";

  // Helper to escape CSV values
  const escapeCsv = (value) => {
    if (value === null || value === undefined) return '';
    let stringValue = String(value);
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  };

  // 1. Profile Data
  csvContent += "Thông tin cá nhân\n";
  csvContent += `Giới tính,${escapeCsv(state.profile.gender === 'male' ? 'Nam' : 'Nữ')}\n`;
  csvContent += `Tuổi,${escapeCsv(state.profile.age)}\n`;
  csvContent += `Chiều cao (cm),${escapeCsv(state.profile.height)}\n`;
  csvContent += `Cân nặng ban đầu (kg),${escapeCsv(state.profile.weight)}\n`;
  csvContent += `Mức độ vận động,${escapeCsv(activitySelect.options[activitySelect.selectedIndex].text)}\n`;
  csvContent += `Chế độ luyện tập,${escapeCsv(TRAINING_MODE_CONFIG[state.profile.trainingMode]?.label || state.profile.trainingMode)}\n`;
  csvContent += `Mục tiêu Calo Delta,${escapeCsv(state.profile.goalDelta)} kcal\n`;
  csvContent += `TDEE (duy trì),${escapeCsv(state.profile.tdee)} kcal\n`;
  csvContent += `Calo mục tiêu,${escapeCsv(state.profile.targetCalories)} kcal\n`;
  csvContent += `BMI,${escapeCsv(state.profile.bmi.toFixed(1))}\n`;
  csvContent += "\n";

  // 2. Macro Settings
  csvContent += "Mục tiêu Macro\n";
  csvContent += `Protein (g/kg),${escapeCsv(state.macroSettings.proteinPerKg)}\n`;
  csvContent += `Fat (g/kg),${escapeCsv(state.macroSettings.fatPerKg)}\n`;
  csvContent += `Mục tiêu Protein (g),${escapeCsv(state.macroSettings.targetProtein)}\n`;
  csvContent += `Mục tiêu Carb (g),${escapeCsv(state.macroSettings.targetCarb)}\n`;
  csvContent += `Mục tiêu Fat (g),${escapeCsv(state.macroSettings.targetFat)}\n`;
  csvContent += "\n";

  // 3. Daily Summary (Date, Total Calories, Total Protein, Total Carb, Total Fat, Daily Weight)
  csvContent += "Tổng quan hàng ngày\n";
  csvContent += "Ngày,Tổng Calo (kcal),Tổng Protein (g),Tổng Carb (g),Tổng Fat (g),Cân nặng (kg)\n";
  const sortedDates = Object.keys(state.dailyTotals).sort();
  sortedDates.forEach(date => {
    const totals = state.dailyTotals[date] || { calories: 0, protein: 0, carb: 0, fat: 0 };
    const weight = state.dailyWeight[date] !== undefined ? state.dailyWeight[date] : '-';
    csvContent += `${escapeCsv(formatDate(date))},${escapeCsv(totals.calories)},${escapeCsv(totals.protein)},${escapeCsv(totals.carb)},${escapeCsv(totals.fat)},${escapeCsv(weight)}\n`;
  });
  csvContent += "\n";

  // 4. Detailed Food Entries
  csvContent += "Chi tiết món ăn đã ăn\n";
  csvContent += "Ngày,Tên món,Lượng (g),Calo (kcal),Protein (g),Carb (g),Fat (g),Natri (mg)\n";
  sortedDates.forEach(date => {
    const entries = state.foodEntries[date] || [];
    if (entries.length > 0) {
      entries.forEach(entry => {
        csvContent += `${escapeCsv(formatDate(date))},${escapeCsv(entry.name)},${escapeCsv(entry.amount)},${escapeCsv(Math.round(entry.calories))},${escapeCsv(Math.round(entry.protein))},${escapeCsv(Math.round(entry.carb))},${escapeCsv(Math.round(entry.fat))},${escapeCsv(Math.round(entry.sodium || 0))}\n`;
      });
    } else {
      csvContent += `${escapeCsv(formatDate(date))},Không có món ăn nào,,,,,\n`;
    }
  });
  csvContent += "\n";

  // 5. Custom Food Database
  csvContent += "Danh sách món ăn tùy chỉnh\n";
  csvContent += "ID,Tên món,Lượng cơ bản (g),Đơn vị,Calo (kcal),Protein (g),Carb (g),Fat (g)\n";
  const customFoods = FOOD_DATABASE.filter((f) => f.id.startsWith("usda_") || f.id.startsWith("manual_"));
  customFoods.forEach(food => {
    csvContent += `${escapeCsv(food.id)},${escapeCsv(food.name)},${escapeCsv(food.baseAmount)},${escapeCsv(food.unit)},${escapeCsv(food.calories)},${escapeCsv(food.protein)},${escapeCsv(food.carb)},${escapeCsv(food.fat)}\n`;
  });

  // Create a Blob and trigger download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) { // Feature detection
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `tdee_tracker_data_${getLocalISOString(new Date())}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Đã xuất file CSV");
  } else {
    showToast("Trình duyệt không hỗ trợ tải file. Nội dung CSV đã ghi ra console.", { error: true });
    console.log(csvContent); // Log to console for manual copy
  }
}

// Event listener for export CSV button
exportCsvBtn.addEventListener("click", exportDataToCsv);

// Export & Import Menu (JSON)
function renderMenuCount() {
  if (!menuCountHintEl) return;
  const total = FOOD_DATABASE.length;
  const custom = FOOD_DATABASE.filter((f) => f.id.startsWith("usda_") || f.id.startsWith("manual_")).length;
  const builtin = total - custom;
  menuCountHintEl.textContent = `Hiện có ${total} món trong menu (${builtin} mặc định, ${custom} tự thêm).`;
}

function exportMenuToJson() {
  const foods = FOOD_DATABASE.map((f) => {
    const n = normalizeFood({ ...f });
    return {
      id: n.id,
      name: n.name,
      category: n.category,
      baseAmount: n.baseAmount,
      unit: n.unit,
      calories: n.calories,
      protein: n.protein,
      carb: n.carb,
      fat: n.fat,
      sodium: n.sodium
    };
  });

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    foods
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
  const link = document.createElement("a");
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `menu_${getLocalISOString(new Date())}.json`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Đã xuất ${foods.length} món trong menu`);
  } else {
    showToast("Trình duyệt không hỗ trợ tải file trực tiếp", { error: true });
  }
}

function importMenuItems(rawPayload) {
  const list = Array.isArray(rawPayload)
    ? rawPayload
    : rawPayload && Array.isArray(rawPayload.foods)
      ? rawPayload.foods
      : null;

  if (!list) {
    return { ok: false, error: "File không đúng định dạng menu (cần mảng món hoặc { foods: [...] })" };
  }

  let added = 0;
  let skipped = 0;
  let invalid = 0;

  list.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object") { invalid++; return; }
    const name = String(raw.name || "").trim();
    const baseAmount = Number(raw.baseAmount);
    const unit = String(raw.unit || "g").trim() || "g";
    const calories = Number(raw.calories ?? 0);
    const protein = Number(raw.protein ?? 0);
    const carb = Number(raw.carb ?? 0);
    const fat = Number(raw.fat ?? 0);
    const sodium = Number(raw.sodium ?? 0);

    if (
      !name || !Number.isFinite(baseAmount) || baseAmount <= 0 ||
      !Number.isFinite(calories) || calories < 0 ||
      !Number.isFinite(protein) || protein < 0 ||
      !Number.isFinite(carb) || carb < 0 ||
      !Number.isFinite(fat) || fat < 0 ||
      !Number.isFinite(sodium) || sodium < 0
    ) {
      invalid++;
      return;
    }

    const rawId = typeof raw.id === "string" ? raw.id.trim() : "";
    const isDuplicate = FOOD_DATABASE.some(
      (f) =>
        (rawId && f.id === rawId) ||
        (f.name.toLowerCase() === name.toLowerCase() && f.baseAmount === baseAmount && f.unit === unit)
    );
    if (isDuplicate) {
      skipped++;
      return;
    }

    const id = rawId && (rawId.startsWith("manual_") || rawId.startsWith("usda_") || BUILTIN_FOOD_IDS.has(rawId))
      ? rawId
      : `manual_${Date.now()}_${idx}_${Math.random().toString(16).slice(2, 6)}`;

    if (deletedFoodIds.has(id)) {
      deletedFoodIds.delete(id);
      saveDeletedFoodIds();
    }

    const newFood = normalizeFood({
      id,
      name,
      category: raw.category,
      baseAmount,
      unit,
      calories: Math.round(calories),
      protein: Number(protein.toFixed(1)),
      carb: Number(carb.toFixed(1)),
      fat: Number(fat.toFixed(1)),
      sodium: Number(sodium.toFixed(1))
    });

    FOOD_DATABASE.push(newFood);
    added++;
  });

  if (added > 0) {
    saveCustomFoodsToStorage();
    populateFoodSelect();
    renderMenuCount();
  }

  return { ok: true, added, skipped, invalid };
}

exportMenuBtn.addEventListener("click", exportMenuToJson);

importMenuBtn.addEventListener("click", () => {
  importMenuInput.click();
});

importMenuInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const res = importMenuItems(parsed);
    if (!res.ok) {
      showToast(res.error, { error: true });
    } else if (res.added > 0) {
      const extra = [
        res.skipped ? `bỏ qua ${res.skipped} trùng` : "",
        res.invalid ? `${res.invalid} mục lỗi` : ""
      ].filter(Boolean).join(", ");
      showToast(`Đã nhập ${res.added} món mới${extra ? ` (${extra})` : ""}`);
    } else if (res.skipped > 0) {
      showToast(`Tất cả ${res.skipped} món trong file đã có sẵn trong menu`);
    } else {
      showToast("Không có món hợp lệ nào trong file", { error: true });
    }
  } catch (err) {
    console.error("Lỗi nhập menu:", err);
    showToast("Không đọc được file JSON. Kiểm tra lại định dạng file.", { error: true });
  } finally {
    importMenuInput.value = "";
  }
});


// Calendar functions
const MONTH_NAMES = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

function renderCalendar() {
  calendarDaysGrid.innerHTML = "";
  const viewDate = new Date(state.calendarViewDate);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth(); // 0-indexed

  currentMonthYearEl.textContent = `${MONTH_NAMES[month]} ${year}`;

  // Get the first day of the month (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  // We want Monday to be the first day of the week, so adjust
  const firstDayOfMonth = new Date(year, month, 1);
  let startingDay = firstDayOfMonth.getDay(); // 0 for Sunday, 1 for Monday
  if (startingDay === 0) startingDay = 7; // Treat Sunday as 7th day for Monday-first week
  startingDay = startingDay - 1; // Adjust to 0-indexed for Monday

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const todayISO = getLocalISOString(new Date()); // Use local ISO string for today's date

  // Add days from previous month
  for (let i = startingDay; i > 0; i--) {
    const day = daysInPrevMonth - i + 1;
    const prevMonthDate = new Date(year, month - 1, day);
    const dayEl = createCalendarDayElement(prevMonthDate, true);
    calendarDaysGrid.appendChild(dayEl);
  }

  // Add days of current month
  const targetCals = state.macroSettings.targetCalories || state.profile.targetCalories || 0;
  for (let i = 1; i <= daysInMonth; i++) {
    const currentDayDate = new Date(year, month, i);
    const dayISO = getLocalISOString(currentDayDate);
    const isToday = dayISO === todayISO;
    const isSelected = dayISO === state.currentDate;
    const dayCals = state.dailyTotals[dayISO]?.calories || 0;
    let status = "";
    if (dayCals > 0) {
      if (targetCals > 0) {
        const ratio = dayCals / targetCals;
        status = ratio < 0.9 ? "under" : ratio <= 1.1 ? "on" : "over";
      } else {
        status = "on";
      }
    }

    const dayEl = createCalendarDayElement(currentDayDate, false, isToday, isSelected, status);
    calendarDaysGrid.appendChild(dayEl);
  }

  // Add days from next month (to fill the grid)
  const totalDaysRendered = startingDay + daysInMonth;
  const remainingCells = 42 - totalDaysRendered; // Max 6 rows * 7 days = 42 cells
  for (let i = 1; i <= remainingCells; i++) {
    const nextMonthDate = new Date(year, month + 1, i);
    const dayEl = createCalendarDayElement(nextMonthDate, true);
    calendarDaysGrid.appendChild(dayEl);
  }
}

function createCalendarDayElement(date, isOtherMonth, isToday = false, isSelected = false, status = "") {
  const dayEl = document.createElement("button");
  dayEl.type = "button";
  dayEl.className = "cal-day";
  dayEl.textContent = date.getDate();
  if (date.getDay() === 0) dayEl.classList.add("sun");

  if (isOtherMonth) {
    dayEl.classList.add("other-month");
    dayEl.disabled = true;
  } else {
    const iso = getLocalISOString(date);
    dayEl.setAttribute("data-date", iso);
    if (isToday) dayEl.classList.add("today");
    if (isSelected) dayEl.classList.add("selected");
    if (status) dayEl.classList.add(status);
    dayEl.addEventListener("click", () => {
      selectDate(iso);
      showView("today");
    });
  }
  return dayEl;
}

function changeMonth(delta) {
  const currentViewDate = new Date(state.calendarViewDate);
  currentViewDate.setMonth(currentViewDate.getMonth() + delta);
  state.calendarViewDate = getLocalISOString(currentViewDate); // Use local ISO string
  saveState();
  renderCalendar();
}

function selectDate(dateString) {
  state.currentDate = dateString;
  // Ensure calendar view is on the selected date's month
  const selectedDateObj = parseLocalISOString(dateString); // Use parseLocalISOString
  const calendarViewDateObj = parseLocalISOString(state.calendarViewDate); // Use parseLocalISOString
  if (selectedDateObj.getMonth() !== calendarViewDateObj.getMonth() || selectedDateObj.getFullYear() !== calendarViewDateObj.getFullYear()) {
    state.calendarViewDate = dateString;
  }
  recalcTotals(); // Recalculate totals for the newly selected day
  renderAll();
  saveState();
}

prevMonthBtn.addEventListener("click", () => changeMonth(-1));
nextMonthBtn.addEventListener("click", () => changeMonth(1));

function formatDate(dateString) {
  const date = parseLocalISOString(dateString); // Use parseLocalISOString
  return date.toLocaleDateString("vi-VN", { day: 'numeric', month: 'numeric', year: 'numeric' });
}

// ---------------- Navigation, Sheets, Date Sheet, Toast, Confirm ----------------

const WEEKDAY_NAMES = [
  "Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"
];

let currentView = "today";

function showView(name) {
  currentView = name;
  tabButtons.forEach((btn) => {
    const active = btn.dataset.view === name;
    btn.classList.toggle("active", active);
    if (active) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  viewSections.forEach((sec) => {
    sec.classList.toggle("active", sec.dataset.view === name);
  });
  if (fabAddBtn) fabAddBtn.hidden = name !== "today";
  if (name === "history") {
    requestAnimationFrame(() => renderDailyChart());
  }
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});

document.querySelectorAll("[data-go]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (chatDialog.open) closeDialog(chatDialog);
    if (addFoodDialog.open) closeDialog(addFoodDialog);
    showView(btn.dataset.go);
  });
});

let lockedScrollY = 0;

function lockBodyScroll() {
  if (document.body.classList.contains("modal-open")) return;
  lockedScrollY = window.scrollY || window.pageYOffset || 0;
  document.body.style.top = `-${lockedScrollY}px`;
  document.body.classList.add("modal-open");
}

function unlockBodyScroll() {
  if ([addFoodDialog, chatDialog, confirmDialog].some((d) => d && d.open)) return;
  if (!document.body.classList.contains("modal-open")) return;
  document.body.classList.remove("modal-open");
  document.body.style.top = "";
  window.scrollTo(0, lockedScrollY);
}

function openDialog(dialog) {
  if (!dialog || dialog.open) return;
  lockBodyScroll();
  dialog.showModal();
}

function closeDialog(dialog) {
  if (dialog && dialog.open) dialog.close();
}

const FOOD_MODE_LABELS = { pick: "Mở rộng", usda: "USDA", manual: "Tạo món" };
let currentFoodMode = "pick";

function closeFoodModeDropdown() {
  if (!foodModeDropdown || !foodModeBtn) return;
  foodModeDropdown.hidden = true;
  foodModeBtn.setAttribute("aria-expanded", "false");
}

function setAddFoodMode(mode = "pick") {
  currentFoodMode = mode;
  foodForm.dataset.foodMode = mode;
  foodForm.querySelectorAll("[data-pane]").forEach((el) => {
    el.hidden = el.dataset.pane !== mode;
  });
  foodModeLabelEl.textContent = FOOD_MODE_LABELS[mode] || "Mở rộng";
  foodModeBtn.classList.toggle("is-active", mode !== "pick");
  foodModeDropdown.querySelectorAll("[data-set-mode]").forEach((btn) => {
    const target = btn.dataset.setMode;
    btn.classList.toggle("is-active", target === mode && mode !== "pick");
    if (btn.classList.contains("mode-back")) btn.hidden = mode === "pick";
  });
  closeFoodModeDropdown();
  if (foodScrollEl) foodScrollEl.scrollTop = 0;
}

foodModeBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const willOpen = foodModeDropdown.hidden;
  foodModeDropdown.hidden = !willOpen;
  foodModeBtn.setAttribute("aria-expanded", String(willOpen));
});

foodModeDropdown.querySelectorAll("[data-set-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.setMode;
    setAddFoodMode(target === currentFoodMode && target !== "pick" ? "pick" : target);
  });
});

addFoodDialog.addEventListener("click", (e) => {
  if (!foodModeDropdown.hidden && !foodModeMenu.contains(e.target)) {
    closeFoodModeDropdown();
  }
});

document.querySelectorAll("[data-open]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.open;
    if (target === "addFood") {
      addFoodDateEl.textContent = formatDate(state.currentDate);
      foodSearchInput.value = "";
      setAddFoodMode("pick");
      populateFoodSelect();
      const selected = getSelectedFood();
      if (selected) foodAmountInput.value = selected.baseAmount;
      updateFoodBaseInfo();
      openDialog(addFoodDialog);
    } else if (target === "chat") {
      renderChatKeyNotice();
      renderChatHistory();
      openDialog(chatDialog);
    }
  });
});

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => closeDialog(btn.closest("dialog")));
});

[addFoodDialog, chatDialog, confirmDialog].forEach((dlg) => {
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) closeDialog(dlg);
  });
  dlg.addEventListener("close", unlockBodyScroll);
});

function confirmAction(message, okLabel = "Xoá") {
  return new Promise((resolve) => {
    confirmTextEl.textContent = message;
    confirmOkBtn.textContent = okLabel;
    const onClose = () => {
      confirmDialog.removeEventListener("close", onClose);
      resolve(confirmDialog.returnValue === "ok");
    };
    confirmDialog.addEventListener("close", onClose);
    lockBodyScroll();
    confirmDialog.showModal();
  });
}

let toastTimer = null;
let toastCallback = null;

toastActionBtn.addEventListener("click", () => {
  const fn = toastCallback;
  hideToast();
  if (fn) fn();
});

function hideToast() {
  clearTimeout(toastTimer);
  toastEl.hidden = true;
  toastCallback = null;
}

function showToast(message, opts = {}) {
  clearTimeout(toastTimer);
  toastTextEl.textContent = message;
  toastEl.classList.toggle("error", Boolean(opts.error));
  if (opts.actionLabel && typeof opts.onAction === "function") {
    toastActionBtn.textContent = opts.actionLabel;
    toastActionBtn.hidden = false;
    toastCallback = opts.onAction;
  } else {
    toastActionBtn.hidden = true;
    toastCallback = null;
  }
  toastEl.hidden = false;
  toastTimer = setTimeout(hideToast, opts.actionLabel ? 5000 : 3000);
}

function renderDateSheet(flipDir = null) {
  const d = parseLocalISOString(state.currentDate);
  const todayISO = getLocalISOString(new Date());
  sheetMonthEl.textContent = `${MONTH_NAMES[d.getMonth()]} · ${d.getFullYear()}`;
  sheetDayEl.textContent = String(d.getDate());
  sheetWeekdayEl.textContent = WEEKDAY_NAMES[d.getDay()];
  dateSheetEl.classList.toggle("is-sunday", d.getDay() === 0);
  goTodayBtn.hidden = state.currentDate === todayISO;

  if (flipDir) {
    dateSheetEl.classList.remove("flip-next", "flip-prev");
    void dateSheetEl.offsetWidth;
    dateSheetEl.classList.add(flipDir > 0 ? "flip-next" : "flip-prev");
  }
}

function stepDay(delta) {
  const d = parseLocalISOString(state.currentDate);
  d.setDate(d.getDate() + delta);
  selectDate(getLocalISOString(d));
  renderDateSheet(delta);
}

prevDayBtn.addEventListener("click", () => stepDay(-1));
nextDayBtn.addEventListener("click", () => stepDay(1));
goTodayBtn.addEventListener("click", () => {
  const todayISO = getLocalISOString(new Date());
  const dir = todayISO > state.currentDate ? 1 : -1;
  selectDate(todayISO);
  renderDateSheet(dir);
});

let swipeStartX = 0;
let swipeStartY = 0;
dateSheetEl.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) return;
  swipeStartX = e.touches[0].clientX;
  swipeStartY = e.touches[0].clientY;
}, { passive: true });

dateSheetEl.addEventListener("touchend", (e) => {
  if (!e.changedTouches.length) return;
  const dx = e.changedTouches[0].clientX - swipeStartX;
  const dy = e.changedTouches[0].clientY - swipeStartY;
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    stepDay(dx < 0 ? 1 : -1);
  }
}, { passive: true });

function renderFirstRun() {
  firstRunCardEl.hidden = Boolean(state.profileConfirmed);
}

function renderChatKeyNotice() {
  chatKeyNoticeEl.hidden = Boolean(geminiApiKey);
}

// New: Gemini Chatbot functions
function loadGeminiKey() {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || "";
  } catch {
    return "";
  }
}

function saveGeminiKey(key) {
  try {
    if (!key) {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(GEMINI_KEY_STORAGE, key);
    }
  } catch (err) {
    console.error("Không thể lưu Gemini key:", err);
  }
}

function normalizeGeminiModel(raw) {
  const cleaned = String(raw || "").trim().replace(/^models\//i, "");
  return cleaned || DEFAULT_GEMINI_MODEL;
}

function loadGeminiModel() {
  try {
    const saved = localStorage.getItem(GEMINI_MODEL_STORAGE);
    return normalizeGeminiModel(saved);
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

function saveGeminiModel(model) {
  const normalized = normalizeGeminiModel(model);
  try {
    localStorage.setItem(GEMINI_MODEL_STORAGE, normalized);
  } catch (err) {
    console.error("Không thể lưu Gemini model:", err);
  }
  return normalized;
}

function updateGeminiStatus() {
  if (geminiApiKey) {
    geminiStatusEl.textContent = "Đã cấu hình API key";
    geminiStatusEl.classList.add("ok");
    geminiStatusEl.classList.remove("warn");
  } else {
    geminiStatusEl.textContent = "Chưa cấu hình";
    geminiStatusEl.classList.remove("ok");
    geminiStatusEl.classList.add("warn");
  }
}

function renderChatHistory() {
  chatMessagesEl.innerHTML = "";
  if (!state.chatHistory.length) {
    const welcome = document.createElement("div");
    welcome.className = "chat-message bot";
    welcome.textContent = "Chào bạn! Hỏi mình về calo, macro hôm nay hoặc gợi ý món cho bữa tiếp theo.";
    chatMessagesEl.appendChild(welcome);
    return;
  }
  state.chatHistory.forEach(msg => {
    const msgEl = document.createElement("div");
    const cssClass = msg.role === 'model' ? 'bot' : msg.role;
    const rawText = msg.parts.map(p => p.text).join('');
    const isPending = rawText === "Đang suy nghĩ...";
    msgEl.className = `chat-message ${cssClass}${isPending ? " pending" : ""}`;

    if (msg.imageThumb) {
      const img = document.createElement("img");
      img.className = "chat-thumb";
      img.src = msg.imageThumb;
      img.alt = "Ảnh món ăn";
      msgEl.appendChild(img);
    }

    const bodyEl = document.createElement("div");
    bodyEl.innerHTML = typeof marked !== "undefined" ? marked.parse(rawText) : rawText;
    msgEl.appendChild(bodyEl);

    if (msg.role === "model" && !isPending && !msg.isError) {
      const cleanedText = rawText.replace(/```[a-z]*\r?\n?/gi, "").replace(/```/g, "").trim();
      const parsed = parseManualFoodText(cleanedText);
      if (parsed && parsed.name && parsed.matchedFields >= 4) {
        const actions = document.createElement("div");
        actions.className = "chat-food-actions";

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary btn-sm";
        saveBtn.textContent = `Lưu vào menu (${CATEGORY_LABELS[parsed.category]})`;
        saveBtn.addEventListener("click", () => {
          applyParsedManualFood(parsed);
          saveManualFoodFromInputs();
        });

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn btn-secondary btn-sm";
        copyBtn.textContent = "Sao chép mẫu";
        copyBtn.addEventListener("click", async () => {
          const formatted = [
            parsed.name,
            `Loại: ${CATEGORY_LABELS[parsed.category]}`,
            `Lượng: ${parsed.baseAmount} ${parsed.unit}`,
            `Calories: ${parsed.calories} kcal`,
            `Protein: ${parsed.protein} g`,
            `Carbonhydrate: ${parsed.carb} g`,
            `Fat: ${parsed.fat} g`,
            `Natri: ${parsed.sodium} mg`
          ].join("\n");
          try {
            await navigator.clipboard.writeText(formatted);
            showToast("Đã sao chép thông tin món");
          } catch {
            showToast("Không sao chép được, bạn chọn text trực tiếp nhé", { error: true });
          }
        });

        actions.append(saveBtn, copyBtn);
        msgEl.appendChild(actions);
      }
    }

    chatMessagesEl.appendChild(msgEl);
  });
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function getDailyDataForChat() {
  const dailyTotals = state.dailyTotals[state.currentDate] || { calories: 0, protein: 0, carb: 0, fat: 0 };
  const dailyWeight = state.dailyWeight[state.currentDate];
  
  // Lấy thêm mục tiêu (Target)
  const targets = state.macroSettings; 

  let dataString = `Dữ liệu dinh dưỡng ngày ${formatDate(state.currentDate)}:\n`;
  
  // Thông tin Calo
  dataString += `- Calo: Đã ăn ${dailyTotals.calories} / Mục tiêu ${targets.targetCalories} kcal.\n`;
  
  // Thông tin Macro
  dataString += `- Protein: ${dailyTotals.protein}g / ${targets.targetProtein}g.\n`;
  dataString += `- Carb: ${dailyTotals.carb}g / ${targets.targetCarb}g.\n`;
  dataString += `- Fat: ${dailyTotals.fat}g / ${targets.targetFat}g.\n`;

  // Thông tin cân nặng
  if (dailyWeight !== undefined) {
    dataString += `- Cân nặng ghi nhận hôm nay: ${dailyWeight} kg.\n`;
  } else {
    dataString += `- Chưa ghi nhận cân nặng hôm nay.\n`;
  }
  
  return dataString;
}

function buildCleanGeminiContents(historyWithoutLoading) {
  const clean = [];
  for (let i = 0; i < historyWithoutLoading.length; i++) {
    const msg = historyWithoutLoading[i];
    if (!msg || !Array.isArray(msg.parts)) continue;
    const text = msg.parts.map((p) => p.text || "").join("");
    const isErr = Boolean(msg.isError) || (msg.role === "model" && text.startsWith("Lỗi: "));
    if (isErr) {
      // Drop the preceding user turn if it only led to this error
      if (clean.length && clean[clean.length - 1].role === "user") {
        clean.pop();
      }
      continue;
    }
    const role = msg.role === "model" ? "model" : "user";
    if (clean.length && clean[clean.length - 1].role === role) {
      clean[clean.length - 1].parts.push({ text });
    } else {
      clean.push({ role, parts: [{ text }] });
    }
  }
  return clean;
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("File không phải ảnh hợp lệ"));
      img.onload = () => {
        const makeJpeg = (maxDim, quality) => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          return canvas.toDataURL("image/jpeg", quality);
        };
        const fullDataUrl = makeJpeg(1024, 0.8);
        const thumbDataUrl = makeJpeg(220, 0.7);
        resolve({
          mimeType: "image/jpeg",
          base64: fullDataUrl.split(",")[1],
          thumbDataUrl
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function clearPendingChatImage() {
  pendingChatImage = null;
  chatImageInput.value = "";
  chatImagePreviewEl.hidden = true;
  chatImagePreviewThumbEl.innerHTML = "";
}

chatImageBtn.addEventListener("click", () => chatImageInput.click());
clearChatImageBtn.addEventListener("click", clearPendingChatImage);

chatImageInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    pendingChatImage = await compressImageFile(file);
    chatImagePreviewThumbEl.innerHTML = "";
    const img = document.createElement("img");
    img.src = pendingChatImage.thumbDataUrl;
    img.alt = "Ảnh món ăn đã chọn";
    chatImagePreviewThumbEl.appendChild(img);
    chatImagePreviewEl.hidden = false;
    chatInputEl.focus();
  } catch (err) {
    console.error(err);
    showToast(err.message || "Không xử lý được ảnh", { error: true });
    clearPendingChatImage();
  }
});

async function sendMessageToGemini(userMessage) {
  if (!geminiApiKey) {
    renderChatKeyNotice();
    chatInputEl.focus();
    return;
  }
  const trimmedMsg = (userMessage || "").trim();
  const imageToSend = pendingChatImage;
  if (!trimmedMsg && !imageToSend) return;

  const displayMsg = trimmedMsg || "Phân tích dinh dưỡng ảnh món ăn này theo mẫu tạo món thủ công";

  // 1. Hiển thị tin nhắn người dùng lên giao diện ngay lập tức
  const userEntry = { role: "user", parts: [{ text: displayMsg }] };
  if (imageToSend) userEntry.imageThumb = imageToSend.thumbDataUrl;
  state.chatHistory.push(userEntry);
  renderChatHistory();
  chatInputEl.value = "";
  clearPendingChatImage();

  // 2. Hiển thị tin nhắn "Đang suy nghĩ..."
  const loadingMessage = { role: "model", parts: [{ text: "Đang suy nghĩ..." }] };
  state.chatHistory.push(loadingMessage);
  renderChatHistory();

  try {
    const currentNutritionData = getDailyDataForChat();
    const systemInstruction = {
      parts: [{
        text: [
          "Bạn là một chuyên gia dinh dưỡng cá nhân (PT) thân thiện và nghiêm khắc khi cần.",
          "",
          `DỮ LIỆU CỦA TÔI HÔM NAY (${formatDate(state.currentDate)}):`,
          currentNutritionData,
          "NHIỆM VỤ CỦA BẠN:",
          "1. Trả lời câu hỏi dựa trên số liệu trên.",
          "2. Nếu tôi hỏi 'tôi nên ăn gì nữa', hãy tính toán lượng macro còn thiếu (Mục tiêu - Đã ăn) và gợi ý món ăn cụ thể.",
          "3. Đưa ra lời khuyên ngắn gọn, súc tích.",
          "4. KHI TÔI GỬI ẢNH MÓN ĂN (hoặc nhờ trích xuất thông tin món để tạo món thủ công): ước tính dinh dưỡng cho 100 g (hoặc khẩu phần nhìn thấy nếu có ghi rõ) và BẮT BUỘC trả lời đúng định dạng sau, không thêm ký tự thừa ở đầu dòng:",
          "Tên món",
          "Loại: Đạm | Tinh bột | Rau củ | Gia vị (chỉ chọn đúng 1 trong 4 nhóm này)",
          "Lượng: 100 g",
          "Calories: <số> kcal",
          "Protein: <số> g",
          "Carbonhydrate: <số> g",
          "Fat: <số> g",
          "Natri: <số> mg"
        ].join("\n")
      }]
    };

    const historyToSend = state.chatHistory.slice(0, -1);
    const contents = buildCleanGeminiContents(historyToSend);
    if (imageToSend && contents.length) {
      contents[contents.length - 1].parts.push({
        inline_data: {
          mime_type: imageToSend.mimeType,
          data: imageToSend.base64
        }
      });
    }

    const candidateModels = [
      geminiModel,
      ...GEMINI_FALLBACK_MODELS.filter((m) => m !== geminiModel)
    ];

    let data = null;
    let usedModel = geminiModel;
    let last404Message = "";

    for (const modelName of candidateModels) {
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: systemInstruction,
          contents
        })
      });

      if (response.ok) {
        data = await response.json();
        usedModel = modelName;
        break;
      }

      let errMsg = response.statusText;
      try {
        const errorData = await response.json();
        errMsg = errorData.error?.message || errMsg;
      } catch {}

      if (response.status === 404) {
        last404Message = `Gemini API error: 404 (${modelName}) - ${errMsg}`;
        continue;
      }

      throw new Error(`Gemini API error: ${response.status} - ${errMsg}`);
    }

    if (!data) {
      throw new Error(last404Message || "Không tìm thấy model Gemini khả dụng. Hãy kiểm tra tên model trong tab Hồ sơ.");
    }

    if (usedModel !== geminiModel) {
      geminiModel = saveGeminiModel(usedModel);
      if (geminiModelInput) geminiModelInput.value = geminiModel;
      showToast(`Đã tự chuyển sang model ${geminiModel}`);
    }

    const botResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || "Xin lỗi, tôi không thể tạo phản hồi lúc này.";

    state.chatHistory.pop();
    state.chatHistory.push({ role: "model", parts: [{ text: botResponse }] });

    saveState();
    renderChatHistory();
  } catch (error) {
    console.error("Lỗi:", error);
    state.chatHistory.pop();
    state.chatHistory.push({ role: "model", isError: true, parts: [{ text: `Lỗi: ${error.message}` }] });
    saveState();
    renderChatHistory();
  }
}

saveGeminiModelBtn.addEventListener("click", () => {
  geminiModel = saveGeminiModel(geminiModelInput.value);
  geminiModelInput.value = geminiModel;
  showToast(`Đã lưu model: ${geminiModel}`);
});

saveGeminiKeyBtn.addEventListener("click", () => {
  const key = (geminiApiKeyInput.value || "").trim();
  geminiApiKey = key;
  saveGeminiKey(key);
  updateGeminiStatus();
  renderChatKeyNotice();
  showToast(key ? "Đã lưu Gemini API key" : "Đã xoá Gemini API key");
});

sendChatBtn.addEventListener("click", () => {
  sendMessageToGemini(chatInputEl.value);
});

chatInputEl.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    sendMessageToGemini(chatInputEl.value);
  }
});

// New: Event listener for Refresh Chat button
refreshChatBtn.addEventListener("click", async () => {
  if (!state.chatHistory.length) return;
  if (await confirmAction("Xoá toàn bộ lịch sử trò chuyện?", "Xoá lịch sử")) {
    state.chatHistory = [];
    saveState();
    renderChatHistory();
    chatInputEl.value = "";
    showToast("Đã xoá cuộc trò chuyện");
  }
});


function renderAll() {
  renderDateSheet();
  renderFirstRun();
  renderTDEE();
  renderMacro();
  renderFoodList();
  renderMenuCount();
  if (currentView === "history") renderDailyChart();
  renderDailyWeightInput();
  renderCalendar();
  renderChatKeyNotice();
  renderChatHistory();
}

(function init() {
  const today = getLocalISOString(new Date()); // Use local ISO string for today's date

  // Remove built-in foods the user previously deleted from menu
  if (deletedFoodIds.size) {
    FOOD_DATABASE = FOOD_DATABASE.filter((f) => !deletedFoodIds.has(f.id));
  }

  // Load custom foods first
  const customFoods = loadCustomFoodsFromStorage();
  if (customFoods.length) {
    const existingIds = new Set(FOOD_DATABASE.map((f) => f.id));
    customFoods.forEach((cf) => {
      if (!existingIds.has(cf.id)) FOOD_DATABASE.push(cf);
    });
  }

  // Handle new day logic for current date
  if (state.currentDate && state.currentDate !== today) {
    // It's a new day, ensure previous day's totals are saved
    // This is handled by recalcTotals() when food is added, but ensure it's there if no food was added
    if (!state.dailyTotals[state.currentDate]) {
      state.dailyTotals[state.currentDate] = { calories: 0, protein: 0, carb: 0, fat: 0 };
    }
    // Set current date to today, but don't clear foodEntries for today automatically
    // The user will see an empty list for today until they add food.
    state.currentDate = today;
    state.calendarViewDate = today; // Also reset calendar view to today's month
    // Clear chat history on new day to avoid stale data context
    state.chatHistory = defaultState.chatHistory;
    saveState(); // Save the state with updated dailyTotals and new current date
  } else if (!state.currentDate) {
    // First time load or old state without currentDate
    state.currentDate = today;
    state.calendarViewDate = today;
    saveState();
  }

  if (!state.profile.tdee || !state.profile.targetCalories) {
    updateProfileFromInputs();
    calculateTDEEAndUpdateState();
    applyMacroFromPerKg();
  }
  // Backfill foodUsage from existing logged entries if empty
  if (Object.keys(foodUsage).length === 0) {
    let seeded = false;
    Object.values(state.foodEntries || {}).forEach((entries) => {
      if (!Array.isArray(entries)) return;
      entries.forEach((e) => {
        if (e && e.foodId) {
          foodUsage[e.foodId] = (foodUsage[e.foodId] || 0) + 1;
          seeded = true;
        }
      });
    });
    if (seeded) saveFoodUsage();
  }

  recalcTotals();
  syncInputsFromState();
  populateFoodSelect();
  showView("today");
  renderAll();
})();
