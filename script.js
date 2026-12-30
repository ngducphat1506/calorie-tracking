const STORAGE_KEY = "tdee_food_tracker_state_v1";
const USDA_KEY_STORAGE = "tdee_usda_api_key_v1";
const CUSTOM_FOOD_STORAGE = "tdee_custom_foods_v1";
const DELETED_FOOD_STORAGE = "tdee_deleted_foods_v1";
const GEMINI_KEY_STORAGE = "tdee_gemini_api_key_v1"; // New: Gemini API key storage
const LANG_STORAGE = "tdee_app_lang_v1";
const GEMINI_MODEL_STORAGE = "tdee_gemini_model_v1";
const QWEN_KEY_STORAGE = "tdee_qwen_api_key_v1";
const QWEN_MODEL_STORAGE = "tdee_qwen_model_v1";
const QWEN_ENDPOINT_STORAGE = "tdee_qwen_endpoint_v1";
const AI_PROVIDER_STORAGE = "tdee_ai_provider_v1";
const GEMINI_CHAT_HISTORY_STORAGE = "tdee_gemini_chat_history_v1"; // New: Gemini chat history storage
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_QWEN_MODEL = "qwen-plus";
const DEFAULT_QWEN_ENDPOINT = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions";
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
const CATEGORY_LABELS_VI = { protein: "Đạm", carb: "Tinh bột", veg: "Rau củ", spice: "Gia vị" };
const CATEGORY_LABELS_EN = { protein: "Protein", carb: "Carbs", veg: "Vegetables", spice: "Seasonings" };
let currentLang = (() => {
  try {
    return localStorage.getItem(LANG_STORAGE) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
})();
const isEn = () => currentLang === "en";
const getLocale = () => (isEn() ? "en-US" : "vi-VN");
const CATEGORY_LABELS = new Proxy(CATEGORY_LABELS_VI, {
  get(_, prop) {
    return (isEn() ? CATEGORY_LABELS_EN : CATEGORY_LABELS_VI)[prop];
  }
});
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
const BUILTIN_FOOD_SNAPSHOT = FOOD_DATABASE.map((f) => ({ ...f }));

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
  mealPlans: {}, // Stores generated daily meal plans, keyed by date
  savedMeals: [], // Stores reusable named meals
  macroTargetSource: "profile", // "profile" (TDEE) | "plan" (Meal Plan)
  planSummaryLayout: "top", // "top" | "left" | "right"
  customMealSplits: {}, // { [mealCount]: number[] } percentages summing to 100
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
const macroSourceBtns = document.querySelectorAll("#macroSourceSwitch .seg");

const foodListEl = document.getElementById("foodList");
const foodSearchInput = document.getElementById("foodSearch");
const foodUnitEl = document.getElementById("foodUnit");
const addFoodSubmit = document.getElementById("addFoodSubmit");
const foodAmountInput = document.getElementById("foodAmount");
const foodBaseInfo = document.getElementById("foodBaseInfo");
const foodForm = document.getElementById("foodForm");
const entryListEl = document.getElementById("entryList");
const entryEmptyEl = document.getElementById("entryEmpty");
let selectedFoodId = null;
let pendingMealAddIndex = null;

const resetDayBtn = document.getElementById("resetDayBtn");
const resetAllBtn = document.getElementById("resetAllBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn"); // New: Export CSV button
const exportBackupBtn = document.getElementById("exportBackupBtn");
const importBackupBtn = document.getElementById("importBackupBtn");
const importBackupInput = document.getElementById("importBackupInput");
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

// Gemini & Qwen AI elements
const aiProviderSelect = document.getElementById("aiProviderSelect");
const geminiApiFieldsEl = document.getElementById("geminiApiFields");
const qwenApiFieldsEl = document.getElementById("qwenApiFields");
const geminiApiKeyInput = document.getElementById("geminiApiKey");
const saveGeminiKeyBtn = document.getElementById("saveGeminiKeyBtn");
const geminiModelInput = document.getElementById("geminiModel");
const saveGeminiModelBtn = document.getElementById("saveGeminiModelBtn");
const geminiStatusEl = document.getElementById("geminiStatus");
const qwenApiKeyInput = document.getElementById("qwenApiKey");
const saveQwenKeyBtn = document.getElementById("saveQwenKeyBtn");
const qwenModelInput = document.getElementById("qwenModel");
const saveQwenModelBtn = document.getElementById("saveQwenModelBtn");
const qwenStatusEl = document.getElementById("qwenStatus");
const qwenEndpointSelect = document.getElementById("qwenEndpoint");
const saveQwenEndpointBtn = document.getElementById("saveQwenEndpointBtn");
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
const saveMealDialog = document.getElementById("saveMealDialog");
const saveMealDialogTitleEl = document.getElementById("saveMealDialogTitle");
const saveMealForm = document.getElementById("saveMealForm");
const saveMealNameInput = document.getElementById("saveMealNameInput");
const saveMealSubmitBtn = document.getElementById("saveMealSubmitBtn");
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
let qwenApiKey = loadQwenKey();
let qwenModel = loadQwenModel();
let qwenEndpoint = loadQwenEndpoint();
let aiProvider = loadAiProvider();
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
  const enModeLabels = {
    recomp: "Body recomposition",
    fat_loss: "Fat loss",
    weight_loss: "Aggressive weight loss",
    muscle_gain: "Muscle gain",
    weight_gain: "Weight gain",
    high_protein_low_carb: "High Protein - Low Carb",
    custom: "Custom"
  };
  trainingModeLabelEl.textContent = isEn() ? (enModeLabels[modeKey] || cfg.label) : cfg.label;
}

function getActiveDailyMacroTargets() {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  const hasPlan = Boolean(plan && Array.isArray(plan.meals) && plan.meals.length > 0);
  const usePlan = state.macroTargetSource === "plan" && hasPlan;

  if (usePlan) {
    const totals = computePlanTotals(plan);
    return {
      source: "plan",
      hasPlan: true,
      targetCalories: Math.round(totals.calories),
      targetProtein: Math.round(totals.protein),
      targetCarb: Math.round(totals.carb),
      targetFat: Math.round(totals.fat)
    };
  }

  return {
    source: "profile",
    hasPlan,
    targetCalories: state.macroSettings.targetCalories || 0,
    targetProtein: state.macroSettings.targetProtein || 0,
    targetCarb: state.macroSettings.targetCarb || 0,
    targetFat: state.macroSettings.targetFat || 0
  };
}

macroSourceBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const src = btn.dataset.macroSource;
    if (src === "plan") {
      const plan = state.mealPlans && state.mealPlans[state.currentDate];
      if (!plan || !plan.meals || !plan.meals.length) {
        showToast("Chưa có thực đơn cho ngày này");
        return;
      }
    }
    state.macroTargetSource = src === "plan" ? "plan" : "profile";
    saveState();
    renderMacro();
  });
});

function renderMacro() {
  const activeTargets = getActiveDailyMacroTargets();
  const tCals = activeTargets.targetCalories;
  const tP = activeTargets.targetProtein;
  const tC = activeTargets.targetCarb;
  const tF = activeTargets.targetFat;

  macroSourceBtns.forEach((btn) => {
    const src = btn.dataset.macroSource;
    const isPlanBtn = src === "plan";
    btn.disabled = isPlanBtn && !activeTargets.hasPlan;
    btn.classList.toggle("active", src === activeTargets.source);
    if (isPlanBtn && !activeTargets.hasPlan) {
      btn.title = "Tạo thực đơn cho ngày này để bật";
    } else {
      btn.removeAttribute("title");
    }
  });

  const currentDayTotals = state.dailyTotals[state.currentDate] || { calories: 0, protein: 0, carb: 0, fat: 0 };
  const cals = currentDayTotals.calories;
  const p = currentDayTotals.protein;
  const c = currentDayTotals.carb;
  const f = currentDayTotals.fat;

  const fmt = (n) => Math.round(n).toLocaleString(getLocale());
  const sourceSuffix = activeTargets.source === "plan" ? (isEn() ? " (Meal Plan)" : " (Thực đơn)") : "";
  caloriesSummaryEl.textContent = isEn()
    ? `Eaten ${fmt(cals)} / ${fmt(tCals)} kcal${sourceSuffix}`
    : `Đã ăn ${fmt(cals)} / ${fmt(tCals)} kcal${sourceSuffix}`;
  const remaining = Math.round(tCals - cals);
  const over = remaining < 0;
  remainingLabelEl.textContent = over
    ? (isEn() ? "Over target" : "Vượt mục tiêu")
    : (isEn() ? "Remaining" : "Còn lại");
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

function restoreAddFoodDialogLabels() {
  const addFoodH2 = document.getElementById("addFoodTitle");
  if (addFoodH2 && addFoodH2.firstChild && addFoodH2.firstChild.nodeType === 3) {
    addFoodH2.firstChild.textContent = isEn() ? "Add food · " : "Thêm món · ";
  }
  if (addFoodDateEl) addFoodDateEl.textContent = formatDate(state.currentDate);
  if (addFoodSubmit) addFoodSubmit.textContent = isEn() ? "Add to day" : "Thêm vào ngày";
}

function openAddFoodForMeal(mealIdx) {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  const meal = plan && plan.meals && plan.meals[mealIdx];
  if (!meal) return;

  pendingMealAddIndex = mealIdx;
  const addFoodH2 = document.getElementById("addFoodTitle");
  if (addFoodH2 && addFoodH2.firstChild && addFoodH2.firstChild.nodeType === 3) {
    addFoodH2.firstChild.textContent = isEn() ? "Add to · " : "Thêm vào · ";
  }
  if (addFoodDateEl) addFoodDateEl.textContent = meal.name;
  if (addFoodSubmit) addFoodSubmit.textContent = isEn() ? "Add to meal" : "Thêm vào bữa này";

  foodSearchInput.value = "";
  setAddFoodMode("pick");
  populateFoodSelect();
  const selected = getSelectedFood();
  if (selected) foodAmountInput.value = selected.baseAmount;
  updateFoodBaseInfo();
  openDialog(addFoodDialog);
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

  if (pendingMealAddIndex !== null) {
    const targetMealIdx = pendingMealAddIndex;
    const plan = state.mealPlans && state.mealPlans[state.currentDate];
    const meal = plan && plan.meals && plan.meals[targetMealIdx];
    closeDialog(addFoodDialog);
    if (!meal) return;

    const newItem = calcEntryNutrition(food, amount);
    meal.items.push(newItem);
    const addedAt = meal.items.length - 1;
    saveState();
    renderMealPlanResult(plan);
    renderMacro();

    showToast(
      isEn()
        ? `Added ${food.name} (${round1(amount)}${newItem.unit}) to ${meal.name}`
        : `Đã thêm ${food.name} (${round1(amount)}${newItem.unit}) vào ${meal.name}`,
      {
        actionLabel: isEn() ? "Undo" : "Hoàn tác",
        onAction: () => {
          const curIdx = meal.items.indexOf(newItem);
          if (curIdx !== -1) meal.items.splice(curIdx, 1);
          else if (meal.items[addedAt] && meal.items[addedAt].foodId === food.id) meal.items.splice(addedAt, 1);
          saveState();
          renderMealPlanResult(plan);
          renderMacro();
        }
      }
    );
    return;
  }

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

function parseManualFoodList(raw) {
  const text = String(raw || "")
    .replace(/```[a-z]*\r?\n?/gi, "")
    .replace(/```/g, "")
    .trim();
  if (!text) return [];

  const isFieldLine = (line) => {
    const colonIdx = line.indexOf(":");
    const hasColon = colonIdx > 0;
    const key = hasColon ? normalizeVi(line.slice(0, colonIdx)) : "";
    const fullNorm = normalizeVi(line);
    if (hasColon && /^(ten|ten mon|mon|name|food|loai|nhom|danh muc|phan loai|category|type|luong|khau phan|dinh luong|khoi luong|serving|amount|weight)$/.test(key)) {
      return true;
    }
    return /^(calories|calorie|calo|kcal|nang luong|energy|protein|chat dam|dam|carbonhydrate|carbohydrate|carbohydrates|carbs|carb|tinh bot|duong bot|glucid|fat|chat beo|beo|lipid|natri|sodium|na|muoi)\b/.test(key || fullNorm);
  };

  // Split by blank lines first, then also split if a second dish starts without a blank line
  const roughBlocks = text.split(/\r?\n\s*\r?\n+/).map((b) => b.trim()).filter(Boolean);
  const blocks = [];
  roughBlocks.forEach((block) => {
    const lines = block.split(/\r?\n/).map((l) => l.replace(/^[\s\-•*·]+/, "").trim()).filter(Boolean);
    let current = [];
    let fieldCount = 0;
    lines.forEach((line) => {
      const colonIdx = line.indexOf(":");
      const key = colonIdx > 0 ? normalizeVi(line.slice(0, colonIdx)) : "";
      const isNameStart = !isFieldLine(line) || (colonIdx > 0 && /^(ten|ten mon|mon|name|food)$/.test(key));
      if (isNameStart && fieldCount >= 3 && current.length) {
        blocks.push(current.join("\n"));
        current = [line];
        fieldCount = 0;
      } else {
        current.push(line);
        if (isFieldLine(line)) fieldCount++;
      }
    });
    if (current.length) blocks.push(current.join("\n"));
  });

  return blocks
    .map((b) => parseManualFoodText(b))
    .filter((p) => p && p.name && p.matchedFields >= 3);
}

function formatParsedFoodText(parsed) {
  return [
    parsed.name,
    `Loại: ${CATEGORY_LABELS[parsed.category]}`,
    `Lượng: ${parsed.baseAmount} ${parsed.unit}`,
    `Calories: ${parsed.calories} kcal`,
    `Protein: ${parsed.protein} g`,
    `Carbonhydrate: ${parsed.carb} g`,
    `Fat: ${parsed.fat} g`,
    `Natri: ${parsed.sodium} mg`
  ].join("\n");
}

function saveParsedFoodsBatch(items, { switchToPick = false } = {}) {
  let added = 0;
  let skipped = 0;
  let lastAdded = null;

  items.forEach((p, idx) => {
    const name = String(p.name || "").trim();
    const baseAmount = Number(p.baseAmount) || 100;
    const unit = String(p.unit || "g").trim() || "g";
    if (!name || baseAmount <= 0) return;

    const exists = FOOD_DATABASE.some(
      (f) => f.name.toLowerCase() === name.toLowerCase() && f.baseAmount === baseAmount && f.unit === unit
    );
    if (exists) {
      skipped++;
      return;
    }

    const newFood = normalizeFood({
      id: `manual_${Date.now()}_${idx}_${Math.random().toString(16).slice(2, 6)}`,
      name,
      baseAmount,
      unit,
      calories: Math.round(Number(p.calories) || 0),
      protein: Number((Number(p.protein) || 0).toFixed(1)),
      carb: Number((Number(p.carb) || 0).toFixed(1)),
      fat: Number((Number(p.fat) || 0).toFixed(1)),
      sodium: Number((Number(p.sodium) || 0).toFixed(1)),
      category: p.category
    });

    FOOD_DATABASE.push(newFood);
    added++;
    lastAdded = newFood;
  });

  if (added > 0) {
    saveCustomFoodsToStorage();
    if (lastAdded) showFoodCategory(lastAdded);
    renderMenuCount();
    if (switchToPick) setAddFoodMode("pick");
  }

  return { added, skipped, lastAdded };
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
    const items = parseManualFoodList(manualFoodPasteInput.value);
    if (items.length > 1) {
      applyParsedManualFood(items[0]);
      showToast(`Đã nhận diện ${items.length} món — bấm "Phân tích & lưu ngay" để lưu tất cả`);
      return;
    }
    const parsed = items[0] || parseManualFoodText(manualFoodPasteInput.value);
    if (parsed && (parsed.name || parsed.matchedFields > 0)) {
      applyParsedManualFood(parsed);
      showToast(`Đã nhận diện "${parsed.name || "món mới"}" · ${CATEGORY_LABELS[parsed.category]}`);
    }
  }, 0);
});

parseManualFoodBtn.addEventListener("click", () => {
  const items = parseManualFoodList(manualFoodPasteInput.value);
  const parsed = items[0] || parseManualFoodText(manualFoodPasteInput.value);
  if (!parsed || (!parsed.name && parsed.matchedFields === 0)) {
    showToast("Chưa nhận diện được thông tin món ăn", { error: true });
    return;
  }
  applyParsedManualFood(parsed);
  showToast(
    items.length > 1
      ? `Đã điền món đầu ("${parsed.name}"). Có tổng ${items.length} món — bấm "Phân tích & lưu ngay" để lưu hết.`
      : `Đã điền "${parsed.name || "món mới"}" vào form (${CATEGORY_LABELS[parsed.category]})`
  );
});

