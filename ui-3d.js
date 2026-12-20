/* ==========================================================
   ui-3d.js — Interactive 3D Physics, Spatial Nav & Smart Coach
   Non-invasive UI layer synced live with script.js DOM state
   ========================================================== */
(() => {
  const prefersReducedMotion = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- 1. 3D Light / Dark Studio Theme ---------------- */
  const THEME_KEY = "calorie_ui_theme_v1";
  const themeBtn = document.getElementById("themeToggleBtn");
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  function syncThemeLabels() {
    if (!themeBtn) return;
    const isEn = document.documentElement.lang === "en";
    const isDark = document.documentElement.dataset.theme === "dark";
    const label = isEn
      ? isDark
        ? "Switch to Light 3D mode"
        : "Switch to Dark 3D mode"
      : isDark
        ? "Chuyển sang giao diện Sáng 3D"
        : "Chuyển sang giao diện Tối 3D";
    themeBtn.setAttribute("aria-label", label);
    themeBtn.setAttribute("title", label);
    themeBtn.setAttribute("aria-pressed", String(isDark));
  }

  function applyTheme(theme) {
    const mode = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = mode;
    if (themeMeta) {
      themeMeta.setAttribute("content", mode === "dark" ? "#0b1117" : "#047857");
    }
    syncThemeLabels();
  }

  const urlTheme = new URLSearchParams(window.location.search).get("theme");
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (urlTheme === "dark" || urlTheme === "light") {
    applyTheme(urlTheme);
  } else if (savedTheme === "dark" || savedTheme === "light") {
    applyTheme(savedTheme);
  } else {
    applyTheme("light");
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {}
    });
  }

  /* ---------------- 2. Fluid Sliding Nav Pill & Hash Sync ---------------- */
  const tabbarTabs = document.getElementById("tabbarTabs");
  const tabIndicator = document.getElementById("tabIndicator");
  const VALID_VIEWS = new Set(["today", "plan", "history", "profile"]);

  function positionTabIndicator() {
    if (!tabbarTabs || !tabIndicator) return;
    const activeTab = tabbarTabs.querySelector(".tab.active");
    if (!activeTab) return;

    const parentRect = tabbarTabs.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    if (tabRect.width === 0 || tabRect.height === 0) return;

    const x = tabRect.left - parentRect.left;
    const y = tabRect.top - parentRect.top;
    tabIndicator.style.width = `${tabRect.width}px`;
    tabIndicator.style.height = `${tabRect.height}px`;
    tabIndicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    tabIndicator.classList.add("is-ready");
  }

  function applyHashView() {
    const hashView = window.location.hash.replace(/^#/, "").trim();
    if (VALID_VIEWS.has(hashView)) {
      const btn = document.querySelector(`.tabbar .tab[data-view="${hashView}"]`);
      if (btn && !btn.classList.contains("active")) {
        btn.click();
      }
    }
  }

  if (tabbarTabs) {
    const tabObserver = new MutationObserver(() => {
      requestAnimationFrame(() => {
        positionTabIndicator();
        const activeView = tabbarTabs.querySelector(".tab.active")?.dataset.view;
        if (activeView && window.location.hash) {
          const currentHash = window.location.hash.replace(/^#/, "");
          if (currentHash !== activeView) {
            history.replaceState(null, "", `#${activeView}`);
          }
        }
      });
    });
    tabbarTabs.querySelectorAll(".tab").forEach((tab) => {
      tabObserver.observe(tab, { attributes: true, attributeFilter: ["class"] });
    });

    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => positionTabIndicator());
      ro.observe(tabbarTabs);
    }

    window.addEventListener("resize", positionTabIndicator, { passive: true });
    window.addEventListener("hashchange", applyHashView);
    window.addEventListener("load", () => {
      applyHashView();
      positionTabIndicator();
    }, { once: true });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => requestAnimationFrame(positionTabIndicator));
    }

    applyHashView();
    requestAnimationFrame(positionTabIndicator);
  }

  /* ---------------- 3. Interactive 3D Tilt & Specular Light ---------------- */
  const dateSheet = document.getElementById("dateSheet");

  if (dateSheet && window.matchMedia("(pointer: fine)").matches) {
    let targetRx = 0;
    let targetRy = 0;
    let currentRx = 0;
    let currentRy = 0;
    let rafId = null;

    const animateTilt = () => {
      currentRx += (targetRx - currentRx) * 0.14;
      currentRy += (targetRy - currentRy) * 0.14;
      dateSheet.style.setProperty("--rx", `${currentRx.toFixed(2)}deg`);
      dateSheet.style.setProperty("--ry", `${currentRy.toFixed(2)}deg`);

      if (Math.abs(targetRx - currentRx) > 0.03 || Math.abs(targetRy - currentRy) > 0.03) {
        rafId = requestAnimationFrame(animateTilt);
      } else {
        rafId = null;
      }
    };

    const scheduleTilt = () => {
      if (!rafId) rafId = requestAnimationFrame(animateTilt);
    };

    dateSheet.addEventListener("pointermove", (e) => {
      if (prefersReducedMotion()) return;
      const rect = dateSheet.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      targetRy = (px - 0.5) * 8;
      targetRx = (0.5 - py) * 6;
      dateSheet.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      dateSheet.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      dateSheet.classList.add("is-tilting");
      scheduleTilt();
    });

    dateSheet.addEventListener("pointerleave", () => {
      targetRx = 0;
      targetRy = 0;
      dateSheet.classList.remove("is-tilting");
      scheduleTilt();
    });
  }

  /* ---------------- 4. Live 3D Ring Gauge + Smart Coach ---------------- */
  const calRingFill = document.getElementById("calRingFill");
  const calRingPct = document.getElementById("calRingPct");
  const calSummaryEl = document.getElementById("caloriesSummary");
  const proteinSummaryEl = document.getElementById("proteinSummary");
  const carbSummaryEl = document.getElementById("carbSummary");
  const fatSummaryEl = document.getElementById("fatSummary");

  const smartCoach = document.getElementById("smartCoachStrip");
  const smartCoachTitle = document.getElementById("smartCoachTitle");
  const smartCoachDesc = document.getElementById("smartCoachDesc");
  const smartCoachBtn = document.getElementById("smartCoachBtn");

  const RING_CIRCUMFERENCE = 2 * Math.PI * 48; // r=48 -> ~301.59

  function parsePair(text) {
    if (!text) return [0, 0];
    const match = text.match(/([\d.,]+)\s*\/\s*([\d.,]+)/);
    if (!match) return [0, 0];
    const toNum = (s) => Number(s.replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", ".")) || 0;
    return [toNum(match[1]), toNum(match[2])];
  }

  function syncSmartDashboard() {
    const summaryText = calSummaryEl ? calSummaryEl.textContent : "";
    const isEn = document.documentElement.lang === "en" || /eaten/i.test(summaryText);
    const [eaten, target] = parsePair(summaryText);
    const [pVal, pTarget] = parsePair(proteinSummaryEl ? proteinSummaryEl.textContent : "");
    const [cVal, cTarget] = parsePair(carbSummaryEl ? carbSummaryEl.textContent : "");
    const [fVal, fTarget] = parsePair(fatSummaryEl ? fatSummaryEl.textContent : "");

    const rawPct = target > 0 ? Math.round((eaten / target) * 100) : 0;
    const clampedPct = Math.max(0, Math.min(100, rawPct));

    if (calRingFill) {
      const offset = RING_CIRCUMFERENCE * (1 - clampedPct / 100);
      calRingFill.style.strokeDashoffset = `${offset.toFixed(1)}`;
    }
    if (calRingPct) {
      calRingPct.textContent = rawPct > 999 ? "999%+" : `${rawPct}%`;
    }

    if (!smartCoach || !smartCoachTitle || !smartCoachDesc || !smartCoachBtn) return;

    smartCoach.classList.remove("is-warn", "is-ok");
    const remKcal = Math.round(target - eaten);
    const remP = Math.max(0, Math.round(pTarget - pVal));
    const remC = Math.max(0, Math.round(cTarget - cVal));
    const remF = Math.max(0, Math.round(fTarget - fVal));

    if (eaten <= 0) {
      smartCoachTitle.textContent = isEn ? "Ready to track today" : "Sẵn sàng cho ngày mới";
      smartCoachDesc.textContent = isEn
        ? `Daily target: ${target.toLocaleString("en-US")} kcal · Log your first meal or build a smart plan.`
        : `Mục tiêu ${target.toLocaleString("vi-VN")} kcal · Thêm bữa đầu tiên hoặc tạo thực đơn tự động.`;
      smartCoachBtn.textContent = isEn ? "Quick Add" : "Thêm nhanh";
      smartCoachBtn.dataset.open = "addFood";
    } else if (remKcal < 0) {
      const over = Math.abs(remKcal);
      smartCoach.classList.add("is-warn");
      smartCoachTitle.textContent = isEn
        ? `Over target by ${over.toLocaleString("en-US")} kcal`
        : `Đã vượt ${over.toLocaleString("vi-VN")} kcal`;
      smartCoachDesc.textContent = isEn
        ? "Switch to light veggies or ask the AI assistant to balance tomorrow."
        : "Ưu tiên rau xanh, uống đủ nước hoặc hỏi Trợ lý AI cách cân bằng lại.";
      smartCoachBtn.textContent = isEn ? "Ask AI" : "Hỏi AI";
      smartCoachBtn.dataset.open = "chat";
    } else if (rawPct >= 88) {
      smartCoach.classList.add("is-ok");
      smartCoachTitle.textContent = isEn
        ? `On target · ${rawPct}% completed`
        : `Đạt chuẩn · Hoàn thành ${rawPct}%`;
      smartCoachDesc.textContent =
        remP >= 15
          ? isEn
            ? `${remKcal} kcal left — top up ${remP}g Protein to finish strong.`
            : `Còn ${remKcal} kcal — bổ sung thêm khoảng ${remP}g Protein là đẹp.`
          : isEn
            ? `Great macro balance today! Only ${remKcal} kcal remaining.`
            : `Cân bằng macro rất tốt! Chỉ còn ${remKcal} kcal trong ngày.`;
      smartCoachBtn.textContent = isEn ? "Add Snack" : "Thêm nhẹ";
      smartCoachBtn.dataset.open = "addFood";
    } else {
      const pPct = pTarget > 0 ? pVal / pTarget : 1;
      const cPct = cTarget > 0 ? cVal / cTarget : 1;
      const fPct = fTarget > 0 ? fVal / fTarget : 1;

      if (pPct <= cPct && pPct <= fPct && remP >= 20) {
        smartCoachTitle.textContent = isEn
          ? `Prioritize Protein (${remP}g left)`
          : `Ưu tiên bổ sung Đạm (còn ${remP}g)`;
        smartCoachDesc.textContent = isEn
          ? `${remKcal.toLocaleString("en-US")} kcal remaining · Lean meat, eggs, fish or Greek yogurt fit best.`
          : `Còn ${remKcal.toLocaleString("vi-VN")} kcal · Ức gà, trứng, cá hoặc sữa chua Hy Lạp rất hợp lúc này.`;
      } else if (cPct < fPct && remC >= 25) {
        smartCoachTitle.textContent = isEn
          ? `Room for clean Carbs (${remC}g left)`
          : `Còn dư Tinh bột sạch (${remC}g)`;
        smartCoachDesc.textContent = isEn
          ? `${remKcal.toLocaleString("en-US")} kcal remaining · Rice, sweet potato or oats for steady energy.`
          : `Còn ${remKcal.toLocaleString("vi-VN")} kcal · Cơm, khoai lang hoặc yến mạch để nạp năng lượng bền.`;
      } else {
        smartCoachTitle.textContent = isEn
          ? `Steady pace · ${rawPct}% of daily goal`
          : `Đúng nhịp · Đạt ${rawPct}% mục tiêu`;
        smartCoachDesc.textContent = isEn
          ? `Remaining: ${remKcal.toLocaleString("en-US")} kcal (P ${remP}g · C ${remC}g · F ${remF}g).`
          : `Còn lại: ${remKcal.toLocaleString("vi-VN")} kcal (P ${remP}g · C ${remC}g · F ${remF}g).`;
      }
      smartCoachBtn.textContent = isEn ? "Add Meal" : "Thêm món";
      smartCoachBtn.dataset.open = "addFood";
    }
  }

  const macroTargetsToWatch = [calSummaryEl, proteinSummaryEl, carbSummaryEl, fatSummaryEl].filter(Boolean);
  if (macroTargetsToWatch.length) {
    const obs = new MutationObserver(() => requestAnimationFrame(syncSmartDashboard));
    macroTargetsToWatch.forEach((el) =>
      obs.observe(el, { childList: true, characterData: true, subtree: true })
    );
    requestAnimationFrame(syncSmartDashboard);
  }

  // Watch <html lang="..."> changes so theme tooltips, coach copy & nav indicator stay synced
  const langObserver = new MutationObserver(() => {
    syncThemeLabels();
    requestAnimationFrame(() => {
      syncSmartDashboard();
      positionTabIndicator();
    });
  });
  langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  /* ---------------- 5. Smart Keyboard Shortcuts ---------------- */
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target.isContentEditable) return;
    if (document.querySelector("dialog[open]")) return;

    const activeView = document.querySelector(".view.active")?.dataset.view;
    if (activeView === "today" && e.key === "ArrowLeft") {
      document.getElementById("prevDayBtn")?.click();
    } else if (activeView === "today" && e.key === "ArrowRight") {
      document.getElementById("nextDayBtn")?.click();
    } else if (e.key === "1") {
      document.querySelector('.tab[data-view="today"]')?.click();
    } else if (e.key === "2") {
      document.querySelector('.tab[data-view="plan"]')?.click();
    } else if (e.key === "3") {
      document.querySelector('.tab[data-view="history"]')?.click();
    } else if (e.key === "4") {
      document.querySelector('.tab[data-view="profile"]')?.click();
    }
  });
})();