parseAndAddFoodBtn.addEventListener("click", () => {
  const items = parseManualFoodList(manualFoodPasteInput.value);
  if (items.length > 1) {
    const { added, skipped } = saveParsedFoodsBatch(items, { switchToPick: true });
    if (added > 0) {
      manualFoodPasteInput.value = "";
      showToast(`Đã lưu ${added} món vào menu${skipped ? ` (bỏ qua ${skipped} trùng)` : ""}`);
    } else {
      showToast("Tất cả các món đã có trong danh sách");
    }
    return;
  }
  const parsed = items[0] || parseManualFoodText(manualFoodPasteInput.value);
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
    usdaStatusEl.textContent = isEn() ? "API key configured" : "Đã cấu hình API key";
    usdaStatusEl.classList.add("ok");
    usdaStatusEl.classList.remove("warn");
  } else {
    usdaStatusEl.textContent = isEn() ? "Not configured" : "Chưa cấu hình";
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
    return;
  }

  const plan = state.mealPlans && state.mealPlans[date];
  const entryMealMap = new Map();
  if (plan && Array.isArray(plan.meals)) {
    plan.meals.forEach((m, idx) => {
      const info = getMealBadgeInfo(plan.meals, idx);
      if (Array.isArray(m.loggedEntryIds)) {
        m.loggedEntryIds.forEach((id) => {
          entryMealMap.set(id, { ...info, name: m.name || "" });
        });
      }
    });
  }

  entries.forEach((e, index) => {
    const li = document.createElement("li");
    li.className = "entry";

    const mappedMeal = entryMealMap.get(e.id);
    const badgeLabel = mappedMeal
      ? mappedMeal.label
      : e.mealBadge
        ? String(e.mealBadge)
        : (Number.isInteger(e.mealNumber) && e.mealNumber > 0 ? String(e.mealNumber) : "");
    const isExtraBadge = Boolean((mappedMeal && mappedMeal.isExtra) || e.isExtraMeal || badgeLabel.includes("+"));
    const mealLabel = (mappedMeal && mappedMeal.name) || e.mealName || "";

    if (badgeLabel) {
      li.classList.add("has-meal-badge");
      const badge = document.createElement("span");
      badge.className = `entry-meal-badge num${isExtraBadge ? " is-extra" : ""}`;
      badge.textContent = badgeLabel;
      const badgeDesc = isEn()
        ? `${isExtraBadge ? "Extra meal" : "Meal"} ${badgeLabel}${mealLabel ? ` · ${mealLabel}` : ""}`
        : `${isExtraBadge ? "Bữa phụ" : "Bữa"} ${badgeLabel}${mealLabel ? ` · ${mealLabel}` : ""}`;
      badge.title = badgeDesc;
      badge.setAttribute("aria-label", badgeDesc);
      li.appendChild(badge);
    }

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
      mealPlans: parsed.mealPlans || {},
      savedMeals: Array.isArray(parsed.savedMeals) ? parsed.savedMeals : [],
      macroTargetSource: parsed.macroTargetSource === "plan" ? "plan" : "profile",
      planSummaryLayout: ["top", "left", "right"].includes(parsed.planSummaryLayout) ? parsed.planSummaryLayout : "top",
      customMealSplits: parsed.customMealSplits && typeof parsed.customMealSplits === "object" ? parsed.customMealSplits : {},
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

  qwenApiKeyInput.value = qwenApiKey;
  qwenModelInput.value = qwenModel;
  qwenEndpointSelect.value = qwenEndpoint;
  updateQwenStatus();
  renderAiProviderFields();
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
    currentDailyWeightDisplay.textContent = isEn()
      ? `Weight for selected day: ${currentWeight} kg`
      : `Cân nặng hôm nay: ${currentWeight} kg`;
  } else {
    dailyWeightInput.value = "";
    currentDailyWeightDisplay.textContent = isEn()
      ? "Weight for selected day: - kg"
      : "Cân nặng hôm nay: - kg";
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

// Full Settings & Data Backup (Export / Import JSON)
function exportFullBackupToJson() {
  const customFoods = FOOD_DATABASE
    .filter((f) => f.id.startsWith("usda_") || f.id.startsWith("manual_"))
    .map((f) => normalizeFood({ ...f }));

  const payload = {
    version: 1,
    type: "calorie_tracker_backup",
    exportedAt: new Date().toISOString(),
    state,
    customFoods,
    deletedFoodIds: Array.from(deletedFoodIds),
    foodUsage,
    settings: {
      lang: currentLang,
      aiProvider,
      usdaApiKey,
      geminiApiKey,
      geminiModel,
      qwenApiKey,
      qwenModel,
      qwenEndpoint
    }
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", `calorie_tracker_settings_${getLocalISOString(new Date())}.json`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast(isEn() ? "Exported all settings & data" : "Đã xuất toàn bộ cài đặt & dữ liệu");
}

async function importFullBackupFromFile(file) {
  let parsed;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    showToast(isEn() ? "Invalid JSON backup file" : "File cài đặt không phải JSON hợp lệ", { error: true });
    return;
  }

  if (!parsed || typeof parsed !== "object" || (!parsed.state && !parsed.settings)) {
    showToast(isEn() ? "Unrecognized settings backup format" : "File không đúng định dạng sao lưu cài đặt", { error: true });
    return;
  }

  const ok = await confirmAction(
    isEn()
      ? "Replace current settings, API keys, menu, meal plans and history with this backup?"
      : "Ghi đè cài đặt, API key, menu, thực đơn và lịch sử hiện tại bằng file sao lưu này?",
    isEn() ? "Import" : "Nhập cài đặt"
  );
  if (!ok) return;

  // 1. Restore state
  if (parsed.state && typeof parsed.state === "object") {
    const p = parsed.state;
    state = {
      profile: { ...defaultState.profile, ...(p.profile || {}) },
      macroSettings: { ...defaultState.macroSettings, ...(p.macroSettings || {}) },
      foodEntries: p.foodEntries && typeof p.foodEntries === "object" ? p.foodEntries : {},
      dailyTotals: p.dailyTotals && typeof p.dailyTotals === "object" ? p.dailyTotals : {},
      dailyWeight: p.dailyWeight && typeof p.dailyWeight === "object" ? p.dailyWeight : {},
      mealPlans: p.mealPlans && typeof p.mealPlans === "object" ? p.mealPlans : {},
      savedMeals: Array.isArray(p.savedMeals) ? p.savedMeals : [],
      macroTargetSource: p.macroTargetSource === "plan" ? "plan" : "profile",
      planSummaryLayout: ["top", "left", "right"].includes(p.planSummaryLayout) ? p.planSummaryLayout : "top",
      customMealSplits: p.customMealSplits && typeof p.customMealSplits === "object" ? p.customMealSplits : {},
      currentDate: p.currentDate || getLocalISOString(new Date()),
      calendarViewDate: p.calendarViewDate || getLocalISOString(new Date()),
      collapseStates: { ...defaultState.collapseStates, ...(p.collapseStates || {}) },
      geminiApiKey: p.geminiApiKey || "",
      chatHistory: Array.isArray(p.chatHistory) ? p.chatHistory : [],
      profileConfirmed: Boolean(p.profileConfirmed)
    };
    saveState();
  }

  // 2. Restore deleted built-in foods & custom foods
  deletedFoodIds = new Set(Array.isArray(parsed.deletedFoodIds) ? parsed.deletedFoodIds : []);
  saveDeletedFoodIds();

  FOOD_DATABASE = BUILTIN_FOOD_SNAPSHOT
    .filter((f) => !deletedFoodIds.has(f.id))
    .map((f) => normalizeFood({ ...f }));

  if (Array.isArray(parsed.customFoods)) {
    const existingIds = new Set(FOOD_DATABASE.map((f) => f.id));
    parsed.customFoods.forEach((cf) => {
      if (cf && cf.id && cf.name && !existingIds.has(cf.id)) {
        FOOD_DATABASE.push(normalizeFood({ ...cf }));
        existingIds.add(cf.id);
      }
    });
  }
  saveCustomFoodsToStorage();

  // 3. Restore food usage
  if (parsed.foodUsage && typeof parsed.foodUsage === "object") {
    foodUsage = { ...parsed.foodUsage };
    saveFoodUsage();
  }

  // 4. Restore API keys, models, provider, language
  if (parsed.settings && typeof parsed.settings === "object") {
    const s = parsed.settings;
    if ("usdaApiKey" in s) { usdaApiKey = String(s.usdaApiKey || "").trim(); saveUsdaKey(usdaApiKey); }
    if ("geminiApiKey" in s) { geminiApiKey = String(s.geminiApiKey || "").trim(); saveGeminiKey(geminiApiKey); }
    if ("geminiModel" in s) { geminiModel = saveGeminiModel(s.geminiModel); }
    if ("qwenApiKey" in s) { qwenApiKey = String(s.qwenApiKey || "").trim(); saveQwenKey(qwenApiKey); }
    if ("qwenModel" in s) { qwenModel = saveQwenModel(s.qwenModel); }
    if ("qwenEndpoint" in s) { qwenEndpoint = saveQwenEndpoint(s.qwenEndpoint); }
    if ("aiProvider" in s) { aiProvider = saveAiProvider(s.aiProvider); }
    if ("lang" in s) { currentLang = s.lang === "en" ? "en" : "vi"; }
  }

  recalcTotals();
  syncInputsFromState();
  applyLanguage(currentLang, { rerender: true });
  showToast(isEn() ? "Restored all settings & data" : "Đã khôi phục toàn bộ cài đặt & dữ liệu");
}

exportBackupBtn.addEventListener("click", exportFullBackupToJson);
importBackupBtn.addEventListener("click", () => importBackupInput.click());
importBackupInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    await importFullBackupFromFile(file);
  } finally {
    importBackupInput.value = "";
  }
});

// Export & Import Menu (JSON)
function renderMenuCount() {
  if (!menuCountHintEl) return;
  const total = FOOD_DATABASE.length;
  const custom = FOOD_DATABASE.filter((f) => f.id.startsWith("usda_") || f.id.startsWith("manual_")).length;
  const builtin = total - custom;
  menuCountHintEl.textContent = isEn()
    ? `Currently ${total} items in menu (${builtin} built-in, ${custom} custom).`
    : `Hiện có ${total} món trong menu (${builtin} mặc định, ${custom} tự thêm).`;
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
const MONTH_NAMES_VI = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];
const MONTH_NAMES_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const MONTH_NAMES = new Proxy(MONTH_NAMES_VI, {
  get(_, prop) {
    return (isEn() ? MONTH_NAMES_EN : MONTH_NAMES_VI)[prop];
  }
});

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

const WEEKDAY_NAMES_VI = [
  "Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"
];
const WEEKDAY_NAMES_EN = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
];
const WEEKDAY_NAMES = new Proxy(WEEKDAY_NAMES_VI, {
  get(_, prop) {
    return (isEn() ? WEEKDAY_NAMES_EN : WEEKDAY_NAMES_VI)[prop];
  }
});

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
  if (name === "plan") {
    renderMealPlanView();
  } else {
    updatePlanStickyVisibility(false);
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
  if ([addFoodDialog, chatDialog, confirmDialog, saveMealDialog].some((d) => d && d.open)) return;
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
      pendingMealAddIndex = null;
      restoreAddFoodDialogLabels();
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

[addFoodDialog, chatDialog, confirmDialog, saveMealDialog].forEach((dlg) => {
  if (!dlg) return;
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) closeDialog(dlg);
  });
  dlg.addEventListener("close", () => {
    if (dlg === addFoodDialog) {
      pendingMealAddIndex = null;
      restoreAddFoodDialogLabels();
    }
    unlockBodyScroll();
  });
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
  const hasKey = aiProvider === "qwen" ? Boolean(qwenApiKey) : Boolean(geminiApiKey);
  chatKeyNoticeEl.hidden = hasKey;
  if (!hasKey && chatKeyNoticeEl.firstChild && chatKeyNoticeEl.firstChild.nodeType === 3) {
    const providerName = aiProvider === "qwen" ? "Qwen" : "Gemini";
    chatKeyNoticeEl.firstChild.textContent = isEn()
      ? `${providerName} API key required. `
      : `Cần ${providerName} API key. `;
  }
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

function loadQwenKey() {
  try { return localStorage.getItem(QWEN_KEY_STORAGE) || ""; } catch { return ""; }
}
function saveQwenKey(key) {
  try {
    if (!key) localStorage.removeItem(QWEN_KEY_STORAGE);
    else localStorage.setItem(QWEN_KEY_STORAGE, key);
  } catch (err) { console.error("Không thể lưu Qwen key:", err); }
}
function loadQwenModel() {
  try { return (localStorage.getItem(QWEN_MODEL_STORAGE) || "").trim() || DEFAULT_QWEN_MODEL; } catch { return DEFAULT_QWEN_MODEL; }
}
function saveQwenModel(model) {
  const clean = String(model || "").trim() || DEFAULT_QWEN_MODEL;
  try { localStorage.setItem(QWEN_MODEL_STORAGE, clean); } catch {}
  return clean;
}
function loadQwenEndpoint() {
  try { return localStorage.getItem(QWEN_ENDPOINT_STORAGE) || DEFAULT_QWEN_ENDPOINT; } catch { return DEFAULT_QWEN_ENDPOINT; }
}
function normalizeOpenAiEndpoint(url) {
  let clean = String(url || "").trim().replace(/\/+$/, "");
  if (!clean) return DEFAULT_QWEN_ENDPOINT;
  if (!/\/chat\/completions$/i.test(clean)) {
    clean = /\/v\d+$/i.test(clean) ? `${clean}/chat/completions` : `${clean}/v1/chat/completions`;
  }
  return clean;
}

function saveQwenEndpoint(url) {
  const clean = normalizeOpenAiEndpoint(url);
  try { localStorage.setItem(QWEN_ENDPOINT_STORAGE, clean); } catch {}
  return clean;
}
function loadAiProvider() {
  try { return localStorage.getItem(AI_PROVIDER_STORAGE) === "qwen" ? "qwen" : "gemini"; } catch { return "gemini"; }
}
function saveAiProvider(p) {
  const clean = p === "qwen" ? "qwen" : "gemini";
  try { localStorage.setItem(AI_PROVIDER_STORAGE, clean); } catch {}
  return clean;
}
function updateQwenStatus() {
  if (!qwenStatusEl) return;
  if (qwenApiKey) {
    qwenStatusEl.textContent = isEn() ? "API key configured" : "Đã cấu hình API key";
    qwenStatusEl.classList.add("ok");
    qwenStatusEl.classList.remove("warn");
  } else {
    qwenStatusEl.textContent = isEn() ? "Not configured" : "Chưa cấu hình";
    qwenStatusEl.classList.remove("ok");
    qwenStatusEl.classList.add("warn");
  }
}

async function callQwenChatCompletion({ systemText, messages, hasImage = false, jsonMode = false }) {
  const isDashScope = /aliyuncs\.com/i.test(qwenEndpoint);
  const chosenModel = isDashScope && hasImage && !/vl|omni/i.test(qwenModel) ? "qwen-vl-plus" : qwenModel;
  const payload = {
    model: chosenModel,
    messages: [
      ...(systemText ? [{ role: "system", content: systemText }] : []),
      ...messages
    ]
  };
  if (jsonMode) {
    payload.response_format = { type: "json_object" };
  }

  const res = await fetch(qwenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${qwenApiKey}`
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    let errMsg = res.statusText;
    try {
      const errData = await res.json();
      errMsg = errData.error?.message || errData.message || errMsg;
    } catch {}
    throw new Error(`Qwen API error: ${res.status} - ${errMsg}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (Array.isArray(content)) {
    return content.map((c) => c.text || "").join("");
  }
  return content || "";
}

function updateGeminiStatus() {
  if (geminiApiKey) {
    geminiStatusEl.textContent = isEn() ? "API key configured" : "Đã cấu hình API key";
    geminiStatusEl.classList.add("ok");
    geminiStatusEl.classList.remove("warn");
  } else {
    geminiStatusEl.textContent = isEn() ? "Not configured" : "Chưa cấu hình";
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
    bodyEl.innerHTML = typeof marked !== "undefined" ? marked.parse(rawText, { breaks: true, gfm: true }) : rawText.replace(/\n/g, "<br>");
    msgEl.appendChild(bodyEl);

    if (msg.role === "model" && !isPending && !msg.isError) {
      const items = parseManualFoodList(rawText);
      if (items.length > 0) {
        const actions = document.createElement("div");
        actions.className = "chat-food-actions";

        const isFoodSavedInMenu = (p) => {
          const name = String(p.name || "").trim().toLowerCase();
          const amt = Number(p.baseAmount) || 100;
          const unit = String(p.unit || "g").trim() || "g";
          return FOOD_DATABASE.some(
            (f) => f.name.toLowerCase() === name && f.baseAmount === amt && f.unit === unit
          );
        };

        const setSaveBtnVisual = (btn, saved, savedLabel, defaultLabel, primaryWhenUnsaved = true) => {
          btn.textContent = "";
          if (saved) {
            btn.className = "btn btn-secondary btn-sm is-saved";
            btn.appendChild(svgIcon("i-check"));
            btn.appendChild(document.createTextNode(savedLabel));
          } else {
            btn.className = `btn ${primaryWhenUnsaved ? "btn-primary" : "btn-secondary"} btn-sm`;
            btn.textContent = defaultLabel;
          }
        };

        if (items.length === 1) {
          const parsed = items[0];
          const saveBtn = document.createElement("button");
          saveBtn.type = "button";
          const catLabel = CATEGORY_LABELS[parsed.category];
          const refreshSingle = () => setSaveBtnVisual(
            saveBtn,
            isFoodSavedInMenu(parsed),
            isEn() ? `Saved (${catLabel})` : `Đã lưu (${catLabel})`,
            isEn() ? `Save to menu (${catLabel})` : `Lưu vào menu (${catLabel})`,
            true
          );
          refreshSingle();
          saveBtn.addEventListener("click", () => {
            const { added } = saveParsedFoodsBatch([parsed]);
            refreshSingle();
            if (added > 0) {
              showToast(`Đã lưu "${parsed.name}" vào nhóm ${catLabel}`);
            } else {
              showToast(`"${parsed.name}" đã có trong menu`);
            }
          });
          actions.appendChild(saveBtn);
        } else {
          const saveAllBtn = document.createElement("button");
          saveAllBtn.type = "button";
          const oneBtns = [];

          const refreshMulti = () => {
            const allSaved = items.every(isFoodSavedInMenu);
            setSaveBtnVisual(
              saveAllBtn,
              allSaved,
              isEn() ? `All saved (${items.length})` : `Đã lưu tất cả (${items.length} món)`,
              isEn() ? `Save all (${items.length})` : `Lưu tất cả (${items.length} món)`,
              true
            );
            oneBtns.forEach(({ btn, item }) => {
              const catLabel = CATEGORY_LABELS[item.category];
              setSaveBtnVisual(
                btn,
                isFoodSavedInMenu(item),
                `${item.name} (${catLabel})`,
                `+ ${item.name} (${catLabel})`,
                false
              );
            });
          };

          saveAllBtn.addEventListener("click", () => {
            const { added, skipped } = saveParsedFoodsBatch(items);
            refreshMulti();
            if (added > 0) {
              showToast(`Đã lưu ${added} món vào đúng danh mục${skipped ? ` (bỏ qua ${skipped} trùng)` : ""}`);
            } else {
              showToast("Tất cả các món đã có trong menu");
            }
          });
          actions.appendChild(saveAllBtn);

          items.forEach((item) => {
            const oneBtn = document.createElement("button");
            oneBtn.type = "button";
            oneBtns.push({ btn: oneBtn, item });
            oneBtn.addEventListener("click", () => {
              const { added } = saveParsedFoodsBatch([item]);
              refreshMulti();
              if (added > 0) {
                showToast(`Đã lưu "${item.name}" vào nhóm ${CATEGORY_LABELS[item.category]}`);
              } else {
                showToast(`"${item.name}" đã có trong menu`);
              }
            });
            actions.appendChild(oneBtn);
          });

          refreshMulti();
        }

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn btn-secondary btn-sm";
        copyBtn.textContent = "Sao chép mẫu";
        copyBtn.addEventListener("click", async () => {
          const formatted = items.map(formatParsedFoodText).join("\n\n");
          try {
            await navigator.clipboard.writeText(formatted);
            showToast(`Đã sao chép ${items.length > 1 ? `${items.length} món` : "thông tin món"}`);
          } catch {
            showToast("Không sao chép được, bạn chọn text trực tiếp nhé", { error: true });
          }
        });

        actions.appendChild(copyBtn);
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
  const activeKey = aiProvider === "qwen" ? qwenApiKey : geminiApiKey;
  if (!activeKey) {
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
  chatInputEl.style.height = "";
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
    let botResponse = "";

    if (aiProvider === "qwen") {
      const qwenMessages = contents.map((c, idx) => {
        const text = c.parts.map((p) => p.text || "").join("\n");
        const role = c.role === "model" ? "assistant" : "user";
        if (imageToSend && idx === contents.length - 1 && role === "user") {
          return {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${imageToSend.mimeType};base64,${imageToSend.base64}` } },
              { type: "text", text }
            ]
          };
        }
        return { role, content: text };
      });
      botResponse = (await callQwenChatCompletion({
        systemText: systemInstruction.parts[0].text,
        messages: qwenMessages,
        hasImage: Boolean(imageToSend)
      })) || "Xin lỗi, tôi không thể tạo phản hồi lúc này.";
    } else {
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

      botResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || "Xin lỗi, tôi không thể tạo phản hồi lúc này.";
    }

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

function updateAiProviderUiLabels() {
  const aiName = aiProvider === "qwen" ? "Qwen" : "Gemini";
  setText(
    "#generateMealPlanAiBtn .mode-option-sub",
    `${aiName} chia bữa & phối món hợp lý`,
    `${aiName} arranges meals & pairings`
  );
}

function renderAiProviderFields() {
  if (aiProviderSelect) aiProviderSelect.value = aiProvider;
  if (geminiApiFieldsEl) geminiApiFieldsEl.hidden = aiProvider !== "gemini";
  if (qwenApiFieldsEl) qwenApiFieldsEl.hidden = aiProvider !== "qwen";
  updateAiProviderUiLabels();
}

aiProviderSelect.addEventListener("change", () => {
  const next = aiProviderSelect.value === "qwen" ? "qwen" : "gemini";
  aiProvider = saveAiProvider(next);
  renderAiProviderFields();
  renderChatKeyNotice();
  showToast(aiProvider === "qwen" ? "Đã chuyển AI sang Qwen" : "Đã chuyển AI sang Gemini");
});

saveQwenKeyBtn.addEventListener("click", () => {
  const key = (qwenApiKeyInput.value || "").trim();
  qwenApiKey = key;
  saveQwenKey(key);
  updateQwenStatus();
  renderChatKeyNotice();
  showToast(key ? "Đã lưu Qwen API key" : "Đã xoá Qwen API key");
});

saveQwenModelBtn.addEventListener("click", () => {
  qwenModel = saveQwenModel(qwenModelInput.value);
  qwenModelInput.value = qwenModel;
  showToast(`Đã lưu Qwen model: ${qwenModel}`);
});

saveQwenEndpointBtn.addEventListener("click", () => {
  qwenEndpoint = saveQwenEndpoint(qwenEndpointSelect.value);
  qwenEndpointSelect.value = qwenEndpoint;
  showToast("Đã lưu Qwen API URL");
});

sendChatBtn.addEventListener("click", () => {
  sendMessageToGemini(chatInputEl.value);
});

function autoResizeChatInput() {
  chatInputEl.style.height = "auto";
  chatInputEl.style.height = `${Math.min(chatInputEl.scrollHeight, 120)}px`;
}

chatInputEl.addEventListener("input", autoResizeChatInput);

chatInputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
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


// ---------------- Daily Meal Plan Generator ----------------

const planDateLabelEl = document.getElementById("planDateLabel");
const planWizardEl = document.getElementById("planWizard");
const planStepBtns = document.querySelectorAll("#planStepTabs .plan-step");
const planStepPanes = document.querySelectorAll("#planWizard [data-step-pane]");
const planFillGoalBtn = document.getElementById("planFillGoalBtn");
const planFillRemainingBtn = document.getElementById("planFillRemainingBtn");
const planTargetCaloriesInput = document.getElementById("planTargetCalories");
const planTargetProteinInput = document.getElementById("planTargetProtein");
const planTargetCarbInput = document.getElementById("planTargetCarb");
const planTargetFatInput = document.getElementById("planTargetFat");
const planMacroBalanceHintEl = document.getElementById("planMacroBalanceHint");
const planClearFoodsBtn = document.getElementById("planClearFoodsBtn");
const planSelectedSummaryEl = document.getElementById("planSelectedSummary");
const planFoodSearchInput = document.getElementById("planFoodSearch");
const planCategoryTabs = document.querySelectorAll("#planCategoryTabs .seg");
const planFoodPickerEl = document.getElementById("planFoodPicker");
const planMealCountBtns = document.querySelectorAll("#planMealCountGroup .seg");
const planSplitModeBtns = document.querySelectorAll("#planSplitModeGroup .seg");
const planSplitEditorEl = document.getElementById("planSplitEditor");
const planSplitPreviewEl = document.getElementById("planSplitPreview");
const planStep3RecapEl = document.getElementById("planStep3Recap");
const planGenMenu = document.getElementById("planGenMenu");
const planGenBtn = document.getElementById("planGenBtn");
const planGenBtnLabelEl = document.getElementById("planGenBtnLabel");
const planGenDropdown = document.getElementById("planGenDropdown");
const generateMealPlanBtn = document.getElementById("generateMealPlanBtn");
const generateMealPlanAiBtn = document.getElementById("generateMealPlanAiBtn");
const planResultSectionEl = document.getElementById("planResultSection");
const planStickyBarEl = document.getElementById("planStickyBar");
const planStickyToggleEl = document.getElementById("planStickyToggle");
const planStickyTopBtnEl = document.getElementById("planStickyTopBtn");
const planLayoutBtns = document.querySelectorAll("#planLayoutSwitch .seg");
const planSummaryGridEl = document.getElementById("planSummaryGrid");
const planWarningBoxEl = document.getElementById("planWarningBox");
const editPlanBtn = document.getElementById("editPlanBtn");
const applyFullPlanBtn = document.getElementById("applyFullPlanBtn");
const saveFullPlanBtn = document.getElementById("saveFullPlanBtn");
const planExportMenu = document.getElementById("planExportMenu");
const exportPlanBtn = document.getElementById("exportPlanBtn");
const planExportDropdown = document.getElementById("planExportDropdown");
const exportPlanPdfBtn = document.getElementById("exportPlanPdfBtn");
const exportPlanJsonBtn = document.getElementById("exportPlanJsonBtn");
const importPlanBtn = document.getElementById("importPlanBtn");
const importPlanInput = document.getElementById("importPlanInput");
const clearPlanBtn = document.getElementById("clearPlanBtn");
const planMealsListEl = document.getElementById("planMealsList");
const savedMealsListEl = document.getElementById("savedMealsList");
const savedMealsEmptyEl = document.getElementById("savedMealsEmpty");

const MEAL_TEMPLATES_VI = {
  2: { names: ["Bữa 1 (Trưa)", "Bữa 2 (Tối)"], natural: [0.5, 0.5] },
  3: { names: ["Bữa sáng", "Bữa trưa", "Bữa tối"], natural: [0.25, 0.4, 0.35] },
  4: { names: ["Bữa sáng", "Bữa trưa", "Bữa phụ", "Bữa tối"], natural: [0.25, 0.35, 0.1, 0.3] },
  5: { names: ["Bữa sáng", "Bữa phụ sáng", "Bữa trưa", "Bữa phụ chiều", "Bữa tối"], natural: [0.22, 0.1, 0.32, 0.1, 0.26] }
};
const MEAL_TEMPLATES_EN = {
  2: { names: ["Meal 1 (Lunch)", "Meal 2 (Dinner)"], natural: [0.5, 0.5] },
  3: { names: ["Breakfast", "Lunch", "Dinner"], natural: [0.25, 0.4, 0.35] },
  4: { names: ["Breakfast", "Lunch", "Snack", "Dinner"], natural: [0.25, 0.35, 0.1, 0.3] },
  5: { names: ["Breakfast", "Morning Snack", "Lunch", "Afternoon Snack", "Dinner"], natural: [0.22, 0.1, 0.32, 0.1, 0.26] }
};
const MEAL_TEMPLATES = new Proxy(MEAL_TEMPLATES_VI, {
  get(_, prop) {
    return (isEn() ? MEAL_TEMPLATES_EN : MEAL_TEMPLATES_VI)[prop];
  }
});

let planWizardStep = 1;
let planCategoryFilter = "all";
let planSelectedMap = new Map(); // foodId -> { fixedAmount: number | null }
let planMealCount = 3;
let planSplitMode = "natural";
let planTargetsInitialized = false;
let planEditingExisting = false;

function getCustomSplitPercents(count) {
  const tpl = MEAL_TEMPLATES[count] || MEAL_TEMPLATES[3];
  const saved = state.customMealSplits && state.customMealSplits[count];
  if (Array.isArray(saved) && saved.length === tpl.names.length) {
    return saved.map((v) => Math.max(0, Number(v) || 0));
  }
  return tpl.natural.map((r) => Math.round(r * 100));
}

function getPlanSplitRatios(count, mode) {
  const tpl = MEAL_TEMPLATES[count] || MEAL_TEMPLATES[3];
  if (mode === "even") {
    return Array.from({ length: tpl.names.length }, () => 1 / tpl.names.length);
  }
  const percents = getCustomSplitPercents(count);
  const sum = percents.reduce((a, b) => a + b, 0);
  if (sum > 0) {
    return percents.map((p) => p / sum);
  }
  return tpl.natural.slice();
}

function getPlanTargetsFromInputs() {
  return {
    calories: Math.max(0, Number(planTargetCaloriesInput.value) || 0),
    protein: Math.max(0, Number(planTargetProteinInput.value) || 0),
    carb: Math.max(0, Number(planTargetCarbInput.value) || 0),
    fat: Math.max(0, Number(planTargetFatInput.value) || 0)
  };
}

function fillPlanTargets(mode) {
  const t = state.macroSettings;
  const eaten = state.dailyTotals[state.currentDate] || { calories: 0, protein: 0, carb: 0, fat: 0 };
  const sub = mode === "remaining";
  planTargetCaloriesInput.value = String(Math.max(0, Math.round((t.targetCalories || 0) - (sub ? eaten.calories : 0))));
  planTargetProteinInput.value = String(Math.max(0, Math.round((t.targetProtein || 0) - (sub ? eaten.protein : 0))));
  planTargetCarbInput.value = String(Math.max(0, Math.round((t.targetCarb || 0) - (sub ? eaten.carb : 0))));
  planTargetFatInput.value = String(Math.max(0, Math.round((t.targetFat || 0) - (sub ? eaten.fat : 0))));
  planTargetsInitialized = true;
  updatePlanMacroBalanceHint();
}

function updatePlanMacroBalanceHint() {
  const { calories, protein, carb, fat } = getPlanTargetsFromInputs();
  const fromMacros = Math.round(protein * 4 + carb * 4 + fat * 9);
  const diff = fromMacros - Math.round(calories);
  if (!calories && !fromMacros) {
    planMacroBalanceHintEl.textContent = "Nhập mục tiêu Calo và Macro của bạn.";
    return;
  }
  if (Math.abs(diff) <= 60) {
    planMacroBalanceHintEl.textContent = `Tổng năng lượng từ macro: ${fromMacros.toLocaleString("vi-VN")} kcal (cân đối).`;
  } else {
    planMacroBalanceHintEl.textContent = `Lưu ý: P×4 + C×4 + F×9 = ${fromMacros.toLocaleString("vi-VN")} kcal (${diff > 0 ? "cao hơn" : "thấp hơn"} ô Calo ${Math.abs(diff)} kcal).`;
  }
}

function setPlanWizardStep(step) {
  planWizardStep = step;
  planStepBtns.forEach((btn) => {
    const active = Number(btn.dataset.planStep) === step;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  planStepPanes.forEach((pane) => {
    pane.hidden = Number(pane.dataset.stepPane) !== step;
  });
  if (step === 2) renderPlanFoodPicker();
  if (step === 3) renderPlanStep3Summary();
}

function renderPlanFoodPicker() {
  const q = normalizeVi(planFoodSearchInput.value || "");
  planCategoryTabs.forEach((b) => {
    const on = b.dataset.planCat === planCategoryFilter;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });

  // Prune any deleted foods from selection
  const validIds = new Set(FOOD_DATABASE.map((f) => f.id));
  for (const id of Array.from(planSelectedMap.keys())) {
    if (!validIds.has(id)) planSelectedMap.delete(id);
  }

  const all = FOOD_DATABASE.map(normalizeFood);
  const list = sortFoods(
    all.filter((f) => {
      if (planCategoryFilter !== "all" && f.category !== planCategoryFilter) return false;
      if (q && !normalizeVi(f.name).includes(q)) return false;
      return true;
    })
  );

  // Update selection summary
  const counts = { protein: 0, carb: 0, veg: 0, spice: 0 };
  planSelectedMap.forEach((_, id) => {
    const f = FOOD_DATABASE.find((x) => x.id === id);
    if (f) counts[normalizeFood(f).category]++;
  });
  const totalSel = planSelectedMap.size;
  planSelectedSummaryEl.textContent = totalSel
    ? `Đã chọn ${totalSel} món (Đạm: ${counts.protein} · Tinh bột: ${counts.carb} · Rau củ: ${counts.veg} · Gia vị: ${counts.spice}).`
    : "Chưa chọn món nào. Chạm để chọn các món bạn muốn ăn hôm nay.";

  planFoodPickerEl.innerHTML = "";
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "food-empty";
    li.textContent = "Không có món nào phù hợp.";
    planFoodPickerEl.appendChild(li);
    return;
  }

  list.forEach((food) => {
    const isSel = planSelectedMap.has(food.id);
    const selData = planSelectedMap.get(food.id);

    const li = document.createElement("li");
    li.className = `plan-pick-row${isSel ? " is-selected" : ""}`;

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "plan-pick-toggle";
    toggleBtn.setAttribute("aria-pressed", String(isSel));

    const check = document.createElement("span");
    check.className = "plan-check";
    if (isSel) check.appendChild(svgIcon("i-check"));

    const info = document.createElement("span");
    info.className = "plan-pick-info";

    const name = document.createElement("span");
    name.className = "plan-pick-name";
    name.appendChild(document.createTextNode(food.name));
    if (planCategoryFilter === "all") {
      const catSpan = document.createElement("span");
      catSpan.className = "plan-cat-label";
      catSpan.textContent = `- ${CATEGORY_LABELS[food.category]}`;
      name.appendChild(catSpan);
    }

    const sub = document.createElement("span");
    sub.className = "plan-pick-sub";
    sub.textContent = `${food.baseAmount}${food.unit} · ${food.calories} kcal · P ${food.protein} · C ${food.carb} · F ${food.fat}`;

    info.append(name, sub);
    toggleBtn.append(check, info);

    toggleBtn.addEventListener("click", () => {
      if (planSelectedMap.has(food.id)) {
        planSelectedMap.delete(food.id);
      } else {
        const defaultFixed = food.category === "veg" ? 200 : food.category === "spice" ? 10 : null;
        planSelectedMap.set(food.id, { fixedAmount: defaultFixed });
      }
      renderPlanFoodPicker();
    });

    li.appendChild(toggleBtn);

    if (isSel) {
      const fixedWrap = document.createElement("div");
      fixedWrap.className = "plan-fixed-wrap";
      const fixedInput = document.createElement("input");
      fixedInput.type = "number";
      fixedInput.inputMode = "decimal";
      fixedInput.min = "0";
      fixedInput.step = "5";
      fixedInput.placeholder = "Tự tính";
      fixedInput.setAttribute("aria-label", `Khối lượng cố định cho ${food.name}`);
      fixedInput.value = selData && selData.fixedAmount ? String(selData.fixedAmount) : "";
      fixedInput.addEventListener("input", () => {
        const val = Number(fixedInput.value);
        planSelectedMap.set(food.id, { fixedAmount: val > 0 ? val : null });
      });
      const unitSpan = document.createElement("span");
      unitSpan.textContent = String(food.unit).split(" ")[0] || "g";
      fixedWrap.append(fixedInput, unitSpan);
      li.appendChild(fixedWrap);
    }

    planFoodPickerEl.appendChild(li);
  });
}

function updatePlanSplitPreviewText() {
  const tpl = MEAL_TEMPLATES[planMealCount] || MEAL_TEMPLATES[3];
  if (planSplitMode === "even") {
    const ratios = getPlanSplitRatios(planMealCount, "even");
    planSplitPreviewEl.textContent = tpl.names
      .map((n, i) => `${n}: ${Math.round(ratios[i] * 100)}%`)
      .join(" · ");
    return;
  }

  const percents = getCustomSplitPercents(planMealCount);
  const sum = Math.round(percents.reduce((a, b) => a + b, 0));
  planSplitPreviewEl.textContent = "";
  const statusSpan = document.createElement("span");
  statusSpan.className = sum === 100 ? "split-total-ok" : "split-total-warn";
  statusSpan.textContent = sum === 100
    ? "Tổng: 100%"
    : `Tổng: ${sum}% (nên bằng 100%, hệ thống sẽ tự cân tỷ lệ khi tạo)`;
  planSplitPreviewEl.appendChild(statusSpan);
  planSplitPreviewEl.appendChild(document.createTextNode(" · "));

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "link-btn";
  resetBtn.textContent = "Đặt lại mặc định";
  resetBtn.addEventListener("click", () => {
    if (state.customMealSplits) delete state.customMealSplits[planMealCount];
    saveState();
    renderPlanStep3Summary();
  });
  planSplitPreviewEl.appendChild(resetBtn);
}

function renderPlanStep3Summary() {
  const tpl = MEAL_TEMPLATES[planMealCount] || MEAL_TEMPLATES[3];

  if (planSplitEditorEl) {
    planSplitEditorEl.innerHTML = "";
    planSplitEditorEl.hidden = planSplitMode !== "natural";
    if (planSplitMode === "natural") {
      const percents = getCustomSplitPercents(planMealCount);
      tpl.names.forEach((mealName, idx) => {
        const box = document.createElement("div");
        box.className = "split-item";
        const id = `planSplitPct_${idx}`;
        const label = document.createElement("label");
        label.setAttribute("for", id);
        label.textContent = mealName;

        const wrap = document.createElement("div");
        wrap.className = "split-input-wrap";
        const inp = document.createElement("input");
        inp.type = "number";
        inp.inputMode = "numeric";
        inp.id = id;
        inp.min = "0";
        inp.max = "100";
        inp.step = "5";
        inp.value = String(percents[idx]);
        inp.addEventListener("input", () => {
          const nextArr = getCustomSplitPercents(planMealCount);
          nextArr[idx] = Math.max(0, Math.min(100, Number(inp.value) || 0));
          if (!state.customMealSplits) state.customMealSplits = {};
          state.customMealSplits[planMealCount] = nextArr;
          saveState();
          updatePlanSplitPreviewText();
        });
        const pct = document.createElement("span");
        pct.textContent = "%";
        wrap.append(inp, pct);
        box.append(label, wrap);
        planSplitEditorEl.appendChild(box);
      });
    }
  }

  updatePlanSplitPreviewText();

  const t = getPlanTargetsFromInputs();
  const names = Array.from(planSelectedMap.keys())
    .map((id) => FOOD_DATABASE.find((f) => f.id === id)?.name)
    .filter(Boolean);

  planStep3RecapEl.innerHTML = "";
  const p1 = document.createElement("div");
  p1.innerHTML = `<strong>Mục tiêu:</strong> ${Math.round(t.calories).toLocaleString("vi-VN")} kcal · P ${Math.round(t.protein)}g · C ${Math.round(t.carb)}g · F ${Math.round(t.fat)}g`;
  const p2 = document.createElement("div");
  p2.innerHTML = `<strong>Món đã chọn (${names.length}):</strong> ${names.length ? names.join(", ") : "Chưa chọn món nào"}`;
  planStep3RecapEl.append(p1, p2);
}

function roundToStep(val, step = 5) {
  return Math.round(val / step) * step;
}

function calcEntryNutrition(food, amount) {
  const ratio = amount / (food.baseAmount || 100);
  return {
    foodId: food.id,
    name: food.name,
    category: normalizeFood(food).category,
    unit: String(food.unit || "g").split(" ")[0] || "g",
    baseAmount: food.baseAmount,
    amount,
    calories: food.calories * ratio,
    protein: food.protein * ratio,
    carb: food.carb * ratio,
    fat: food.fat * ratio,
    sodium: (food.sodium || 0) * ratio
  };
}

function solveDailyFoodAmounts(targets, selectedItems) {
  const perGram = (food) => {
    const base = food.baseAmount || 100;
    return {
      cal: food.calories / base,
      p: food.protein / base,
      c: food.carb / base,
      f: food.fat / base
    };
  };

  const fixed = [];
  const variable = [];
  selectedItems.forEach((item) => {
    if (item.fixedAmount && item.fixedAmount > 0) {
      fixed.push({ food: item.food, amount: round1(item.fixedAmount) });
    } else {
      variable.push({ food: item.food, pg: perGram(item.food), amount: item.food.baseAmount || 100 });
    }
  });

  // Remaining targets after fixed foods
  const rem = { ...targets };
  fixed.forEach(({ food, amount }) => {
    const n = calcEntryNutrition(food, amount);
    rem.calories = Math.max(0, rem.calories - n.calories);
    rem.protein = Math.max(0, rem.protein - n.protein);
    rem.carb = Math.max(0, rem.carb - n.carb);
    rem.fat = Math.max(0, rem.fat - n.fat);
  });

  if (variable.length > 0) {
    // Normalization scales so all 4 nutrients contribute proportionally
    const sCal = Math.max(200, targets.calories || 1800);
    const sP = Math.max(30, targets.protein || 120);
    const sC = Math.max(40, targets.carb || 180);
    const sF = Math.max(15, targets.fat || 55);

    const wCal = 3.5 / (sCal * sCal);
    const wP = 4.2 / (sP * sP);
    const wC = 2.6 / (sC * sC);
    const wF = 2.0 / (sF * sF);

    // Diversity anchor per category so multiple chosen foods in same category are all used
    const catCount = { protein: 0, carb: 0, veg: 0, spice: 0 };
    variable.forEach((v) => { catCount[normalizeFood(v.food).category]++; });
    const regWeight = 0.0000012;

    const bounds = (v) => {
      const cat = normalizeFood(v.food).category;
      if (cat === "spice") return [5, 50];
      if (cat === "veg") return [30, 450];
      return [15, 900];
    };

    // Coordinate descent (80 passes)
    for (let iter = 0; iter < 80; iter++) {
      for (let i = 0; i < variable.length; i++) {
        const vi = variable[i];
        let curCal = 0, curP = 0, curC = 0, curF = 0;
        for (let j = 0; j < variable.length; j++) {
          if (j === i) continue;
          const vj = variable[j];
          curCal += vj.pg.cal * vj.amount;
          curP += vj.pg.p * vj.amount;
          curC += vj.pg.c * vj.amount;
          curF += vj.pg.f * vj.amount;
        }
        const dCal = rem.calories - curCal;
        const dP = rem.protein - curP;
        const dC = rem.carb - curC;
        const dF = rem.fat - curF;

        const num =
          wCal * vi.pg.cal * dCal +
          wP * vi.pg.p * dP +
          wC * vi.pg.c * dC +
          wF * vi.pg.f * dF +
          regWeight * (120 / Math.max(1, catCount[normalizeFood(vi.food).category]));
        const den =
          wCal * vi.pg.cal * vi.pg.cal +
          wP * vi.pg.p * vi.pg.p +
          wC * vi.pg.c * vi.pg.c +
          wF * vi.pg.f * vi.pg.f +
          regWeight;

        const [minG, maxG] = bounds(vi);
        const opt = den > 0 ? num / den : minG;
        vi.amount = Math.max(minG, Math.min(maxG, opt));
      }
    }

    variable.forEach((v) => {
      const cat = normalizeFood(v.food).category;
      const step = cat === "spice" ? 5 : 5;
      const minG = cat === "spice" ? 5 : 10;
      v.amount = Math.max(minG, roundToStep(v.amount, step));
    });
  }

  return [
    ...variable.map((v) => ({ food: v.food, amount: v.amount })),
    ...fixed
  ];
}

function distributeFoodsIntoMeals(dailySolved, mealCount, splitMode) {
  const tpl = MEAL_TEMPLATES[mealCount] || MEAL_TEMPLATES[3];
  const ratios = getPlanSplitRatios(mealCount, splitMode);
  const meals = tpl.names.map((name, idx) => ({
    id: `meal_${idx + 1}`,
    name,
    ratio: ratios[idx],
    logged: false,
    items: []
  }));

  // Largest meal index for absorbing rounding remainders
  let mainMealIdx = 0;
  ratios.forEach((r, idx) => {
    if (r > ratios[mainMealIdx]) mainMealIdx = idx;
  });

  dailySolved.forEach(({ food, amount }) => {
    const cat = normalizeFood(food).category;
    const minChunk = cat === "spice" ? 5 : 10;
    const rawParts = ratios.map((r) => roundToStep(amount * r, 5));

    // Fold tiny chunks below minChunk into main meal
    let folded = 0;
    for (let i = 0; i < rawParts.length; i++) {
      if (rawParts[i] > 0 && rawParts[i] < minChunk && i !== mainMealIdx) {
        folded += rawParts[i];
        rawParts[i] = 0;
      }
    }
    rawParts[mainMealIdx] += folded;

    // Balance total so sum across meals matches daily amount exactly
    const sumParts = rawParts.reduce((a, b) => a + b, 0);
    const diff = amount - sumParts;
    if (diff !== 0) {
      rawParts[mainMealIdx] = Math.max(0, rawParts[mainMealIdx] + diff);
    }

    // If still all 0 (e.g. tiny fixed amount), put everything in main meal
    if (rawParts.every((x) => x <= 0) && amount > 0) {
      rawParts[mainMealIdx] = amount;
    }

    rawParts.forEach((partAmt, mealIdx) => {
      if (partAmt > 0) {
        meals[mealIdx].items.push(calcEntryNutrition(food, partAmt));
      }
    });
  });

  return meals;
}

function computePlanTotals(plan) {
  const total = { calories: 0, protein: 0, carb: 0, fat: 0, sodium: 0 };
  (plan.meals || []).forEach((meal) => {
    meal.items.forEach((it) => {
      if (it.excluded) return;
      total.calories += it.calories;
      total.protein += it.protein;
      total.carb += it.carb;
      total.fat += it.fat;
      total.sodium += it.sodium || 0;
    });
  });
  return total;
}

function buildPlanWarnings(targets, actual) {
  const notes = [];
  const check = (label, a, t, unit, tip) => {
    if (t <= 0) return;
    const pct = (a - t) / t;
    if (pct < -0.15) notes.push(`Thiếu ~${Math.round(t - a)}${unit} ${label} (${tip}).`);
    else if (pct > 0.15) notes.push(`Dư ~${Math.round(a - t)}${unit} ${label} so với mục tiêu.`);
  };
  check("Protein", actual.protein, targets.protein, "g", "thêm món giàu đạm như ức gà, trứng, cá");
  check("Carb", actual.carb, targets.carb, "g", "thêm món tinh bột như cơm, khoai lang, yến mạch");
  check("Fat", actual.fat, targets.fat, "g", "thêm cá hồi, trứng hoặc dầu ăn");
  return notes;
}

function renderMealPlanResult(plan) {
  const actual = computePlanTotals(plan);
  const t = plan.targets;
  const fmt = (n) => Math.round(n).toLocaleString("vi-VN");

  const statusCls = (a, target) => {
    if (!target) return "";
    const ratio = Math.abs(a - target) / target;
    return ratio <= 0.1 ? "is-close" : "is-off";
  };

  planSummaryGridEl.innerHTML = "";
  [
    ["Calo", actual.calories, t.calories, "kcal"],
    ["Protein", actual.protein, t.protein, "g"],
    ["Carb", actual.carb, t.carb, "g"],
    ["Fat", actual.fat, t.fat, "g"]
  ].forEach(([label, a, target, unit]) => {
    const div = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.className = `num ${statusCls(a, target)}`;
    dd.textContent = `${fmt(a)} / ${fmt(target)} ${unit}`;
    const diff = Math.round(a - target);
    const small = document.createElement("small");
    small.textContent = diff === 0 ? "Khớp mục tiêu" : `${diff > 0 ? "+" : ""}${diff} ${unit}`;
    dd.appendChild(small);
    div.append(dt, dd);
    planSummaryGridEl.appendChild(div);
  });

  renderPlanStickyBar(actual, t);

  const warnings = buildPlanWarnings(t, actual);
  const bannerParts = [];
  if (plan.aiNote) bannerParts.push(`Gợi ý AI: ${plan.aiNote}`);
  if (warnings.length) bannerParts.push(...warnings);
  if (bannerParts.length) {
    planWarningBoxEl.textContent = bannerParts.join(" · ");
    planWarningBoxEl.hidden = false;
  } else {
    planWarningBoxEl.hidden = true;
  }

  planMealsListEl.innerHTML = "";
  plan.meals.forEach((meal, mealIdx) => {
    const badgeInfo = getMealBadgeInfo(plan.meals, mealIdx);
    const slot = document.createElement("div");
    slot.className = `meal-slot${meal.isExtra ? " is-extra" : ""}`;

    const card = document.createElement("article");
    card.className = `meal-card${meal.logged ? " is-logged" : ""}${meal.isExtra ? " is-extra" : ""}`;

    const activeItems = meal.items.filter((it) => !it.excluded && it.amount > 0);
    const mTotals = activeItems.reduce(
      (acc, it) => ({
        calories: acc.calories + it.calories,
        protein: acc.protein + it.protein,
        carb: acc.carb + it.carb,
        fat: acc.fat + it.fat
      }),
      { calories: 0, protein: 0, carb: 0, fat: 0 }
    );

    const head = document.createElement("div");
    head.className = "meal-head";

    const headLeft = document.createElement("div");
    headLeft.className = "meal-head-info";
    const titleWrap = document.createElement("div");
    titleWrap.className = "meal-title-wrap";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "meal-title-input";
    nameInput.value = meal.name;
    nameInput.setAttribute("aria-label", `Đặt tên cho ${meal.name}`);
    nameInput.addEventListener("change", () => {
      const nextName = nameInput.value.trim();
      if (nextName) {
        meal.name = nextName;
        updateImageButtonLabel();
        saveState();
      } else {
        nameInput.value = meal.name;
      }
    });
    const mealNumBadge = document.createElement("span");
    mealNumBadge.className = `meal-num-badge num${badgeInfo.isExtra ? " is-extra" : ""}`;
    mealNumBadge.textContent = badgeInfo.label;
    const mealBadgeDesc = isEn()
      ? `${badgeInfo.isExtra ? "Extra meal" : "Meal"} ${badgeInfo.label}`
      : `${badgeInfo.isExtra ? "Bữa phụ" : "Bữa"} ${badgeInfo.label}`;
    mealNumBadge.title = mealBadgeDesc;
    mealNumBadge.setAttribute("aria-label", mealBadgeDesc);
    titleWrap.append(nameInput, mealNumBadge);

    const sub = document.createElement("div");
    sub.className = "meal-totals";
    sub.textContent = `${fmt(mTotals.calories)} kcal · P ${Math.round(mTotals.protein)}g · C ${Math.round(mTotals.carb)}g · F ${Math.round(mTotals.fat)}g`;
    headLeft.append(titleWrap, sub);

    const headActions = document.createElement("div");
    headActions.className = "meal-head-actions";

    const logBtn = document.createElement("button");
    logBtn.type = "button";
    logBtn.className = meal.logged ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm";
    logBtn.textContent = meal.logged
      ? (isEn() ? "Logged ✓" : "Đã ghi ✓")
      : (isEn() ? "Log this meal" : "Ghi nhận bữa này");
    logBtn.disabled = !meal.logged && activeItems.length === 0;
    logBtn.addEventListener("click", () => logMealToToday(mealIdx));

    headActions.append(logBtn);

    const imageBtn = document.createElement("button");
    imageBtn.type = "button";
    imageBtn.className = "icon-btn meal-image-btn";
    const updateImageButtonLabel = () => {
      imageBtn.setAttribute("aria-label", isEn() ? `Download ${meal.name} as an image` : `Tải ảnh ${meal.name}`);
    };
    updateImageButtonLabel();
    imageBtn.title = isEn() ? "Download meal image" : "Tải ảnh bữa ăn";
    imageBtn.appendChild(svgIcon("i-download"));
    imageBtn.disabled = activeMealImageExports.has(meal);
    imageBtn.addEventListener("click", async () => {
      if (imageBtn.disabled) return;
      imageBtn.disabled = true;
      const activeButtons = activeMealImageButtons.get(meal) || new Set();
      activeButtons.add(imageBtn);
      activeMealImageButtons.set(meal, activeButtons);
      try {
        await downloadMealImage(meal, badgeInfo);
      } catch (error) {
        console.error("Unable to start meal image export", error);
        showToast(isEn() ? "Could not create the meal image. Please try again." : "Không thể tạo ảnh bữa ăn. Vui lòng thử lại.", { error: true });
      }
    });
    headActions.append(imageBtn);

    if (meal.isExtra) {
      const removeExtraBtn = document.createElement("button");
      removeExtraBtn.type = "button";
      removeExtraBtn.className = "icon-btn meal-delete-btn";
      removeExtraBtn.setAttribute("aria-label", isEn() ? `Remove ${meal.name}` : `Xoá bữa phụ ${meal.name}`);
      removeExtraBtn.title = isEn() ? "Remove extra meal" : "Xoá bữa phụ";
      removeExtraBtn.appendChild(svgIcon("i-trash"));
      removeExtraBtn.addEventListener("click", () => removeExtraMeal(mealIdx));
      headActions.append(removeExtraBtn);
    }

    head.append(headLeft, headActions);
    card.appendChild(head);

    const ul = document.createElement("ul");
    ul.className = "meal-items";

    if (!meal.items.length) {
      const li = document.createElement("li");
      li.className = "food-empty";
      li.textContent = isEn() ? "No foods in this meal yet." : "Chưa có món trong bữa này.";
      ul.appendChild(li);
    }

    meal.items.forEach((item, itemIdx) => {
      const excluded = Boolean(item.excluded);
      const li = document.createElement("li");
      li.className = `meal-item${excluded ? " is-excluded" : ""}`;

      const toggleHideBtn = document.createElement("button");
      toggleHideBtn.type = "button";
      toggleHideBtn.className = "icon-btn meal-item-toggle";
      toggleHideBtn.setAttribute("aria-pressed", String(excluded));
      toggleHideBtn.setAttribute(
        "aria-label",
        isEn()
          ? (excluded ? `Show ${item.name} again` : `Hide ${item.name} from this meal`)
          : (excluded ? `Hiện lại ${item.name}` : `Ẩn ${item.name} khỏi bữa này`)
      );
      toggleHideBtn.title = isEn()
        ? (excluded ? "Click to include this food again" : "Hide (exclude from totals)")
        : (excluded ? "Bấm để tính lại món này" : "Ẩn (không tính món này)");
      toggleHideBtn.appendChild(svgIcon(excluded ? "i-eye-off" : "i-eye"));
      toggleHideBtn.addEventListener("click", () => {
        item.excluded = !item.excluded;
        saveState();
        renderMealPlanResult(plan);
        renderMacro();
      });

      const left = document.createElement("div");
      const nameEl = document.createElement("div");
      nameEl.className = "meal-item-name";
      nameEl.textContent = item.name;
      const macroEl = document.createElement("div");
      macroEl.className = "meal-item-macro";
      macroEl.textContent = `${Math.round(item.calories)} kcal · P ${round1(item.protein)} · C ${round1(item.carb)} · F ${round1(item.fat)}`;
      left.append(nameEl, macroEl);

      const stepper = document.createElement("div");
      stepper.className = "meal-stepper";

      const minusBtn = document.createElement("button");
      minusBtn.type = "button";
      minusBtn.className = "icon-btn";
      minusBtn.disabled = excluded;
      minusBtn.setAttribute("aria-label", isEn() ? `Decrease ${item.name} by 10g` : `Giảm 10g ${item.name}`);
      minusBtn.appendChild(svgIcon("i-minus"));

      const amtInput = document.createElement("input");
      amtInput.type = "number";
      amtInput.inputMode = "decimal";
      amtInput.min = "0";
      amtInput.step = "5";
      amtInput.disabled = excluded;
      amtInput.value = String(round1(item.amount));
      amtInput.setAttribute("aria-label", isEn() ? `Amount of ${item.name}` : `Khối lượng ${item.name}`);

      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "icon-btn";
      plusBtn.disabled = excluded;
      plusBtn.setAttribute("aria-label", isEn() ? `Increase ${item.name} by 10g` : `Tăng 10g ${item.name}`);
      plusBtn.appendChild(svgIcon("i-plus"));

      const updateAmount = (nextVal) => {
        const clamped = Math.max(0, round1(nextVal));
        const foodObj = FOOD_DATABASE.find((f) => f.id === item.foodId);
        if (foodObj) {
          meal.items[itemIdx] = { ...calcEntryNutrition(foodObj, clamped), excluded: Boolean(item.excluded) };
        } else {
          const factor = item.amount > 0 ? clamped / item.amount : 0;
          item.amount = clamped;
          item.calories *= factor;
          item.protein *= factor;
          item.carb *= factor;
          item.fat *= factor;
          item.sodium = (item.sodium || 0) * factor;
        }
        saveState();
        renderMealPlanResult(plan);
        renderMacro();
      };

      minusBtn.addEventListener("click", () => updateAmount((Number(amtInput.value) || 0) - 10));
      plusBtn.addEventListener("click", () => updateAmount((Number(amtInput.value) || 0) + 10));
      amtInput.addEventListener("change", () => updateAmount(Number(amtInput.value) || 0));

      stepper.append(minusBtn, amtInput, plusBtn);
      li.append(toggleHideBtn, left, stepper);
      ul.appendChild(li);
    });

    card.appendChild(ul);

    const addFoodToMealBtn = document.createElement("button");
    addFoodToMealBtn.type = "button";
    addFoodToMealBtn.className = "btn btn-secondary btn-sm btn-block meal-add-btn";
    addFoodToMealBtn.appendChild(svgIcon("i-plus"));
    addFoodToMealBtn.appendChild(document.createTextNode(isEn() ? "Add food to meal" : "Thêm món vào bữa này"));
    addFoodToMealBtn.addEventListener("click", () => openAddFoodForMeal(mealIdx));
    card.appendChild(addFoodToMealBtn);

    const addExtraBtn = document.createElement("button");
    addExtraBtn.type = "button";
    addExtraBtn.className = "meal-add-extra-btn";
    const nextExtraCount = (() => {
      let count = 0;
      for (let i = mealIdx + 1; i < plan.meals.length; i += 1) {
        if (plan.meals[i] && plan.meals[i].isExtra) count += 1;
        else break;
      }
      const currentExtraIdx = badgeInfo.isExtra ? badgeInfo.extraIndex : 0;
      return currentExtraIdx + 1 > 1 ? currentExtraIdx + 1 : (count === 0 ? 1 : 2);
    })();
    const nextExtraLabel = nextExtraCount > 1 ? `${badgeInfo.num}+${nextExtraCount}` : `${badgeInfo.num}+`;
    const extraLabel = isEn()
      ? `Add extra meal (${nextExtraLabel})`
      : `Thêm bữa phụ (${nextExtraLabel})`;
    addExtraBtn.setAttribute("aria-label", extraLabel);
    addExtraBtn.title = extraLabel;
    addExtraBtn.appendChild(svgIcon("i-plus"));
    addExtraBtn.addEventListener("click", () => addExtraMealAfter(mealIdx));

    slot.append(card, addExtraBtn);
    planMealsListEl.appendChild(slot);
  });
}

const activeMealImageExports = new WeakSet();
const activeMealImageButtons = new WeakMap();

async function downloadMealImage(meal, badgeInfo) {
  if (!meal || typeof meal !== "object" || activeMealImageExports.has(meal)) return;
  activeMealImageExports.add(meal);
  let objectUrl = "";
  let downloadUrl = "";
  let image = null;
  let decodeTimer = 0;
  try {
    const cleanXml = (value) => Array.from(String(value ?? ""))
      .filter((char) => {
        const code = char.codePointAt(0);
        return code === 0x09 || code === 0x0A || code === 0x0D || (code >= 0x20 && code <= 0xD7FF) || (code >= 0xE000 && code <= 0xFFFD) || (code >= 0x10000 && code <= 0x10FFFF);
      })
      .join("")
      .replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[char]);
    const finite = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
    const safeItems = (Array.isArray(meal.items) ? meal.items : []).filter((item) => item && typeof item === "object").map((item) => ({
      ...item,
      calories: finite(item.calories),
      protein: finite(item.protein),
      carb: finite(item.carb),
      fat: finite(item.fat),
      amount: Math.max(0, finite(item.amount))
    }));
    const totals = safeItems.filter((item) => !item.excluded && item.amount > 0).reduce((sum, item) => ({
      calories: sum.calories + item.calories,
      protein: sum.protein + item.protein,
      carb: sum.carb + item.carb,
      fat: sum.fat + item.fat
    }), { calories: 0, protein: 0, carb: 0, fat: 0 });
    const title = [isEn() ? "Meal" : "Bữa", badgeInfo?.label, meal.name].filter((part) => String(part || "").trim()).join(" ");
    const lines = safeItems.length
      ? safeItems.map((item) => `${item.excluded ? (isEn() ? "[Hidden] " : "[Ẩn] ") : ""}${item.name || ""} — ${round1(item.amount)}${String(item.unit || "g").trim() || "g"} · ${Math.round(item.calories)} kcal`)
      : [isEn() ? "No foods in this meal yet." : "Chưa có món trong bữa này."];

    const width = 960;
    const maxTextWidth = 780;
    const lineHeight = 42;
    const measureCanvas = document.createElement("canvas");
    const measureContext = measureCanvas.getContext("2d");
    if (!measureContext) throw new Error("Canvas context unavailable");
    const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
    const wrapText = (value, font) => {
      measureContext.font = font;
      const words = String(value).split(/\s+/).filter(Boolean);
      const pieces = [];
      words.forEach((word) => {
        let piece = "";
        const characters = segmenter
          ? Array.from(segmenter.segment(word), (part) => part.segment)
          : Array.from(word.normalize("NFC"));
        characters.forEach((char) => {
          if (piece && measureContext.measureText(piece + char).width > maxTextWidth) {
            pieces.push(piece);
            piece = char;
          } else piece += char;
        });
        if (piece) pieces.push(piece);
      });
      const result = [];
      let current = "";
      pieces.forEach((piece) => {
        const candidate = current ? `${current} ${piece}` : piece;
        if (current && measureContext.measureText(candidate).width > maxTextWidth) {
          result.push(current);
          current = piece;
        } else current = candidate;
      });
      if (current) result.push(current);
      return result.length ? result : [String(value)];
    };
    const titleFont = "700 35px Arial, sans-serif";
    const itemFont = "25px Arial, sans-serif";
    const titleLines = wrapText(title, titleFont);
    const wrappedLines = lines.flatMap((line) => wrapText(line, itemFont));
    const titleLineHeight = 48;
    const totalsY = 76 + titleLines.length * titleLineHeight + 8;
    const macroText = `${Math.round(totals.calories)} kcal · P ${Math.round(totals.protein)}g · C ${Math.round(totals.carb)}g · F ${Math.round(totals.fat)}g`;
    const macroLines = wrapText(macroText, "23px Arial, sans-serif");
    const macroLineHeight = 28;
    const itemsStartY = totalsY + macroLines.length * macroLineHeight + 50;
    const height = itemsStartY + wrappedLines.length * lineHeight + 36;
    const outputScale = Math.min(2, Math.sqrt(16000000 / (width * height)), 16384 / height);
    if (!Number.isFinite(outputScale) || outputScale < 1) throw new Error("Meal image is too large to export safely");
    const titleSvg = titleLines.map((line, index) => `<text x="56" y="${76 + index * titleLineHeight}" font-family="Arial,sans-serif" font-size="35" font-weight="700" fill="#14221f">${cleanXml(line)}</text>`).join("");
    const macroSvg = macroLines.map((line, index) => `<text x="56" y="${totalsY + index * macroLineHeight}" font-family="Arial,sans-serif" font-size="23" fill="#53615e">${cleanXml(line)}</text>`).join("");
    const textLines = wrappedLines.map((line, index) => `<text x="56" y="${itemsStartY + index * lineHeight}" font-family="Arial,sans-serif" font-size="25" fill="#344054">${cleanXml(line)}</text>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="28" fill="#f4faf8"/><rect x="20" y="20" width="920" height="${height - 40}" rx="22" fill="#fff" stroke="#d8e5e1" stroke-width="2"/>${titleSvg}${macroSvg}<line x1="56" y1="${itemsStartY - 34}" x2="904" y2="${itemsStartY - 34}" stroke="#e5ecea"/>${textLines}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    objectUrl = URL.createObjectURL(blob);
    image = new Image();
    const imageLoaded = new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Meal SVG could not be decoded"));
    });
    image.src = objectUrl;
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(width * outputScale);
    canvas.height = Math.floor(height * outputScale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas context unavailable");
    context.scale(outputScale, outputScale);
    let svgReady = false;
    try {
      await Promise.race([imageLoaded, new Promise((_, reject) => { decodeTimer = setTimeout(() => reject(new Error("SVG load timed out")), 5000); })]);
      svgReady = image.naturalWidth > 0 && image.naturalHeight > 0;
    } catch {}
    if (svgReady) {
      try {
        context.drawImage(image, 0, 0, width, height);
      } catch {
        svgReady = false;
      }
    }
    if (!svgReady) {
      context.fillStyle = "#f4faf8";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#ffffff";
      context.fillRect(20, 20, 920, height - 40);
      context.strokeStyle = "#d8e5e1";
      context.lineWidth = 2;
      context.strokeRect(20, 20, 920, height - 40);
      context.font = "700 35px Arial, sans-serif";
      context.fillStyle = "#14221f";
      titleLines.forEach((line, index) => context.fillText(line, 56, 76 + index * titleLineHeight));
      context.font = "23px Arial, sans-serif";
      context.fillStyle = "#53615e";
      macroLines.forEach((line, index) => context.fillText(line, 56, totalsY + index * macroLineHeight));
      context.strokeStyle = "#e5ecea";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(56, itemsStartY - 34);
      context.lineTo(904, itemsStartY - 34);
      context.stroke();
      context.font = "25px Arial, sans-serif";
      context.fillStyle = "#344054";
      wrappedLines.forEach((line, index) => context.fillText(line, 56, itemsStartY + index * lineHeight));
    }
    const png = await new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("PNG export failed")), "image/png"));
    downloadUrl = URL.createObjectURL(png);
    let safeName = (String(meal.name || "meal").normalize("NFC").trim().replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-+|-+$/g, "") || "meal");
    safeName = Array.from(safeName).slice(0, 120).join("").replace(/-+$/g, "") || "meal";
    if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(safeName)) safeName = `_${safeName}`;
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    console.error("Unable to export meal image", error);
    showToast(isEn() ? "Could not create the meal image. Please try again." : "Không thể tạo ảnh bữa ăn. Vui lòng thử lại.", { error: true });
  } finally {
    if (decodeTimer) clearTimeout(decodeTimer);
    if (image) {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (downloadUrl) setTimeout(() => URL.revokeObjectURL(downloadUrl), 10000);
    activeMealImageExports.delete(meal);
    (activeMealImageButtons.get(meal) || []).forEach((button) => { button.disabled = false; });
    activeMealImageButtons.delete(meal);
  }
}

function getMealBadgeInfo(meals, targetIdx) {
  let mainNum = 0;
  let extraIndex = 0;
  for (let i = 0; i <= targetIdx; i += 1) {
    const m = meals && meals[i];
    if (!m || !m.isExtra) {
      mainNum += 1;
      extraIndex = 0;
    } else {
      extraIndex += 1;
    }
  }
  const target = meals && meals[targetIdx];
  const isExtra = Boolean(target && target.isExtra);
  const effectiveNum = Math.max(1, mainNum);
  const label = isExtra
    ? (extraIndex <= 1 ? `${effectiveNum}+` : `${effectiveNum}+${extraIndex}`)
    : String(effectiveNum);
  return {
    num: effectiveNum,
    isExtra,
    extraIndex: isExtra ? extraIndex : 0,
    label
  };
}

function addExtraMealAfter(mealIdx) {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  if (!plan || !Array.isArray(plan.meals) || !plan.meals[mealIdx]) return;

  const parentInfo = getMealBadgeInfo(plan.meals, mealIdx);
  const baseMeal = plan.meals[mealIdx];
  const cleanBaseName = String(baseMeal.name || (isEn() ? `Meal ${parentInfo.num}` : `Bữa ${parentInfo.num}`))
    .replace(/\s*(phụ|extra)(\s+\d+)?$/i, "")
    .trim();

  const newMeal = {
    id: `extra_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
    name: "",
    ratio: 0,
    isExtra: true,
    logged: false,
    loggedEntryIds: [],
    items: []
  };

  plan.meals.splice(mealIdx + 1, 0, newMeal);
  const newInfo = getMealBadgeInfo(plan.meals, mealIdx + 1);
  const suffix = newInfo.extraIndex > 1 ? ` ${newInfo.extraIndex}` : "";
  newMeal.name = isEn()
    ? `${cleanBaseName || `Meal ${newInfo.num}`} Extra${suffix}`
    : `${cleanBaseName || `Bữa ${newInfo.num}`} phụ${suffix}`;

  saveState();
  renderMealPlanResult(plan);
  showToast(
    isEn()
      ? `Added extra meal ${newInfo.label}`
      : `Đã thêm bữa phụ ${newInfo.label} (${newMeal.name})`
  );
}

function removeExtraMeal(mealIdx) {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  const meal = plan && plan.meals && plan.meals[mealIdx];
  if (!meal || !meal.isExtra) return;

  if (meal.logged) {
    unlogMealFromToday(mealIdx);
  }
  const removed = plan.meals.splice(mealIdx, 1)[0];
  saveState();
  renderMealPlanResult(plan);
  renderMacro();
  showToast(
    isEn()
      ? `Removed extra meal "${removed.name}"`
      : `Đã xoá bữa phụ "${removed.name}"`,
    {
      actionLabel: isEn() ? "Undo" : "Hoàn tác",
      onAction: () => {
        plan.meals.splice(Math.min(mealIdx, plan.meals.length), 0, removed);
        saveState();
        renderMealPlanResult(plan);
        renderMacro();
      }
    }
  );
}

function logMealsToToday(mealIndices) {
  const date = state.currentDate;
  const plan = state.mealPlans && state.mealPlans[date];
  if (!plan) return;

  const addedEntries = [];
  const touchedMeals = [];

  mealIndices.forEach((idx) => {
    const meal = plan.meals[idx];
    if (!meal || !meal.items.length) return;
    const badgeInfo = getMealBadgeInfo(plan.meals, idx);
    const mealEntryIds = [];
    meal.items.forEach((item) => {
      if (item.excluded || item.amount <= 0) return;
      const entry = {
        id: `${Date.now()}_${idx}_${Math.random().toString(16).slice(2, 8)}`,
        foodId: item.foodId,
        name: item.name,
        amount: item.amount,
        calories: item.calories,
        protein: item.protein,
        carb: item.carb,
        fat: item.fat,
        sodium: item.sodium || 0,
        mealNumber: badgeInfo.num,
        mealBadge: badgeInfo.label,
        isExtraMeal: badgeInfo.isExtra,
        mealName: meal.name || ""
      };
      addedEntries.push(entry);
      mealEntryIds.push(entry.id);
      if (item.foodId) foodUsage[item.foodId] = (foodUsage[item.foodId] || 0) + 1;
    });
    if (mealEntryIds.length) {
      meal.logged = true;
      meal.loggedEntryIds = [...(meal.loggedEntryIds || []), ...mealEntryIds];
      touchedMeals.push({ idx, entryIds: mealEntryIds });
    }
  });

  if (!addedEntries.length) {
    showToast("Không có món hợp lệ để ghi nhận", { error: true });
    return;
  }

  saveFoodUsage();
  if (!state.foodEntries[date]) state.foodEntries[date] = [];
  state.foodEntries[date].push(...addedEntries);
  recalcTotals();
  saveState();
  renderAll();

  const addedIds = new Set(addedEntries.map((e) => e.id));
  showToast(`Đã ghi nhận ${addedEntries.length} món vào ngày ${formatDate(date)}`, {
    actionLabel: "Hoàn tác",
    onAction: () => {
      state.foodEntries[date] = (state.foodEntries[date] || []).filter((e) => !addedIds.has(e.id));
      addedEntries.forEach((e) => {
        if (e.foodId) foodUsage[e.foodId] = Math.max(0, (foodUsage[e.foodId] || 1) - 1);
      });
      saveFoodUsage();
      touchedMeals.forEach(({ idx, entryIds }) => {
        const m = plan.meals[idx];
        if (!m) return;
        const dropSet = new Set(entryIds);
        m.loggedEntryIds = (m.loggedEntryIds || []).filter((id) => !dropSet.has(id));
        if (!m.loggedEntryIds.length) m.logged = false;
      });
      recalcTotals();
      saveState();
      renderAll();
    }
  });
}

function unlogMealFromToday(mealIdx) {
  const date = state.currentDate;
  const plan = state.mealPlans && state.mealPlans[date];
  const meal = plan && plan.meals && plan.meals[mealIdx];
  if (!meal || !meal.logged) return;

  const entries = state.foodEntries[date] || [];
  const removedEntries = [];

  if (Array.isArray(meal.loggedEntryIds) && meal.loggedEntryIds.length) {
    const idSet = new Set(meal.loggedEntryIds);
    state.foodEntries[date] = entries.filter((e) => {
      if (idSet.has(e.id)) {
        removedEntries.push(e);
        return false;
      }
      return true;
    });
  } else {
    // Fallback for meals logged before loggedEntryIds tracking
    const remaining = [...entries];
    (meal.items || []).forEach((it) => {
      const foundIdx = remaining.findIndex((e) => e.foodId === it.foodId && round1(e.amount) === round1(it.amount));
      if (foundIdx !== -1) {
        removedEntries.push(remaining.splice(foundIdx, 1)[0]);
      }
    });
    state.foodEntries[date] = remaining;
  }

  removedEntries.forEach((e) => {
    if (e.foodId) foodUsage[e.foodId] = Math.max(0, (foodUsage[e.foodId] || 1) - 1);
  });
  saveFoodUsage();

  meal.logged = false;
  meal.loggedEntryIds = [];
  recalcTotals();
  saveState();
  renderAll();
  showToast(`Đã hoàn tác "${meal.name}"${removedEntries.length ? ` (gỡ ${removedEntries.length} món)` : ""}`);
}

function logMealToToday(mealIdx) {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  const meal = plan && plan.meals && plan.meals[mealIdx];
  if (!meal) return;
  if (meal.logged) {
    unlogMealFromToday(mealIdx);
  } else {
    logMealsToToday([mealIdx]);
  }
}

let saveMealCallback = null;

function openSaveMealDialog({ title = "Lưu meal", initialName = "", onSave }) {
  saveMealDialogTitleEl.textContent = title;
  saveMealNameInput.value = initialName;
  saveMealCallback = onSave;
  openDialog(saveMealDialog);
  requestAnimationFrame(() => {
    saveMealNameInput.focus();
    saveMealNameInput.select();
  });
}

saveMealForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const chosenName = saveMealNameInput.value.trim();
  if (!chosenName) {
    saveMealNameInput.classList.add("invalid");
    saveMealNameInput.focus();
    return;
  }
  saveMealNameInput.classList.remove("invalid");
  const cb = saveMealCallback;
  saveMealCallback = null;
  closeDialog(saveMealDialog);
  if (cb) cb(chosenName);
});

function loadSavedPlanForCurrentDate(savedPlan) {
  if (!state.mealPlans) state.mealPlans = {};
  // Support both full saved daily plans (savedPlan.meals) and any legacy single-meal entries (savedPlan.items)
  const meals = Array.isArray(savedPlan.meals)
    ? savedPlan.meals.map((m, idx) => ({
        id: m.id || `meal_${idx + 1}`,
        name: m.name || `Bữa ${idx + 1}`,
        ratio: m.ratio || 0,
        isExtra: Boolean(m.isExtra),
        logged: false,
        items: (m.items || []).map((it) => ({ ...it }))
      }))
    : [{
        id: "meal_1",
        name: savedPlan.name || "Bữa 1",
        ratio: 1,
        logged: false,
        items: (savedPlan.items || []).map((it) => ({ ...it }))
      }];

  const fallbackTotals = computePlanTotals({ meals });
  state.mealPlans[state.currentDate] = {
    createdAt: new Date().toISOString(),
    savedPlanName: savedPlan.name,
    targets: savedPlan.targets ? { ...savedPlan.targets } : {
      calories: Math.round(fallbackTotals.calories),
      protein: Math.round(fallbackTotals.protein),
      carb: Math.round(fallbackTotals.carb),
      fat: Math.round(fallbackTotals.fat)
    },
    mealCount: savedPlan.mealCount || meals.length,
    splitMode: savedPlan.splitMode || "natural",
    aiNote: savedPlan.aiNote || "",
    selectedFoods: Array.isArray(savedPlan.selectedFoods) ? savedPlan.selectedFoods.map((x) => ({ ...x })) : [],
    meals
  };

  planEditingExisting = false;
  saveState();
  renderMealPlanView();
  renderMacro();
  showToast(`Đã mở thực đơn "${savedPlan.name}" cho ngày ${formatDate(state.currentDate)}`);
}

function formatMealCountSummary(mealsArr) {
  const list = Array.isArray(mealsArr) ? mealsArr : [];
  const extraCount = list.filter((m) => m && m.isExtra).length;
  const mainCount = list.length - extraCount;
  if (extraCount > 0) {
    return isEn()
      ? `${mainCount} main +${extraCount} extra`
      : `${mainCount} chính +${extraCount} phụ`;
  }
  return isEn()
    ? `${mainCount} meal${mainCount === 1 ? "" : "s"}`
    : `${mainCount} bữa`;
}

function renderSavedMeals() {
  if (!savedMealsListEl || !savedMealsEmptyEl) return;
  const savedList = Array.isArray(state.savedMeals) ? state.savedMeals : [];
  savedMealsListEl.innerHTML = "";
  savedMealsEmptyEl.hidden = savedList.length > 0;

  savedList.forEach((sp, idx) => {
    const mealsArr = Array.isArray(sp.meals) ? sp.meals : [{ name: sp.name, items: sp.items || [] }];
    const totals = computePlanTotals({ meals: mealsArr });

    const li = document.createElement("li");
    li.className = "saved-meal-card";

    const head = document.createElement("div");
    head.className = "saved-meal-head";
    const title = document.createElement("span");
    title.className = "saved-meal-name";
    title.textContent = `${sp.name} (${formatMealCountSummary(mealsArr)})`;
    const macro = document.createElement("span");
    macro.className = "saved-meal-macro";
    macro.textContent = `${Math.round(totals.calories)} kcal · P ${Math.round(totals.protein)} · C ${Math.round(totals.carb)} · F ${Math.round(totals.fat)}`;
    head.append(title, macro);

    const itemsP = document.createElement("p");
    itemsP.className = "saved-meal-items";
    itemsP.textContent = mealsArr
      .map((m) => `${m.name}: ${(m.items || []).filter((it) => !it.excluded).map((it) => `${it.name} ${round1(it.amount)}${it.unit || "g"}`).join(", ")}`)
      .join(" | ");

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const useBtn = document.createElement("button");
    useBtn.type = "button";
    useBtn.className = "btn btn-primary btn-sm";
    useBtn.textContent = isEn() ? "Use for today" : "Dùng cho ngày này";
    useBtn.addEventListener("click", () => loadSavedPlanForCurrentDate(sp));

    // Export dropdown for this saved plan
    const expWrap = document.createElement("div");
    expWrap.className = "plan-gen-menu saved-export-menu";
    const expBtn = document.createElement("button");
    expBtn.type = "button";
    expBtn.className = "btn btn-secondary btn-sm";
    expBtn.setAttribute("aria-expanded", "false");
    expBtn.appendChild(svgIcon("i-download"));
    expBtn.appendChild(document.createTextNode(isEn() ? "Export" : "Xuất"));
    const caret = document.createElement("span");
    caret.className = "caret";
    caret.setAttribute("aria-hidden", "true");
    expBtn.appendChild(caret);

    const expDrop = document.createElement("div");
    expDrop.className = "mode-dropdown plan-export-dropdown";
    expDrop.setAttribute("role", "menu");
    expDrop.hidden = true;

    const normalizedForExport = {
      savedPlanName: sp.name,
      targets: sp.targets || {
        calories: Math.round(totals.calories),
        protein: Math.round(totals.protein),
        carb: Math.round(totals.carb),
        fat: Math.round(totals.fat)
      },
      mealCount: sp.mealCount || mealsArr.length,
      splitMode: sp.splitMode || "natural",
      aiNote: sp.aiNote || "",
      selectedFoods: Array.isArray(sp.selectedFoods) ? sp.selectedFoods : [],
      meals: mealsArr
    };

    const pdfOpt = document.createElement("button");
    pdfOpt.type = "button";
    pdfOpt.className = "mode-option plan-gen-option";
    pdfOpt.setAttribute("role", "menuitem");
    pdfOpt.innerHTML = isEn()
      ? '<span>Export PDF</span><span class="mode-option-sub">Print / Save PDF</span>'
      : '<span>Xuất PDF</span><span class="mode-option-sub">Bản in / Lưu PDF</span>';
    pdfOpt.addEventListener("click", () => {
      expDrop.hidden = true;
      expBtn.setAttribute("aria-expanded", "false");
      exportMealPlanToPdf(normalizedForExport);
    });

    const jsonOpt = document.createElement("button");
    jsonOpt.type = "button";
    jsonOpt.className = "mode-option plan-gen-option";
    jsonOpt.setAttribute("role", "menuitem");
    jsonOpt.innerHTML = isEn()
      ? '<span>Export re-importable JSON</span><span class="mode-option-sub">Backup &amp; restore</span>'
      : '<span>Xuất file nhập lại (JSON)</span><span class="mode-option-sub">Sao lưu &amp; mở lại</span>';
    jsonOpt.addEventListener("click", () => {
      expDrop.hidden = true;
      expBtn.setAttribute("aria-expanded", "false");
      exportMealPlanToJson(normalizedForExport);
    });

    expBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = expDrop.hidden;
      document.querySelectorAll(".saved-export-menu .mode-dropdown").forEach((d) => {
        if (d !== expDrop) {
          d.hidden = true;
          const b = d.previousElementSibling;
          if (b) b.setAttribute("aria-expanded", "false");
        }
      });
      expDrop.hidden = !willOpen;
      expBtn.setAttribute("aria-expanded", String(willOpen));
    });

    expDrop.append(pdfOpt, jsonOpt);
    expWrap.append(expBtn, expDrop);

    const renameBtn = document.createElement("button");
    renameBtn.type = "button";
    renameBtn.className = "btn btn-secondary btn-sm";
    renameBtn.textContent = isEn() ? "Rename" : "Đổi tên";
    renameBtn.addEventListener("click", () => {
      openSaveMealDialog({
        title: isEn() ? "Rename meal plan" : "Đổi tên thực đơn",
        initialName: sp.name,
        onSave: (newName) => {
          sp.name = newName;
          saveState();
          renderSavedMeals();
          showToast(isEn() ? `Renamed to "${newName}"` : `Đã đổi tên thành "${newName}"`);
        }
      });
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-ghost btn-sm";
    delBtn.textContent = isEn() ? "Delete" : "Xoá";
    delBtn.addEventListener("click", () => {
      const removed = state.savedMeals.splice(idx, 1)[0];
      saveState();
      renderSavedMeals();
      showToast(isEn() ? `Deleted meal plan "${removed.name}"` : `Đã xoá thực đơn "${removed.name}"`, {
        actionLabel: isEn() ? "Undo" : "Hoàn tác",
        onAction: () => {
          state.savedMeals.splice(Math.min(idx, state.savedMeals.length), 0, removed);
          saveState();
          renderSavedMeals();
        }
      });
    });

    actions.append(useBtn, expWrap, renameBtn, delBtn);
    li.append(head, itemsP, actions);
    savedMealsListEl.appendChild(li);
  });
}

let planStickyMode = "ratio"; // "ratio" | "diff"
let planSummaryOutOfView = false;
let planSummaryObserver = null;

function updatePlanStickyVisibility(forceHide) {
  if (!planStickyBarEl) return;
  const active =
    !forceHide &&
    currentView === "plan" &&
    !planResultSectionEl.hidden &&
    planSummaryOutOfView;
  planStickyBarEl.hidden = !active;
  if (active) {
    requestAnimationFrame(() => planStickyBarEl.classList.add("is-visible"));
  } else {
    planStickyBarEl.classList.remove("is-visible");
  }
}

function renderPlanStickyBar(actual, targets) {
  if (!planStickyToggleEl) return;
  planStickyToggleEl.innerHTML = "";
  const fmt = (n) => Math.round(n).toLocaleString(getLocale());
  const defs = [
    ["calories", isEn() ? "Cal" : "Calo", actual.calories, targets.calories, ""],
    ["protein", "P", actual.protein, targets.protein, "g"],
    ["carb", "C", actual.carb, targets.carb, "g"],
    ["fat", "F", actual.fat, targets.fat, "g"]
  ];

  defs.forEach(([key, label, a, target, unit]) => {
    const cell = document.createElement("div");
    const ratio = target > 0 ? Math.abs(a - target) / target : 0;
    const cls = target > 0 ? (ratio <= 0.1 ? "is-close" : "is-off") : "";
    cell.className = `sticky-stat ${cls}`;
    cell.dataset.macro = key;

    const lbl = document.createElement("span");
    lbl.className = "sticky-stat-label";
    lbl.textContent = label;

    const val = document.createElement("span");
    val.className = "sticky-stat-val";
    if (planStickyMode === "diff") {
      const diff = Math.round(a - target);
      val.textContent = diff === 0 ? "✓" : `${diff > 0 ? "+" : ""}${diff}${unit}`;
    } else {
      val.textContent = `${fmt(a)}/${fmt(target)}`;
    }

    const track = document.createElement("div");
    track.className = "sticky-bar-track";
    const fill = document.createElement("div");
    fill.className = "sticky-bar-fill";
    fill.style.width = `${target > 0 ? Math.min(100, (a / target) * 100) : 0}%`;
    track.appendChild(fill);

    cell.append(lbl, val, track);
    planStickyToggleEl.appendChild(cell);
  });
}

if (planStickyToggleEl) {
  planStickyToggleEl.addEventListener("click", () => {
    planStickyMode = planStickyMode === "ratio" ? "diff" : "ratio";
    const plan = state.mealPlans && state.mealPlans[state.currentDate];
    if (plan) renderPlanStickyBar(computePlanTotals(plan), plan.targets || {});
  });
}

if (planStickyTopBtnEl) {
  planStickyTopBtnEl.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function setupPlanSummaryObserver() {
  if (typeof IntersectionObserver === "undefined") return;
  const panel = document.querySelector(".plan-summary-panel");
  if (!panel) return;
  if (planSummaryObserver) planSummaryObserver.disconnect();
  planSummaryObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      planSummaryOutOfView = Boolean(entry && !entry.isIntersecting && entry.boundingClientRect.top < 0);
      updatePlanStickyVisibility();
    },
    { threshold: 0.1 }
  );
  planSummaryObserver.observe(panel);
}

function applyPlanSummaryLayout(layout) {
  const valid = ["top", "left", "right"].includes(layout) ? layout : "top";
  if (planResultSectionEl) planResultSectionEl.dataset.planLayout = valid;
  planLayoutBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.planLayout === valid);
  });
}

planLayoutBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.planLayout || "top";
    state.planSummaryLayout = next;
    applyPlanSummaryLayout(next);
    saveState();
  });
});

function renderMealPlanView() {
  if (!planDateLabelEl) return;
  planDateLabelEl.textContent = formatDate(state.currentDate);
  if (!state.mealPlans) state.mealPlans = {};
  if (!Array.isArray(state.savedMeals)) state.savedMeals = [];
  applyPlanSummaryLayout(state.planSummaryLayout || "top");

  if (!planTargetsInitialized) {
    fillPlanTargets("goal");
  }

  const savedPlan = state.mealPlans[state.currentDate];
  if (savedPlan && !planEditingExisting) {
    planWizardEl.hidden = true;
    planResultSectionEl.hidden = false;
    renderMealPlanResult(savedPlan);
    setupPlanSummaryObserver();
  } else {
    planWizardEl.hidden = false;
    planResultSectionEl.hidden = true;
    planSummaryOutOfView = false;
    updatePlanStickyVisibility(true);
    setPlanWizardStep(planWizardStep);
  }
  renderSavedMeals();
}

// Meal Plan events
planStepBtns.forEach((btn) => {
  btn.addEventListener("click", () => setPlanWizardStep(Number(btn.dataset.planStep)));
});

document.querySelectorAll("[data-plan-next]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = Number(btn.dataset.planNext);
    if (next === 3 && planSelectedMap.size === 0) {
      showToast("Hãy chọn ít nhất 1 món ăn trước khi chia bữa", { error: true });
      return;
    }
    setPlanWizardStep(next);
  });
});

document.querySelectorAll("[data-plan-prev]").forEach((btn) => {
  btn.addEventListener("click", () => setPlanWizardStep(Number(btn.dataset.planPrev)));
});

[planTargetCaloriesInput, planTargetProteinInput, planTargetCarbInput, planTargetFatInput].forEach((inp) => {
  inp.addEventListener("input", () => {
    planTargetsInitialized = true;
    updatePlanMacroBalanceHint();
  });
});

planFillGoalBtn.addEventListener("click", () => {
  fillPlanTargets("goal");
  showToast("Đã điền mục tiêu cả ngày");
});

planFillRemainingBtn.addEventListener("click", () => {
  fillPlanTargets("remaining");
  showToast("Đã điền phần còn thiếu hôm nay");
});

planClearFoodsBtn.addEventListener("click", () => {
  planSelectedMap.clear();
  renderPlanFoodPicker();
});

planFoodSearchInput.addEventListener("input", renderPlanFoodPicker);

planCategoryTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    planCategoryFilter = btn.dataset.planCat;
    renderPlanFoodPicker();
  });
});

planMealCountBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    planMealCount = Number(btn.dataset.meals) || 3;
    planMealCountBtns.forEach((b) => b.classList.toggle("active", b === btn));
    renderPlanStep3Summary();
  });
});

planSplitModeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    planSplitMode = btn.dataset.split || "natural";
    planSplitModeBtns.forEach((b) => b.classList.toggle("active", b === btn));
    renderPlanStep3Summary();
  });
});

function closePlanGenDropdown() {
  if (!planGenDropdown || !planGenBtn) return;
  planGenDropdown.hidden = true;
  planGenBtn.setAttribute("aria-expanded", "false");
}

planGenBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const willOpen = planGenDropdown.hidden;
  planGenDropdown.hidden = !willOpen;
  planGenBtn.setAttribute("aria-expanded", String(willOpen));
});

document.addEventListener("click", (e) => {
  if (planGenDropdown && !planGenDropdown.hidden && !planGenMenu.contains(e.target)) {
    closePlanGenDropdown();
  }
  if (planExportDropdown && !planExportDropdown.hidden && !planExportMenu.contains(e.target)) {
    closePlanExportDropdown();
  }
  document.querySelectorAll(".saved-export-menu").forEach((wrap) => {
    const drop = wrap.querySelector(".mode-dropdown");
    const btn = wrap.querySelector("button");
    if (drop && !drop.hidden && !wrap.contains(e.target)) {
      drop.hidden = true;
      if (btn) btn.setAttribute("aria-expanded", "false");
    }
  });
});

function validatePlanInputs() {
  const targets = getPlanTargetsFromInputs();
  if (targets.calories <= 0 && targets.protein <= 0 && targets.carb <= 0 && targets.fat <= 0) {
    showToast("Hãy nhập mục tiêu dinh dưỡng ở Bước 1", { error: true });
    setPlanWizardStep(1);
    return null;
  }

  const selectedItems = [];
  planSelectedMap.forEach((cfg, id) => {
    const food = FOOD_DATABASE.find((f) => f.id === id);
    if (food) selectedItems.push({ food, fixedAmount: cfg.fixedAmount });
  });

  if (!selectedItems.length) {
    showToast("Hãy chọn ít nhất 1 món ăn ở Bước 2", { error: true });
    setPlanWizardStep(2);
    return null;
  }
  return { targets, selectedItems };
}

function saveAndShowMealPlan({ targets, meals, aiNote = "" }) {
  if (!state.mealPlans) state.mealPlans = {};
  state.mealPlans[state.currentDate] = {
    createdAt: new Date().toISOString(),
    targets,
    mealCount: planMealCount,
    splitMode: planSplitMode,
    aiNote,
    selectedFoods: Array.from(planSelectedMap.entries()).map(([id, cfg]) => ({ id, fixedAmount: cfg.fixedAmount })),
    meals
  };

  planEditingExisting = false;
  saveState();
  renderMealPlanView();
  renderMacro();
}

generateMealPlanBtn.addEventListener("click", () => {
  closePlanGenDropdown();
  const valid = validatePlanInputs();
  if (!valid) return;

  const dailySolved = solveDailyFoodAmounts(valid.targets, valid.selectedItems);
  const meals = distributeFoodsIntoMeals(dailySolved, planMealCount, planSplitMode);
  saveAndShowMealPlan({ targets: valid.targets, meals });
  showToast(`Đã tạo thực đơn ${planMealCount} bữa cho ngày ${formatDate(state.currentDate)}`);
});

async function generateMealPlanWithAi() {
  closePlanGenDropdown();
  const useQwen = aiProvider === "qwen";
  const activeKey = useQwen ? qwenApiKey : geminiApiKey;
  if (!activeKey) {
    showToast(`Cần ${useQwen ? "Qwen" : "Gemini"} API key để dùng AI gợi ý.`, {
      error: true,
      actionLabel: isEn() ? "Open Profile" : "Mở Hồ sơ",
      onAction: () => {
        showView("profile");
        (useQwen ? qwenApiKeyInput : geminiApiKeyInput).focus();
      }
    });
    return;
  }

  const valid = validatePlanInputs();
  if (!valid) return;

  const { targets, selectedItems } = valid;
  const tpl = MEAL_TEMPLATES[planMealCount] || MEAL_TEMPLATES[3];
  const ratios = getPlanSplitRatios(planMealCount, planSplitMode);
  const foodCatalogText = selectedItems.map(({ food, fixedAmount }) =>
    `- foodId: "${food.id}" | Tên: ${food.name} | Nhóm: ${CATEGORY_LABELS[normalizeFood(food).category]} | ${food.baseAmount}${food.unit} = ${food.calories} kcal, P ${food.protein}g, C ${food.carb}g, F ${food.fat}g${fixedAmount ? ` | TỔNG CỐ ĐỊNH CẢ NGÀY: ${fixedAmount}g` : ""}`
  ).join("\n");

  const prompt = [
    "Bạn là chuyên gia dinh dưỡng. Hãy lập thực đơn chi tiết trong ngày CHỈ sử dụng các món trong danh sách dưới đây.",
    `MỤC TIÊU CẢ NGÀY: ${Math.round(targets.calories)} kcal, Protein ${Math.round(targets.protein)}g, Carb ${Math.round(targets.carb)}g, Fat ${Math.round(targets.fat)}g.`,
    `SỐ BỮA: ${planMealCount} bữa (${tpl.names.map((n, i) => `${n} ~${Math.round(ratios[i] * 100)}%`).join(", ")}).`,
    "DANH SÁCH MÓN ĐƯỢC PHÉP DÙNG:",
    foodCatalogText,
    "",
    "QUY TẮC BẮT BUỘC:",
    "1. Chỉ dùng đúng foodId có trong danh sách trên, khối lượng (amount) là số gram dương làm tròn bội số 5g.",
    "2. Phối hợp món hợp lý theo từng bữa (VD: bữa sáng gọn nhẹ, bữa trưa/tối đủ đạm-tinh bột-rau, không dồn tất cả món vào 1 bữa).",
    "3. Nếu món có ghi TỔNG CỐ ĐỊNH CẢ NGÀY thì tổng lượng món đó qua các bữa phải khớp lượng cố định.",
    "4. CHỈ TRẢ VỀ JSON HỢP LỆ (không kèm giải thích ngoài JSON) theo cấu trúc:",
    '{"meals":[{"name":"Tên bữa gợi ý ngắn gọn","items":[{"foodId":"id_mon","amount":100}]}],"note":"1 câu mẹo chế biến hoặc lưu ý ngắn gọn bằng tiếng Việt"}'
  ].join("\n");

  planGenBtn.disabled = true;
  planGenBtn.classList.add("is-loading");
  planGenBtnLabelEl.textContent = "AI đang lên thực đơn...";

  try {
    let rawText = "";
    if (useQwen) {
      rawText = await callQwenChatCompletion({
        messages: [{ role: "user", content: prompt }],
        jsonMode: true
      });
    } else {
      const candidateModels = [
        geminiModel,
        ...GEMINI_FALLBACK_MODELS.filter((m) => m !== geminiModel)
      ];

      let data = null;
      let usedModel = geminiModel;
      let last404 = "";

      for (const modelName of candidateModels) {
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" }
          })
        });

        if (res.ok) {
          data = await res.json();
          usedModel = modelName;
          break;
        }

        let errMsg = res.statusText;
        try {
          const errData = await res.json();
          errMsg = errData.error?.message || errMsg;
        } catch {}

        if (res.status === 404) {
          last404 = `404 (${modelName}): ${errMsg}`;
          continue;
        }
        throw new Error(`Gemini API lỗi ${res.status}: ${errMsg}`);
      }

      if (!data) throw new Error(last404 || "Không tìm thấy model Gemini khả dụng");
      if (usedModel !== geminiModel) {
        geminiModel = saveGeminiModel(usedModel);
        if (geminiModelInput) geminiModelInput.value = geminiModel;
      }

      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }
    const jsonText = rawText.replace(/```json\r?\n?/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(jsonText);

    if (!parsed || !Array.isArray(parsed.meals) || !parsed.meals.length) {
      throw new Error("AI trả về dữ liệu không đúng cấu trúc bữa ăn");
    }

    const foodById = new Map(selectedItems.map((x) => [x.food.id, x.food]));
    const meals = parsed.meals.map((m, idx) => {
      const items = (Array.isArray(m.items) ? m.items : [])
        .map((it) => {
          const food = foodById.get(it.foodId) || FOOD_DATABASE.find((f) => f.id === it.foodId);
          const amt = Math.max(5, roundToStep(Number(it.amount) || 0, 5));
          return food && amt > 0 ? calcEntryNutrition(food, amt) : null;
        })
        .filter(Boolean);
      return {
        id: `meal_${idx + 1}`,
        name: String(m.name || tpl.names[idx] || `Bữa ${idx + 1}`).trim(),
        ratio: ratios[idx] || 1 / parsed.meals.length,
        logged: false,
        items
      };
    }).filter((m) => m.items.length > 0);

    if (!meals.length) {
      throw new Error("AI không khớp được món nào trong danh sách đã chọn");
    }

    saveAndShowMealPlan({
      targets,
      meals,
      aiNote: typeof parsed.note === "string" ? parsed.note.trim() : ""
    });
    showToast(`AI đã gợi ý thực đơn ${meals.length} bữa`);
  } catch (err) {
    console.error("AI Meal Plan error:", err);
    showToast(err.message || "Không tạo được thực đơn bằng AI", { error: true });
  } finally {
    planGenBtn.disabled = false;
    planGenBtn.classList.remove("is-loading");
    planGenBtnLabelEl.textContent = "Tạo thực đơn";
  }
}

generateMealPlanAiBtn.addEventListener("click", generateMealPlanWithAi);

editPlanBtn.addEventListener("click", () => {
  const saved = state.mealPlans && state.mealPlans[state.currentDate];
  if (saved) {
    planTargetCaloriesInput.value = String(saved.targets.calories);
    planTargetProteinInput.value = String(saved.targets.protein);
    planTargetCarbInput.value = String(saved.targets.carb);
    planTargetFatInput.value = String(saved.targets.fat);
    planTargetsInitialized = true;
    planSelectedMap = new Map((saved.selectedFoods || []).map((x) => [x.id, { fixedAmount: x.fixedAmount }]));
    planMealCount = saved.mealCount || 3;
    planSplitMode = saved.splitMode || "natural";
    planMealCountBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.meals) === planMealCount));
    planSplitModeBtns.forEach((b) => b.classList.toggle("active", b.dataset.split === planSplitMode));
  }
  planEditingExisting = true;
  planWizardStep = 1;
  renderMealPlanView();
});

applyFullPlanBtn.addEventListener("click", () => {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  if (!plan) return;
  const unlogged = plan.meals.map((m, i) => (m.logged ? -1 : i)).filter((i) => i >= 0);
  if (!unlogged.length) {
    showToast("Tất cả các bữa trong thực đơn đã được ghi nhận");
    return;
  }
  logMealsToToday(unlogged);
});

saveFullPlanBtn.addEventListener("click", () => {
  const plan = state.mealPlans && state.mealPlans[state.currentDate];
  if (!plan || !Array.isArray(plan.meals) || !plan.meals.length) return;
  const totals = computePlanTotals(plan);
  const defaultName = plan.savedPlanName || `Thực đơn ${formatMealCountSummary(plan.meals)} · ${Math.round(totals.calories)} kcal`;
  openSaveMealDialog({
    title: "Lưu thực đơn tổng",
    initialName: defaultName,
    onSave: (chosenName) => {
      if (!Array.isArray(state.savedMeals)) state.savedMeals = [];
      state.savedMeals.unshift({
        id: `saved_plan_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
        name: chosenName,
        createdAt: new Date().toISOString(),
        targets: { ...plan.targets },
        mealCount: plan.mealCount || plan.meals.length,
        splitMode: plan.splitMode || "natural",
        aiNote: plan.aiNote || "",
        selectedFoods: Array.isArray(plan.selectedFoods) ? plan.selectedFoods.map((x) => ({ ...x })) : [],
        meals: plan.meals.map((m) => ({
          id: m.id,
          name: m.name,
          ratio: m.ratio,
          isExtra: Boolean(m.isExtra),
          logged: false,
          items: (m.items || []).map((it) => ({ ...it }))
        }))
      });
      plan.savedPlanName = chosenName;
      saveState();
      renderSavedMeals();
      showToast(`Đã lưu thực đơn "${chosenName}"`);
    }
  });
});

function closePlanExportDropdown() {
  if (!planExportDropdown || !exportPlanBtn) return;
  planExportDropdown.hidden = true;
  exportPlanBtn.setAttribute("aria-expanded", "false");
}

exportPlanBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const willOpen = planExportDropdown.hidden;
  planExportDropdown.hidden = !willOpen;
  exportPlanBtn.setAttribute("aria-expanded", String(willOpen));
});

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function exportMealPlanToPdf(planOverride) {
  closePlanExportDropdown();
  const plan = planOverride || (state.mealPlans && state.mealPlans[state.currentDate]);
  if (!plan || !Array.isArray(plan.meals) || !plan.meals.length) {
    showToast("Chưa có thực đơn để xuất PDF", { error: true });
    return;
  }

  const totals = computePlanTotals(plan);
  const t = plan.targets || { calories: 0, protein: 0, carb: 0, fat: 0 };
  const title = plan.savedPlanName || `Thực đơn ngày ${formatDate(state.currentDate)}`;
  const fmt = (n) => Math.round(n).toLocaleString("vi-VN");

  const mealsHtml = plan.meals.map((meal) => {
    const activeItems = (meal.items || []).filter((it) => !it.excluded && it.amount > 0);
    const mTotals = activeItems.reduce(
      (acc, it) => ({
        calories: acc.calories + it.calories,
        protein: acc.protein + it.protein,
        carb: acc.carb + it.carb,
        fat: acc.fat + it.fat
      }),
      { calories: 0, protein: 0, carb: 0, fat: 0 }
    );
    const rows = activeItems.length
      ? activeItems.map((it) => `
          <tr>
            <td>${escapeHtml(it.name)}</td>
            <td class="num">${round1(it.amount)} ${escapeHtml(it.unit || "g")}</td>
            <td class="num">${Math.round(it.calories)} kcal</td>
            <td class="num">${round1(it.protein)} g</td>
            <td class="num">${round1(it.carb)} g</td>
            <td class="num">${round1(it.fat)} g</td>
          </tr>`).join("")
      : `<tr><td colspan="6" class="empty">Không có món được tính trong bữa này</td></tr>`;

    return `
      <section class="meal">
        <div class="meal-head">
          <h2>${escapeHtml(meal.name)}</h2>
          <span class="num">${fmt(mTotals.calories)} kcal · P ${Math.round(mTotals.protein)}g · C ${Math.round(mTotals.carb)}g · F ${Math.round(mTotals.fat)}g</span>
        </div>
        <table>
          <thead><tr><th>Món ăn</th><th class="num">Khối lượng</th><th class="num">Calo</th><th class="num">Protein</th><th class="num">Carb</th><th class="num">Fat</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </section>`;
  }).join("");

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Be Vietnam Pro", "Segoe UI", Arial, sans-serif; color: #17191c; margin: 0; padding: 28px; line-height: 1.45; }
  .head { border-bottom: 3px solid #b3122a; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .head h1 { margin: 0; font-size: 22px; }
  .head span { color: #5b636e; font-size: 13px; }
  .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .stat { border: 1px solid #d6dbe1; border-radius: 10px; padding: 10px 12px; background: #f4f6f8; }
  .stat small { display: block; font-size: 12px; color: #5b636e; }
  .stat strong { font-size: 16px; }
  .note { padding: 10px 12px; border-radius: 8px; background: #fbe9eb; color: #8c0d20; font-size: 13px; margin-bottom: 16px; }
  .meal { border: 1px solid #d6dbe1; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; page-break-inside: avoid; }
  .meal-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 8px; }
  .meal-head h2 { margin: 0; font-size: 16px; color: #b3122a; }
  .meal-head span { font-size: 12px; color: #4b525c; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 6px 8px; border-bottom: 1px solid #e6e9ee; text-align: left; }
  th { color: #5b636e; font-weight: 600; font-size: 12px; }
  tbody tr:last-child td { border-bottom: 0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .empty { text-align: center; color: #5b636e; }
  @media print { body { padding: 12px; } }
</style>
</head>
<body>
  <header class="head">
    <h1>${escapeHtml(title)}</h1>
    <span>Ngày ${escapeHtml(formatDate(state.currentDate))} · ${escapeHtml(formatMealCountSummary(plan.meals))}</span>
  </header>
  <div class="summary">
    <div class="stat"><small>Calo</small><strong class="num">${fmt(totals.calories)} / ${fmt(t.calories)} kcal</strong></div>
    <div class="stat"><small>Protein</small><strong class="num">${fmt(totals.protein)} / ${fmt(t.protein)} g</strong></div>
    <div class="stat"><small>Carb</small><strong class="num">${fmt(totals.carb)} / ${fmt(t.carb)} g</strong></div>
    <div class="stat"><small>Fat</small><strong class="num">${fmt(totals.fat)} / ${fmt(t.fat)} g</strong></div>
  </div>
  ${plan.aiNote ? `<div class="note"><strong>Gợi ý:</strong> ${escapeHtml(plan.aiNote)}</div>` : ""}
  ${mealsHtml}
</body>
</html>`;

  // Use a hidden iframe to print directly so browsers never block it as a pop-up
  const existingFrame = document.getElementById("pdfPrintFrame");
  if (existingFrame) existingFrame.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "pdfPrintFrame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      iframe.remove();
      showToast(isEn() ? "Unable to open print preview." : "Không thể mở bản xem trước in.", { error: true });
      return;
    }
    const cleanup = () => setTimeout(() => iframe.remove(), 500);
    win.addEventListener("afterprint", cleanup, { once: true });
    try {
      win.focus();
      win.print();
    } catch {
      cleanup();
      showToast(isEn() ? "Unable to open print dialog." : "Không thể mở hộp thoại in PDF.", { error: true });
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

function exportMealPlanToJson(planOverride) {
  closePlanExportDropdown();
  const plan = planOverride || (state.mealPlans && state.mealPlans[state.currentDate]);
  if (!plan || !Array.isArray(plan.meals) || !plan.meals.length) {
    showToast("Chưa có thực đơn để xuất file", { error: true });
    return;
  }

  // Include referenced foods so importing on another device also restores custom foods
  const usedIds = new Set();
  plan.meals.forEach((m) => (m.items || []).forEach((it) => { if (it.foodId) usedIds.add(it.foodId); }));
  (plan.selectedFoods || []).forEach((x) => { if (x.id) usedIds.add(x.id); });
  const referencedFoods = FOOD_DATABASE
    .filter((f) => usedIds.has(f.id))
    .map((f) => normalizeFood({ ...f }));

  const payload = {
    version: 1,
    type: "daily_meal_plan",
    exportedAt: new Date().toISOString(),
    date: state.currentDate,
    plan: {
      savedPlanName: plan.savedPlanName || `Thực đơn ${formatDate(state.currentDate)}`,
      targets: { ...plan.targets },
      mealCount: plan.mealCount || plan.meals.length,
      splitMode: plan.splitMode || "natural",
      aiNote: plan.aiNote || "",
      selectedFoods: Array.isArray(plan.selectedFoods) ? plan.selectedFoods : [],
      meals: plan.meals.map((m) => ({
        id: m.id,
        name: m.name,
        ratio: m.ratio,
        isExtra: Boolean(m.isExtra),
        logged: false,
        items: (m.items || []).map((it) => ({ ...it }))
      }))
    },
    referencedFoods
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  const slug = plan.savedPlanName
    ? normalizeVi(plan.savedPlanName).replace(/\s+/g, "_").slice(0, 40)
    : state.currentDate;
  link.setAttribute("download", `meal_plan_${slug || state.currentDate}.json`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast(`Đã xuất file thực đơn (${formatMealCountSummary(plan.meals)})`);
}

function importMealPlanObject(raw) {
  const planObj = raw && raw.plan && Array.isArray(raw.plan.meals)
    ? raw.plan
    : raw && Array.isArray(raw.meals)
      ? raw
      : null;

  if (!planObj || !planObj.meals.length) {
    return { ok: false, error: "File không đúng định dạng thực đơn (thiếu danh sách bữa)" };
  }

  // Restore any referenced foods that don't exist locally yet
  if (raw && Array.isArray(raw.referencedFoods) && raw.referencedFoods.length) {
    importMenuItems(raw.referencedFoods);
  }

  const meals = planObj.meals
    .map((m, idx) => {
      const items = (Array.isArray(m.items) ? m.items : [])
        .filter((it) => it && typeof it === "object" && String(it.name || "").trim())
        .map((it) => ({
          foodId: it.foodId || "",
          name: String(it.name).trim(),
          category: it.category || "protein",
          unit: String(it.unit || "g"),
          baseAmount: Number(it.baseAmount) || 100,
          amount: Math.max(0, round1(Number(it.amount) || 0)),
          calories: Math.max(0, Number(it.calories) || 0),
          protein: Math.max(0, Number(it.protein) || 0),
          carb: Math.max(0, Number(it.carb) || 0),
          fat: Math.max(0, Number(it.fat) || 0),
          sodium: Math.max(0, Number(it.sodium) || 0),
          excluded: Boolean(it.excluded)
        }));
      return {
        id: m.id || `meal_${idx + 1}`,
        name: String(m.name || `Bữa ${idx + 1}`).trim(),
        ratio: m.isExtra ? 0 : (Number(m.ratio) || 1 / planObj.meals.length),
        isExtra: Boolean(m.isExtra),
        logged: false,
        loggedEntryIds: [],
        items
      };
    })
    .filter((m) => m.items.length > 0);

  if (!meals.length) {
    return { ok: false, error: "Thực đơn trong file không có món ăn hợp lệ" };
  }

  const totals = computePlanTotals({ meals });
  const targets = planObj.targets && typeof planObj.targets === "object"
    ? {
        calories: Math.max(0, Number(planObj.targets.calories) || Math.round(totals.calories)),
        protein: Math.max(0, Number(planObj.targets.protein) || Math.round(totals.protein)),
        carb: Math.max(0, Number(planObj.targets.carb) || Math.round(totals.carb)),
        fat: Math.max(0, Number(planObj.targets.fat) || Math.round(totals.fat))
      }
    : {
        calories: Math.round(totals.calories),
        protein: Math.round(totals.protein),
        carb: Math.round(totals.carb),
        fat: Math.round(totals.fat)
      };

  if (!state.mealPlans) state.mealPlans = {};
  state.mealPlans[state.currentDate] = {
    createdAt: new Date().toISOString(),
    savedPlanName: planObj.savedPlanName || "",
    targets,
    mealCount: planObj.mealCount || meals.length,
    splitMode: planObj.splitMode || "natural",
    aiNote: typeof planObj.aiNote === "string" ? planObj.aiNote : "",
    selectedFoods: Array.isArray(planObj.selectedFoods) ? planObj.selectedFoods : [],
    meals
  };

  planEditingExisting = false;
  saveState();
  renderMealPlanView();
  renderMacro();
  return { ok: true, mealCount: meals.length, mealSummary: formatMealCountSummary(meals) };
}

exportPlanPdfBtn.addEventListener("click", () => exportMealPlanToPdf());
exportPlanJsonBtn.addEventListener("click", () => exportMealPlanToJson());

importPlanBtn.addEventListener("click", () => importPlanInput.click());

importPlanInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const res = importMealPlanObject(parsed);
    if (!res.ok) {
      showToast(res.error, { error: true });
    } else {
      showToast(`Đã nhập thực đơn (${res.mealSummary || `${res.mealCount} bữa`}) cho ngày ${formatDate(state.currentDate)}`);
    }
  } catch (err) {
    console.error("Lỗi nhập thực đơn:", err);
    showToast("Không đọc được file thực đơn JSON", { error: true });
  } finally {
    importPlanInput.value = "";
  }
});

clearPlanBtn.addEventListener("click", async () => {
  if (!(await confirmAction(`Xoá thực đơn của ngày ${formatDate(state.currentDate)}?`, "Xoá thực đơn"))) return;
  if (state.mealPlans) delete state.mealPlans[state.currentDate];
  planEditingExisting = false;
  saveState();
  renderMealPlanView();
  renderMacro();
  showToast("Đã xoá thực đơn");
});


// ---------------- Language Switcher (VI / EN) ----------------

const langSwitchBtns = document.querySelectorAll("#langSwitch .seg");

function setText(sel, vi, en) {
  const el = typeof sel === "string" ? document.querySelector(sel) : sel;
  if (el) el.textContent = isEn() ? en : vi;
}

function setPlaceholder(sel, vi, en) {
  const el = typeof sel === "string" ? document.querySelector(sel) : sel;
  if (el) el.placeholder = isEn() ? en : vi;
}

function setBtnLabelKeepIcon(sel, vi, en) {
  const btn = document.querySelector(sel);
  if (!btn) return;
  const textNode = Array.from(btn.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim());
  const next = isEn() ? en : vi;
  if (textNode) {
    textNode.textContent = next;
  } else {
    const span = btn.querySelector("span:not(.caret)");
    if (span) span.textContent = next;
  }
}

function applyLanguage(lang, { rerender = true } = {}) {
  currentLang = lang === "en" ? "en" : "vi";
  try { localStorage.setItem(LANG_STORAGE, currentLang); } catch {}

  document.documentElement.lang = currentLang;
  document.title = isEn() ? "Calorie Calendar · TDEE & Food Tracker" : "Lịch calo · TDEE & theo dõi món ăn";

  langSwitchBtns.forEach((b) => b.classList.toggle("active", b.dataset.lang === currentLang));

  // Nav & FAB
  setText(".tabbar .brand", "Lịch calo", "Calorie Cal");
  setText('.tab[data-view="today"] span', "Hôm nay", "Today");
  setText('.tab[data-view="plan"] span', "Thực đơn", "Meal Plan");
  setText('.tab[data-view="history"] span', "Lịch sử", "History");
  setText('.tab[data-view="profile"] span', "Hồ sơ", "Profile");
  setText(".fab-add span", "Thêm món", "Add food");
  setBtnLabelKeepIcon(".add-inline", "Thêm món", "Add food");

  // Today view
  setText("#goTodayBtn", "Về hôm nay", "Back to today");
  const firstRunP = document.querySelector("#firstRunCard p");
  if (firstRunP) {
    firstRunP.innerHTML = isEn()
      ? "<strong>Using default targets.</strong> Enter your age, height, and weight to calculate your TDEE."
      : "<strong>Mục tiêu đang dùng số mặc định.</strong> Nhập tuổi, chiều cao, cân nặng để tính đúng calo của bạn.";
  }
  setText('#firstRunCard button', "Cập nhật hồ sơ", "Update profile");
  setText("#macroTitle", "Macro trong ngày", "Daily Macros");
  setText('#macroSourceSwitch [data-macro-source="profile"]', "TDEE", "TDEE");
  setText('#macroSourceSwitch [data-macro-source="plan"]', "Thực đơn", "Meal Plan");
  const sodiumMeta = document.querySelector('#macroTitle')?.closest(".panel")?.querySelector(".meta");
  if (sodiumMeta && sodiumMeta.firstChild && sodiumMeta.firstChild.nodeType === 3) {
    sodiumMeta.firstChild.textContent = isEn() ? "Sodium: " : "Natri: ";
  }
  setText("#entriesTitle", "Món đã ăn", "Logged foods");
  setText("#resetDayBtn", "Xoá cả ngày", "Clear day");
  setText("#entryEmpty p", "Chưa có món nào cho ngày này.", "No foods logged for this day.");

  // Meal Plan view
  const planH1 = document.querySelector('section[data-view="plan"] .view-title');
  if (planH1 && planH1.firstChild && planH1.firstChild.nodeType === 3) {
    planH1.firstChild.textContent = isEn() ? "Meal Plan · " : "Thực đơn ngày ";
  }
  setBtnLabelKeepIcon("#importPlanBtn", "Nhập thực đơn", "Import plan");
  setText('#planStepTabs [data-plan-step="1"] span:last-child', "Mục tiêu", "Targets");
  setText('#planStepTabs [data-plan-step="2"] span:last-child', "Chọn món", "Pick foods");
  setText('#planStepTabs [data-plan-step="3"] span:last-child', "Chia bữa", "Split meals");
  setText("#planStep1 .panel-title", "Mục tiêu dinh dưỡng", "Nutrition targets");
  setText("#planFillGoalBtn", "Theo mục tiêu cả ngày", "Full day target");
  setText("#planFillRemainingBtn", "Phần còn thiếu hôm nay", "Remaining today");
  setText('label[for="planTargetCalories"]', "Calo (kcal)", "Calories (kcal)");
  setText('#planStep1 [data-plan-next]', "Tiếp: Chọn món", "Next: Pick foods");
  setText("#planStep2 .panel-title", "Chọn món sẽ ăn trong ngày", "Choose foods for the day");
  setText("#planClearFoodsBtn", "Bỏ chọn hết", "Clear all");
  setPlaceholder("#planFoodSearch", "Tìm món trong menu...", "Search foods in menu...");
  setText('#planCategoryTabs [data-plan-cat="all"]', "Tất cả", "All");
  setText('#planCategoryTabs [data-plan-cat="protein"]', "Đạm", "Protein");
  setText('#planCategoryTabs [data-plan-cat="carb"]', "Tinh bột", "Carbs");
  setText('#planCategoryTabs [data-plan-cat="veg"]', "Rau củ", "Vegetables");
  setText('#planCategoryTabs [data-plan-cat="spice"]', "Gia vị", "Seasonings");
  setText('#planStep2 [data-plan-prev]', "Quay lại", "Back");
  setText('#planStep2 [data-plan-next]', "Tiếp: Chia bữa", "Next: Split meals");
  setText("#planStep3 .panel-title", "Chia số bữa trong ngày", "Split into meals");
  setText("#mealCountLabel", "Số lượng bữa (Meals)", "Number of meals");
  document.querySelectorAll("#planMealCountGroup .seg").forEach((b) => {
    const n = b.dataset.meals;
    b.textContent = isEn() ? `${n} meals` : `${n} bữa`;
  });
  setText("#splitModeLabel", "Tỷ lệ chia bữa", "Meal split ratio");
  setText('#planSplitModeGroup [data-split="natural"]', "Theo thói quen", "By habit");
  setText('#planSplitModeGroup [data-split="even"]', "Chia đều", "Even split");
  setText('#planStep3 [data-plan-prev]', "Quay lại", "Back");
  setText("#planGenBtnLabel", "Tạo thực đơn", "Generate plan");
  setText("#generateMealPlanBtn span:first-child", "Tạo tự động", "Auto calculate");
  setText("#generateMealPlanBtn .mode-option-sub", "Tính gram chính xác, tức thì (offline)", "Exact grams instantly (offline)");
  setText("#generateMealPlanAiBtn span:first-child", "AI gợi ý", "AI suggest");
  updateAiProviderUiLabels();
  setText(".plan-summary-panel .panel-title", "Tổng thực đơn / Mục tiêu", "Plan Total / Target");
  setText('#planLayoutSwitch [data-plan-layout="top"]', "Trên", "Top");
  setText('#planLayoutSwitch [data-plan-layout="left"]', "Trái", "Left");
  setText('#planLayoutSwitch [data-plan-layout="right"]', "Phải", "Right");
  setText("#editPlanBtn", "Sửa thiết lập", "Edit setup");
  setText("#applyFullPlanBtn", "Áp dụng cả ngày vào Hôm nay", "Apply all to Today");
  setText("#saveFullPlanBtn", "Lưu thực đơn", "Save plan");
  setBtnLabelKeepIcon("#exportPlanBtn", "Xuất thực đơn", "Export plan");
  setText("#exportPlanPdfBtn span:first-child", "Xuất PDF (In / Lưu PDF)", "Export PDF (Print / Save PDF)");
  setText("#exportPlanPdfBtn .mode-option-sub", "Bản đẹp để xem, in hoặc chia sẻ", "Clean sheet to print or share");
  setText("#exportPlanJsonBtn span:first-child", "Xuất file để nhập lại (JSON)", "Export re-importable JSON");
  setText("#exportPlanJsonBtn .mode-option-sub", "Sao lưu & mở lại trên thiết bị khác", "Backup & restore on another device");
  setText("#clearPlanBtn", "Xoá thực đơn", "Delete plan");
  setText("#savedMealsTitle", "Thực đơn đã lưu", "Saved meal plans");
  setText(
    "#savedMealsEmpty",
    'Chưa có thực đơn nào được lưu. Tạo thực đơn rồi bấm "Lưu thực đơn" để đặt tên và dùng lại cho các ngày sau.',
    'No saved meal plans yet. Generate a plan and click "Save plan" to reuse it anytime.'
  );

  // History view
  setText('section[data-view="history"] .view-title', "Lịch sử", "History");
  const wdVi = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const wdEn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  document.querySelectorAll(".cal-weekdays span").forEach((s, i) => {
    s.textContent = isEn() ? wdEn[i] : wdVi[i];
  });
  const calLegend = document.querySelectorAll('section[data-view="history"] .panel:first-child .legend li');
  const calLegendLabels = [
    ["Dưới mục tiêu", "Under target"],
    ["Đạt (±10%)", "On target (±10%)"],
    ["Vượt", "Over"]
  ];
  calLegend.forEach((li, i) => {
    if (li.lastChild && li.lastChild.nodeType === 3 && calLegendLabels[i]) {
      li.lastChild.textContent = isEn() ? calLegendLabels[i][1] : calLegendLabels[i][0];
    }
  });
  setText("#weightTitle", "Cân nặng", "Weight");
  setText('label[for="dailyWeightInput"]', "Cân nặng ngày đang chọn (kg)", "Weight for selected day (kg)");
  setPlaceholder("#dailyWeightInput", "VD: 65.2", "e.g. 65.2");
  setText("#saveDailyWeightBtn", "Lưu", "Save");
  setText("#chartTitle", "7 ngày gần nhất", "Last 7 days");
  const weightLegend = document.querySelector('#chartTitle')?.closest(".panel")?.querySelector(".legend li:last-child");
  if (weightLegend && weightLegend.lastChild && weightLegend.lastChild.nodeType === 3) {
    weightLegend.lastChild.textContent = isEn() ? "Weight" : "Cân nặng";
  }

  // Profile view
  setText("#profileViewTitle", "Hồ sơ & cài đặt", "Profile & Settings");
  setText("#langTitle", "Ngôn ngữ / Language", "Language / Ngôn ngữ");
  setText("#langHint", "Thay đổi ngôn ngữ hiển thị toàn bộ ứng dụng.", "Switch the display language across the entire app.");
  setText("#tdeeTitle", "Thông tin & TDEE", "Profile & TDEE");
  setText("#genderLabel", "Giới tính", "Gender");
  setText('.seg[data-gender="male"]', "Nam", "Male");
  setText('.seg[data-gender="female"]', "Nữ", "Female");
  setText('label[for="age"]', "Tuổi", "Age");
  setText('label[for="height"]', "Chiều cao (cm)", "Height (cm)");
  setText('label[for="weight"]', "Cân nặng (kg)", "Weight (kg)");
  setText('label[for="activity"]', "Mức vận động", "Activity level");
  const actMap = {
    "1.2": ["Ít vận động (ngồi nhiều)", "Sedentary (desk job)"],
    "1.375": ["Nhẹ (1–3 buổi/tuần)", "Light (1–3 workouts/week)"],
    "1.55": ["Vừa (3–5 buổi/tuần)", "Moderate (3–5 workouts/week)"],
    "1.725": ["Nhiều (6–7 buổi/tuần)", "Active (6–7 workouts/week)"],
    "1.9": ["Rất nhiều (lao động nặng)", "Very active (physical job)"]
  };
  Array.from(activitySelect.options).forEach((o) => {
    if (actMap[o.value]) o.textContent = isEn() ? actMap[o.value][1] : actMap[o.value][0];
  });
  setText('label[for="trainingMode"]', "Chế độ / mục tiêu", "Training mode / goal");
  const modeOptMap = {
    recomp: ["Tăng cơ giảm mỡ (recomp)", "Body recomposition"],
    fat_loss: ["Giảm mỡ", "Fat loss"],
    weight_loss: ["Giảm cân mạnh", "Aggressive weight loss"],
    muscle_gain: ["Tăng cơ", "Muscle gain"],
    weight_gain: ["Tăng cân", "Weight gain"],
    high_protein_low_carb: ["High Protein - Low Carb (Tập tạ)", "High Protein - Low Carb (Lifting)"],
    custom: ["Tự chỉnh thâm hụt / thặng dư", "Custom deficit / surplus"]
  };
  Array.from(trainingModeSelect.options).forEach((o) => {
    if (modeOptMap[o.value]) o.textContent = isEn() ? modeOptMap[o.value][1] : modeOptMap[o.value][0];
  });
  setText('label[for="goal"]', "Thâm hụt / thặng dư mỗi ngày", "Daily calorie delta");
  const goalOptMap = {
    "250": ["Thặng dư nhẹ +250 kcal", "Lean surplus +250 kcal"],
    "300": ["Thặng dư +300 kcal", "Surplus +300 kcal"],
    "500": ["Thặng dư +500 kcal", "Surplus +500 kcal"],
    "-250": ["Thâm hụt nhẹ −250 kcal", "Mild deficit −250 kcal"],
    "-500": ["Thâm hụt −500 kcal", "Deficit −500 kcal"],
    "-750": ["Thâm hụt −750 kcal", "Deficit −750 kcal"],
    "-1000": ["Thâm hụt −1000 kcal", "Deficit −1000 kcal"]
  };
  Array.from(goalSelect.options).forEach((o) => {
    if (goalOptMap[o.value]) o.textContent = isEn() ? goalOptMap[o.value][1] : goalOptMap[o.value][0];
  });
  setText('#tdeeForm button[type="submit"]', "Tính & lưu mục tiêu", "Calculate & save target");
  const statDts = document.querySelectorAll("#tdeeResult dt");
  const statDtLabels = [
    ["TDEE (duy trì)", "TDEE (maintenance)"],
    ["Calo mục tiêu", "Target calories"],
    ["BMI", "BMI"],
    ["Chế độ", "Mode"]
  ];
  statDts.forEach((dt, i) => {
    if (statDtLabels[i]) dt.textContent = isEn() ? statDtLabels[i][1] : statDtLabels[i][0];
  });
  setText("#goalHint", "Cộng/trừ vào TDEE để ra calo mục tiêu. Chọn chế độ ở trên sẽ tự gợi ý.", "Added to or subtracted from TDEE to set target calories. Picking a mode above auto-suggests this.");
  setText("#macroSetTitle", "Macro theo cân nặng", "Macros by body weight");
  setText("#applyMacroBtn", "Áp dụng macro", "Apply macros");
  setText("#macroCarbHint", "Carb = phần calo còn lại sau protein và fat.", "Carbs = remaining calories after protein and fat.");
  setText("#keysTitle", "Kết nối API", "API Connections");
  setText("#apiKeysHint", "Key chỉ lưu trên trình duyệt này.", "Keys are stored locally in this browser only.");
  setText("#aiProviderLabel", "AI dùng cho Chatbot & Thực đơn", "AI provider for Chat & Meal Plan");
  setText("#saveUsdaKeyBtn", "Lưu", "Save");
  setText("#saveGeminiKeyBtn", "Lưu", "Save");
  setText("#saveGeminiModelBtn", "Lưu", "Save");
  setText("#saveQwenKeyBtn", "Lưu", "Save");
  setText("#saveQwenModelBtn", "Lưu", "Save");
  setText("#saveQwenEndpointBtn", "Lưu", "Save");
  setPlaceholder("#usdaApiKey", "Dán key USDA", "Paste USDA key");
  setPlaceholder("#geminiApiKey", "Dán key Gemini", "Paste Gemini key");
  setPlaceholder("#qwenApiKey", "Dán key Qwen (DashScope)", "Paste Qwen (DashScope) key");
  setText("#dataTitle", "Dữ liệu", "Data");
  setBtnLabelKeepIcon("#exportBackupBtn", "Xuất cài đặt", "Export settings");
  setBtnLabelKeepIcon("#importBackupBtn", "Nhập cài đặt", "Import settings");
  setBtnLabelKeepIcon("#exportMenuBtn", "Xuất menu", "Export menu");
  setBtnLabelKeepIcon("#importMenuBtn", "Nhập menu", "Import menu");
  setBtnLabelKeepIcon("#exportCsvBtn", "Xuất file CSV", "Export CSV");
  setText("#resetAllBtn", "Xoá toàn bộ dữ liệu", "Reset all data");
  setText("#dataDisclaimer", "Demo cá nhân, không thay thế tư vấn y tế.", "Personal tracking tool, not a substitute for medical advice.");

  // Add Food & Chat dialogs
  const addFoodH2 = document.getElementById("addFoodTitle");
  if (addFoodH2 && addFoodH2.firstChild && addFoodH2.firstChild.nodeType === 3) {
    addFoodH2.firstChild.textContent = isEn() ? "Add food · " : "Thêm món · ";
  }
  setPlaceholder("#foodSearch", "Tìm món (VD: ức gà, com trang)", "Search foods (e.g. chicken, rice)");
  setText('#categoryTabs [data-category="protein"]', "Đạm", "Protein");
  setText('#categoryTabs [data-category="carb"]', "Tinh bột", "Carbs");
  setText('#categoryTabs [data-category="veg"]', "Rau củ", "Vegetables");
  setText('#categoryTabs [data-category="spice"]', "Gia vị", "Seasonings");
  setText('#foodModeDropdown [data-set-mode="manual"]', "Tạo món", "Create food");
  setText('#foodModeDropdown [data-set-mode="pick"]', "← Thêm món", "← Pick food");
  if (currentFoodMode === "pick") setText("#foodModeLabel", "Mở rộng", "More");
  else if (currentFoodMode === "manual") setText("#foodModeLabel", "Tạo món", "Create food");
  setText("#addFoodSubmit", "Thêm vào ngày", "Add to day");
  setText("#chatTitle", "Trợ lý dinh dưỡng", "Nutrition Assistant");
  setPlaceholder(
    "#chatInput",
    "Hỏi hoặc chụp ảnh món ăn... (Shift+Enter để xuống dòng)",
    "Ask or snap a meal photo... (Shift+Enter for new line)"
  );
  setText("#saveMealSubmitBtn", "Lưu", "Save");

  updateUsdaStatus();
  updateGeminiStatus();
  updateQwenStatus();
  if (rerender) {
    populateFoodSelect(selectedFoodId);
    renderAll();
  }
}

langSwitchBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.lang === "en" ? "en" : "vi";
    if (next === currentLang) return;
    applyLanguage(next);
    showToast(next === "en" ? "Switched to English" : "Đã chuyển sang Tiếng Việt");
  });
});

function renderAll() {
  renderDateSheet();
  renderFirstRun();
  renderTDEE();
  renderMacro();
  renderFoodList();
  renderMenuCount();
  if (currentView === "history") renderDailyChart();
  if (currentView === "plan") renderMealPlanView();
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
  applyLanguage(currentLang, { rerender: false });
  populateFoodSelect();
  showView("today");
  renderAll();
})();
