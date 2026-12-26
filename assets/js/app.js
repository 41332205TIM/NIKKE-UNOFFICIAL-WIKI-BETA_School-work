/* =========================================================
   NIKKE 勝利女神：妮姬 — 綜合攻略與資料庫主程式
   100% Offline-ready (file:// compatible via data.js)
   ========================================================= */

(function () {
  const DATA = window.NIKKE_DATA || [];
  const CONTENT = window.NIKKE_CONTENT || {};

  const bySlug = new Map();
  DATA.forEach(c => bySlug.set(c.slug, c));

  // State
  let activePage = "home";
  const defaultSubTabs = { home: "", training: "guide", command: "tier", archives: "world" };
  let activeSubTabs = { ...defaultSubTabs };
  let navStack = []; // [{ page, subTab }]
  let activeHeroSlug = CONTENT.heroSlugs?.[0] || DATA[0]?.slug;
  let activeElem = "燃燒";
  let dexMode = "card";
  let tierMode = "story"; // story | boss | pvp
  let squadSlots = ["crown", "siren", "rapi-red-hood", "scarlet-black-shadow", "helm-treasure"];
  let pickingSlotIdx = -1;
  let modalChar = null;
  let timelineFilter = "全部";

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function getImg(c, prefer = "card") {
    if (!c || !c.local_images) return "";
    return c.local_images[prefer] || c.local_images.card || c.local_images.avatar || c.local_images.full || "";
  }

  // ---------------- Routing & Navigation (with History Stack & Back Button) ----------------
  const pageLabels = {
    home: "01 首頁",
    training: "02 指揮官訓練中心",
    command: "03 作戰指揮室",
    archives: "04 方舟機密檔案"
  };
  const subTabLabels = {
    guide: "新手入門指南",
    mechanics: "爆裂・屬性・武器",
    dex: "全角色圖鑑",
    tier: "版本強度榜",
    stages: "關卡詳細資訊",
    pulls: "卡池規劃",
    builder: "配隊模擬器",
    teams: "關卡建議配置",
    research: "進階版本研究",
    world: "世界觀機密平板",
    storyguide: "劇情串聯解析",
    timeline: "歷史時間線",
    stories: "主線與活動",
    charlore: "人物機密背景"
  };

  function formatRouteLabel(entry) {
    if (!entry) return "01 首頁";
    const pName = pageLabels[entry.page] || "01 首頁";
    if (entry.page === "home" || !entry.subTab) return pName;
    const sName = subTabLabels[entry.subTab];
    return sName ? `${pName}・${sName}` : pName;
  }

  function updateBackButtons() {
    const prev = navStack.length > 0 ? navStack[navStack.length - 1] : null;
    const labelText = prev ? `返回上一頁（${formatRouteLabel(prev)}）` : "返回首頁（01 首頁）";
    document.querySelectorAll(".back-label").forEach(el => {
      el.textContent = labelText;
    });
    const hdrBack = $("headerBackBtn");
    if (hdrBack) {
      hdrBack.style.display = (activePage !== "home" || navStack.length > 0) ? "inline-flex" : "none";
      hdrBack.title = labelText;
    }
  }

  function applyRoute(page, subTab, pushHistory = true) {
    const valid = ["home", "training", "command", "archives"];
    if (!valid.includes(page)) page = "home";
    const resolvedSub = page === "home" ? "" : (subTab || activeSubTabs[page] || defaultSubTabs[page]);

    if (pushHistory && (page !== activePage || resolvedSub !== activeSubTabs[activePage])) {
      navStack.push({ page: activePage, subTab: activeSubTabs[activePage] });
      if (navStack.length > 30) navStack.shift();
    }

    activePage = page;
    if (page !== "home") activeSubTabs[page] = resolvedSub;

    document.querySelectorAll(".page-section").forEach(sec => {
      sec.classList.toggle("active", sec.id === `page-${page}`);
    });
    document.querySelectorAll(".nav-btn[data-page]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.page === page);
    });
    document.querySelectorAll(".mb-btn[data-page]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.page === page && resolvedSub !== "dex");
    });
    const mbDex = $("mbDexBtn");
    if (mbDex) mbDex.classList.toggle("active", page === "training" && resolvedSub === "dex");
    $("navLinks").classList.remove("open");

    if (page !== "home" && resolvedSub) {
      activateSubTabUI(page, resolvedSub);
    }

    const newHash = resolvedSub ? `#${page}/${resolvedSub}` : `#${page}`;
    if (pushHistory && window.location.hash !== newHash) {
      try {
        history.pushState({ page, subTab: resolvedSub }, "", newHash);
      } catch {
        window.location.hash = newHash;
      }
    }
    updateBackButtons();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function navigate(page, subTab = null) {
    applyRoute(page, subTab, true);
  }

  function activateSubTabUI(page, tabKey) {
    const sec = $(`page-${page}`);
    if (!sec) return;
    sec.querySelectorAll(".sub-tab").forEach(b => {
      const isAct = b.dataset.tab === tabKey;
      b.classList.toggle("active", isAct);
      if (isAct && b.scrollIntoView) {
        try { b.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); } catch {}
      }
    });
    sec.querySelectorAll(".sub-panel").forEach(p => {
      p.style.display = p.dataset.panel === tabKey ? "block" : "none";
    });
  }

  function activateSubTab(page, tabKey) {
    applyRoute(page, tabKey, true);
  }

  window.nikkeNav = navigate;
  window.nikkeGoBack = function () {
    // If a modal is open, close it first
    if ($("charModalOverlay")?.classList.contains("open")) {
      window.closeNikkeModal();
      return;
    }
    if ($("pickerModalOverlay")?.classList.contains("open")) {
      $("pickerModalOverlay").classList.remove("open");
      return;
    }
    if (navStack.length > 0) {
      const prev = navStack.pop();
      applyRoute(prev.page, prev.subTab, false);
      const backHash = prev.subTab ? `#${prev.page}/${prev.subTab}` : `#${prev.page}`;
      try { history.replaceState({ page: prev.page, subTab: prev.subTab }, "", backHash); } catch {}
    } else if (activePage !== "home") {
      applyRoute("home", "", false);
      try { history.replaceState({ page: "home", subTab: "" }, "", "#home"); } catch {}
    }
  };
  window.nikkeJumpDex = function () {
    navigate("training", "dex");
    setTimeout(() => {
      const inp = $("dexSearch");
      if (inp) inp.focus();
    }, 120);
  };

  // ---------------- 01 HOME ----------------
  function renderHero() {
    const heroChars = (CONTENT.heroSlugs || []).map(s => bySlug.get(s)).filter(Boolean);
    const current = bySlug.get(activeHeroSlug) || heroChars[0] || DATA[0];
    if (!current) return;

    const fullImg = getImg(current, "full");
    $("heroStageImg").src = fullImg;
    $("heroStageImg").alt = current.name_zh;
    $("heroStage").onclick = () => openCharModal(current.slug);

    $("heroCharName").textContent = current.name_zh;
    $("heroCharMeta").textContent = `${current.rarity} · ${current.manufacturer_zh} · ${current.element_zh} · 爆裂 ${current.burst_type}`;
    $("heroCharRating").textContent = `劇情 ${current.ratings?.story || "-"} / 王 ${current.ratings?.boss || "-"}`;

    $("heroSwitcher").innerHTML = heroChars.map(c => `
      <button class="hero-thumb ${c.slug === current.slug ? "active" : ""}" title="${esc(c.name_zh)}" data-slug="${esc(c.slug)}">
        <img src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" />
      </button>
    `).join("");

    $("heroSwitcher").querySelectorAll(".hero-thumb").forEach(btn => {
      btn.onclick = () => {
        activeHeroSlug = btn.dataset.slug;
        renderHero();
      };
    });

    // Live metrics
    const ssrCnt = DATA.filter(c => c.rarity === "SSR").length;
    const imgCnt = DATA.reduce((acc, c) => acc + (c.local_images?.full ? 1 : 0) + (c.local_images?.card ? 1 : 0) + (c.local_images?.avatar ? 1 : 0), 0);
    $("metricTotal").textContent = DATA.length;
    $("metricSSR").textContent = ssrCnt;
    $("metricImages").textContent = imgCnt;
  }

  function renderHomeSpotlights() {
    // Showcase top SSS/SS units across modes
    const topUnits = DATA.filter(c => c.ratings?.story === "SSS" || c.ratings?.boss === "SSS" || c.ratings?.story === "SS").slice(0, 12);
    $("homeSpotlight").innerHTML = topUnits.map(c => `
      <div class="char-card" onclick="window.openNikkeModal('${esc(c.slug)}')">
        <div class="char-img-box">
          <img loading="lazy" src="${esc(getImg(c, "card"))}" alt="${esc(c.name_zh)}" />
          <span class="pill-rarity ${esc(c.rarity)}">${esc(c.rarity)}</span>
          <span class="pill-burst">B${esc(c.burst_raw)}</span>
        </div>
        <div class="char-card-body">
          <div class="char-name-zh">${esc(c.name_zh)}</div>
          <div class="char-name-en">${esc(c.name_en)}</div>
          <div class="char-tags">
            <span class="mini-tag">${esc(c.element_zh)}</span>
            <span class="mini-tag">劇:${esc(c.ratings?.story || "-")}</span>
            <span class="mini-tag">王:${esc(c.ratings?.boss || "-")}</span>
          </div>
        </div>
      </div>
    `).join("");
  }

  // ---------------- 02 TRAINING CENTER ----------------
  function renderTrainingStatic() {
    $("trainingStepsGrid").innerHTML = (CONTENT.trainingSteps || []).map(s => `
      <div class="step-card">
        <span class="step-badge">${esc(s.step)}</span>
        <h3>${esc(s.title)}</h3>
        <p>${esc(s.body)}</p>
      </div>
    `).join("");

    $("mfrGrid").innerHTML = (CONTENT.manufacturers || []).map(m => {
      const cnt = DATA.filter(c => c.manufacturer_zh === m.name).length;
      return `
        <div class="paper-card" style="padding:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <strong style="font-size:16px;color:var(--accent)">${esc(m.name)}</strong>
            <span class="mini-tag">${cnt} 位</span>
          </div>
          <div style="font-size:11px;font-weight:800;color:var(--ink-muted);margin-bottom:8px;letter-spacing:1px">${esc(m.en)}</div>
          <p style="margin:0;font-size:13px;color:var(--ink-secondary)">${esc(m.desc)}</p>
        </div>
      `;
    }).join("");

    $("weaponTableBody").innerHTML = (CONTENT.weapons || []).map(w => `
      <tr>
        <td><strong>${esc(w.code)}</strong><div style="font-size:12px;color:var(--ink-muted)">${esc(w.name)}</div></td>
        <td><span class="mini-tag">${esc(w.range)}</span></td>
        <td>${esc(w.charge)}</td>
        <td>${esc(w.pros)}</td>
        <td style="color:var(--ink-secondary)">${esc(w.cons)}</td>
      </tr>
    `).join("");

    renderElementRing();
  }

  function renderElementRing() {
    const elems = CONTENT.elements || [];
    $("elemCycle").innerHTML = elems.map((e, i) => `
      <button class="elem-node ${e.key === activeElem ? "active" : ""}" data-elem="${esc(e.key)}">
        <div style="font-weight:900;font-size:16px;color:${e.color}">${esc(e.key)}</div>
        <div style="font-size:11px;color:var(--ink-muted)">${esc(e.en)}</div>
      </button>
      ${i < elems.length - 1 ? '<span class="elem-arrow">▶</span>' : '<span class="elem-arrow" title="循環克制燃燒">↻</span>'}
    `).join("");

    $("elemCycle").querySelectorAll(".elem-node").forEach(btn => {
      btn.onclick = () => {
        activeElem = btn.dataset.elem;
        renderElementRing();
      };
    });

    const cur = elems.find(e => e.key === activeElem) || elems[0];
    if (!cur) return;
    const samples = (cur.sampleSlugs || []).map(s => bySlug.get(s)).filter(Boolean);
    $("elemDetail").innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px">
        <div>
          <span style="display:inline-block;padding:3px 12px;border-radius:999px;background:${cur.color};color:#fff;font-weight:900;font-size:14px">${esc(cur.key)}代碼</span>
          <span style="margin-left:10px;font-size:14px;font-weight:800">克制 <span style="color:var(--accent)">${esc(cur.counters)}</span> ｜ 弱於 <span>${esc(cur.weakTo)}</span></span>
        </div>
        <button class="btn-outline" onclick="window.filterDexByElem('${esc(cur.key)}')">在圖鑑查看全部${esc(cur.key)}妮姬 →</button>
      </div>
      <p style="margin:0 0 14px;font-size:14px;color:var(--ink-secondary)">${esc(cur.tip)}</p>
      <div style="display:flex;flex-wrap:wrap;gap:12px">
        ${samples.map(c => `
          <div class="tier-unit" onclick="window.openNikkeModal('${esc(c.slug)}')">
            <div class="tier-unit-img"><img src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" /><span class="tier-unit-b">B${esc(c.burst_raw)}</span></div>
            <div class="tier-unit-name">${esc(c.name_zh)}</div>
          </div>
        `).join("")}
      </div>
    `;
  }

  window.filterDexByElem = function (elem) {
    $("dexElem").value = elem;
    activateSubTab("training", "dex");
    renderDex();
  };

  function renderDex() {
    const q = ($("dexSearch")?.value || "").trim().toLowerCase();
    const r = $("dexRarity")?.value || "";
    const m = $("dexMfr")?.value || "";
    const e = $("dexElem")?.value || "";
    const cl = $("dexClass")?.value || "";
    const b = $("dexBurst")?.value || "";
    const w = $("dexWeapon")?.value || "";

    const filtered = DATA.filter(c => {
      if (r && c.rarity !== r) return false;
      if (m && c.manufacturer_zh !== m) return false;
      if (e && c.element_zh !== e) return false;
      if (cl && c.class_zh !== cl) return false;
      if (w && !c.weapon_zh.includes(w)) return false;
      if (b) {
        if (b === "All") {
          if (c.burst_raw !== "All" && c.burst_raw !== "Lambda") return false;
        } else if (c.burst_raw !== b) return false;
      }
      if (q) {
        const hay = [c.name_zh, c.name_en, c.name_ja, c.name_ko, c.squad_zh, c.squad, c.manufacturer_zh, c.skills_zh?.skill_1, c.skills_zh?.skill_2, c.skills_zh?.burst_skill].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    $("dexCount").textContent = `顯示 ${filtered.length} / ${DATA.length} 位妮姬`;
    const modeClass = dexMode === "full" ? "full-mode" : (dexMode === "avatar" ? "avatar-mode" : "");

    $("dexGrid").innerHTML = filtered.map(c => `
      <div class="char-card" onclick="window.openNikkeModal('${esc(c.slug)}')">
        <div class="char-img-box ${modeClass}">
          <img loading="lazy" src="${esc(getImg(c, dexMode))}" alt="${esc(c.name_zh)}" />
          <span class="pill-rarity ${esc(c.rarity)}">${esc(c.rarity)}</span>
          <span class="pill-burst">B${esc(c.burst_raw)}</span>
        </div>
        <div class="char-card-body">
          <div class="char-name-zh" title="${esc(c.name_zh)}">${esc(c.name_zh)}</div>
          <div class="char-name-en" title="${esc(c.name_en)}">${esc(c.name_en)}</div>
          <div class="char-tags">
            <span class="mini-tag">${esc(c.manufacturer_zh)}</span>
            <span class="mini-tag">${esc(c.element_zh)}</span>
            <span class="mini-tag">${esc(c.class_zh)}</span>
          </div>
        </div>
      </div>
    `).join("");
  }

  // ---------------- 03 COMMAND ROOM ----------------
  function renderTierList() {
    const bFilter = $("tierBurst")?.value || "";
    const eFilter = $("tierElem")?.value || "";
    const mFilter = $("tierMfr")?.value || "";
    const q = ($("tierSearch")?.value || "").trim().toLowerCase();

    const groups = [
      { key: "SSS", label: "SSS", sub: "版本人權", cls: "tier-SSS", match: v => v === "SSS" },
      { key: "SS",  label: "SS",  sub: "頂級主力", cls: "tier-SS",  match: v => v === "SS" },
      { key: "S",   label: "S",   sub: "高強度",   cls: "tier-S",   match: v => v === "S" },
      { key: "A",   label: "A",   sub: "優秀泛用", cls: "tier-A",   match: v => v === "A" },
      { key: "B",   label: "B",   sub: "對策可用", cls: "tier-B",   match: v => v === "B" },
      { key: "C",   label: "C",   sub: "前期過渡", cls: "tier-C",   match: v => v === "C" },
      { key: "D",   label: "D–F", sub: "收藏/替補", cls: "tier-D",  match: v => v === "D" || v === "E" || v === "F" || !v }
    ];

    const filtered = DATA.filter(c => {
      if (bFilter) {
        if (bFilter === "All") {
          if (c.burst_raw !== "All" && c.burst_raw !== "Lambda") return false;
        } else if (c.burst_raw !== bFilter) return false;
      }
      if (eFilter && c.element_zh !== eFilter) return false;
      if (mFilter && c.manufacturer_zh !== mFilter) return false;
      if (q && ![c.name_zh, c.name_en, c.squad].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });

    $("tierContainer").innerHTML = groups.map(g => {
      const units = filtered.filter(c => g.match(c.ratings?.[tierMode]));
      if (units.length === 0) return "";
      return `
        <div class="tier-row">
          <div class="tier-label ${g.cls}">
            <span>${g.label}</span>
            <small>${g.sub} (${units.length})</small>
          </div>
          <div class="tier-units">
            ${units.map(c => `
              <div class="tier-unit" onclick="window.openNikkeModal('${esc(c.slug)}')" title="${esc(c.name_zh)} (${esc(c.element_zh)} / B${esc(c.burst_raw)})">
                <div class="tier-unit-img">
                  <img loading="lazy" src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" />
                  <span class="tier-unit-b">B${esc(c.burst_raw)}</span>
                </div>
                <div class="tier-unit-name">${esc(c.name_zh)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }).join("") || `<div class="paper-card" style="text-align:center;color:var(--ink-muted)">沒有符合篩選條件的角色。</div>`;
  }

  function renderSquadBuilder() {
    const members = squadSlots.map(s => (s ? bySlug.get(s) : null));
    $("squadSlots").innerHTML = members.map((c, idx) => {
      if (!c) {
        return `
          <div class="squad-slot" onclick="window.openSquadPicker(${idx})">
            <div style="font-size:26px;color:#64748B;margin-bottom:6px">＋</div>
            <div style="font-size:13px;font-weight:700;color:#94A3B8">位置 ${idx + 1}</div>
            <div style="font-size:11px;color:#64748B">點擊挑選妮姬</div>
          </div>
        `;
      }
      return `
        <div class="squad-slot filled" onclick="window.openSquadPicker(${idx})">
          <button class="slot-remove" title="移除" onclick="event.stopPropagation();window.removeSquadSlot(${idx})">✕</button>
          <img src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" />
          <div style="font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">${esc(c.name_zh)}</div>
          <div style="font-size:11px;color:#9AA5BC;margin-top:2px">B${esc(c.burst_raw)} · ${esc(c.burst_cooldown_sec || "?")}s · ${esc(c.element_zh)}</div>
        </div>
      `;
    }).join("");

    // Diagnose burst chain & balance
    const active = members.filter(Boolean);
    const hasB1 = active.some(c => c.burst_raw === "1" || c.burst_raw === "All" || c.burst_raw === "Lambda");
    const hasB2 = active.some(c => c.burst_raw === "2" || c.burst_raw === "All" || c.burst_raw === "Lambda");
    const hasB3 = active.some(c => c.burst_raw === "3" || c.burst_raw === "All" || c.burst_raw === "Lambda");
    const b1List = active.filter(c => c.burst_raw === "1");
    const b2List = active.filter(c => c.burst_raw === "2");
    const b3List = active.filter(c => c.burst_raw === "3" || c.burst_raw === "All" || c.burst_raw === "Lambda");

    const b1Fast = b1List.some(c => Number(c.burst_cooldown_sec) <= 20) || b1List.length >= 2 || active.some(c => c.burst_raw === "All" || c.burst_raw === "Lambda");
    const b2Fast = b2List.some(c => Number(c.burst_cooldown_sec) <= 20) || b2List.length >= 2 || active.some(c => c.burst_raw === "All" || c.burst_raw === "Lambda");

    const pills = [];
    if (hasB1 && hasB2 && hasB3) {
      pills.push(`<span class="diag-pill ok">✓ 全爆裂鏈完整 (I → II → III)</span>`);
    } else {
      const miss = [!hasB1 ? "B1" : "", !hasB2 ? "B2" : "", !hasB3 ? "B3" : ""].filter(Boolean).join(" / ");
      pills.push(`<span class="diag-pill bad">✕ 缺少爆裂階段：${miss}</span>`);
    }

    if (hasB1 && !b1Fast) pills.push(`<span class="diag-pill warn">⚠ B1 僅有 40 秒冷卻，建議換 20s B1 或配雙 B1</span>`);
    if (hasB2 && !b2Fast) pills.push(`<span class="diag-pill warn">⚠ B2 僅有 40 秒冷卻，建議換 20s B2 或配雙 B2</span>`);
    if (b3List.length >= 2 && hasB1 && hasB2 && b1Fast && b2Fast) {
      pills.push(`<span class="diag-pill ok">✓ 20 秒循環順暢（${b1List.length}-${b2List.length}-${b3List.length} 隊形）</span>`);
    }
    const elems = [...new Set(active.map(c => c.element_zh))];
    pills.push(`<span class="diag-pill">屬性覆蓋：${elems.join("、") || "無"}</span>`);
    pills.push(`<span class="diag-pill">人數：${active.length} / 5</span>`);

    $("squadDiag").innerHTML = pills.join("");
  }

  window.openSquadPicker = function (idx) {
    pickingSlotIdx = idx;
    $("pickerSearch").value = "";
    renderPickerGrid();
    $("pickerModalOverlay").classList.add("open");
    setTimeout(() => $("pickerSearch").focus(), 60);
  };

  window.removeSquadSlot = function (idx) {
    squadSlots[idx] = null;
    renderSquadBuilder();
  };

  window.clearSquad = function () {
    squadSlots = [null, null, null, null, null];
    renderSquadBuilder();
  };

  window.loadMetaTeam = function (idx) {
    const team = CONTENT.metaTeams?.[idx];
    if (!team) return;
    squadSlots = [...team.members];
    activateSubTab("command", "builder");
    renderSquadBuilder();
    $("squadBuilderAnchor").scrollIntoView({ behavior: "smooth" });
  };

  function renderPickerGrid() {
    const q = ($("pickerSearch").value || "").trim().toLowerCase();
    const b = $("pickerBurst").value || "";
    const list = DATA.filter(c => {
      if (b && c.burst_raw !== b) return false;
      if (q && ![c.name_zh, c.name_en, c.element_zh, c.manufacturer_zh].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    $("pickerGrid").innerHTML = list.map(c => `
      <div class="tier-unit" style="width:100%" onclick="window.pickSquadChar('${esc(c.slug)}')">
        <div class="tier-unit-img"><img loading="lazy" src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" /><span class="tier-unit-b">B${esc(c.burst_raw)}</span></div>
        <div class="tier-unit-name">${esc(c.name_zh)}</div>
      </div>
    `).join("");
  }

  window.pickSquadChar = function (slug) {
    if (pickingSlotIdx >= 0 && pickingSlotIdx < 5) {
      squadSlots[pickingSlotIdx] = slug;
      renderSquadBuilder();
    }
    $("pickerModalOverlay").classList.remove("open");
  };

  function renderMetaTeamsAndResearch() {
    $("metaTeamsGrid").innerHTML = (CONTENT.metaTeams || []).map((t, i) => `
      <div class="meta-team-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
          <div>
            <span class="step-badge" style="margin-bottom:4px">${esc(t.tag)}</span>
            <h3 style="margin:2px 0 0;font-size:18px;font-weight:900">${esc(t.title)}</h3>
            <div style="font-size:12px;color:var(--ink-muted)">適用：${esc(t.mode)}</div>
          </div>
          <button class="btn-outline" onclick="window.loadMetaTeam(${i})">載入模擬器</button>
        </div>
        <div class="meta-team-members">
          ${t.members.map(slug => {
            const c = bySlug.get(slug);
            if (!c) return "";
            return `
              <div class="meta-member" onclick="window.openNikkeModal('${esc(c.slug)}')" title="點擊檢視 ${esc(c.name_zh)}">
                <img loading="lazy" src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" />
                <span>${esc(c.name_zh)}</span>
              </div>
            `;
          }).join("")}
        </div>
        <p style="margin:0;font-size:13.5px;color:var(--ink-secondary)">${esc(t.strategy)}</p>
      </div>
    `).join("");

    $("endgameGrid").innerHTML = (CONTENT.endgameResearch || []).map(r => `
      <div class="paper-card">
        <div class="lore-code">${esc(r.code)}</div>
        <h3 style="margin:0 0 12px;font-size:18px;font-weight:900">${esc(r.title)}</h3>
        <ul style="margin:0;padding-left:18px;color:var(--ink-secondary);font-size:14px;display:flex;flex-direction:column;gap:8px">
          ${r.points.map(pt => `<li>${esc(pt)}</li>`).join("")}
        </ul>
      </div>
    `).join("");
  }

  window.loadStageTeam = function (stageId) {
    const st = (CONTENT.stageDatabase || []).find(s => s.id === stageId);
    if (!st || !st.team) return;
    squadSlots = [...st.team];
    activateSubTab("command", "builder");
    renderSquadBuilder();
    $("squadBuilderAnchor").scrollIntoView({ behavior: "smooth" });
  };

  function renderStageGuide() {
    const q = ($("stageSearch")?.value || "").trim().toLowerCase();
    const m = $("stageMode")?.value || "";
    const e = $("stageElem")?.value || "";

    const elemColors = { "燃燒": "#C8332B", "水冷": "#1D7AE0", "風壓": "#18965E", "電擊": "#7C4DFF", "鐵甲": "#C2741F" };
    const all = CONTENT.stageDatabase || [];
    const list = all.filter(s => {
      if (m && s.mode !== m) return false;
      if (e && s.weakElement !== e) return false;
      if (q) {
        const hay = [s.code, s.name, s.mode, s.weakElement, s.reward, s.summary, s.danger, ...(s.tactics || [])].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if ($("stageCount")) $("stageCount").textContent = `顯示 ${list.length} / ${all.length} 筆精選關卡與 Boss 詳細資料`;

    $("stageCardsGrid").innerHTML = list.map(s => `
      <article class="stage-card">
        <div class="stage-card-head">
          <div>
            <div class="stage-code-row">
              <span class="stage-code">${esc(s.code)}</span>
              <span class="stage-mode-tag">${esc(s.mode)}</span>
              <span class="stage-elem-badge" style="background:${elemColors[s.weakElement] || '#191A1D'}">弱點：${esc(s.weakElement)}</span>
            </div>
            <h3 style="margin:0;font-size:19px;font-weight:900">${esc(s.name)}</h3>
          </div>
          <div style="text-align:right">
            <div style="font-size:11px;color:var(--steel)">難度評估</div>
            <div style="font-size:14px;color:#FCD34D;letter-spacing:1px">${esc(s.difficulty)}</div>
          </div>
        </div>
        <div class="stage-card-body">
          <p style="margin:0;font-size:13.5px;color:var(--ink-secondary)">${esc(s.summary)}</p>
          <div class="stage-reward">🎯 主要獎勵／意義：${esc(s.reward)}</div>
          <div class="stage-danger">${esc(s.danger)}</div>
          <div>
            <div style="font-size:12px;font-weight:900;color:var(--obsidian);margin-bottom:6px">📋 實戰破關操作要點</div>
            <ol class="stage-tactics">
              ${(s.tactics || []).map(t => `<li>${esc(t)}</li>`).join("")}
            </ol>
          </div>
          <div class="stage-team-bar">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px">
              <span style="font-size:12px;font-weight:900;color:var(--crimson)">推薦通關陣容（點頭像看詳情）</span>
              <button class="btn-outline" style="padding:4px 10px;font-size:12px" onclick="window.loadStageTeam('${esc(s.id)}')">載入模擬器</button>
            </div>
            <div class="meta-team-members">
              ${(s.team || []).map(slug => {
                const c = bySlug.get(slug);
                if (!c) return "";
                return `
                  <div class="meta-member" onclick="window.openNikkeModal('${esc(c.slug)}')" title="${esc(c.name_zh)}">
                    <img loading="lazy" src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" />
                    <span>${esc(c.name_zh)}</span>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>
      </article>
    `).join("") || `<div class="paper-card" style="grid-column:1/-1;text-align:center;color:var(--ink-muted)">沒有符合搜尋條件的關卡資料。</div>`;
  }

  function renderTowerAndModes() {
    $("towerTypesGrid").innerHTML = (CONTENT.towerStageTypes || []).map(t => `
      <div class="step-card">
        <span class="step-badge">STAGE TYPE</span>
        <h3>${esc(t.type)}</h3>
        <p>${esc(t.desc)}</p>
      </div>
    `).join("");

    $("towerScheduleBody").innerHTML = (CONTENT.towerSchedule || []).map(r => `
      <tr>
        <td><strong>${esc(r.day)}</strong></td>
        <td>${r.towers.map(tw => `<span class="mini-tag" style="margin-right:4px;display:inline-block;margin-bottom:2px">${esc(tw)}</span>`).join("")}</td>
        <td style="color:var(--ink-secondary)">${esc(r.tip)}</td>
      </tr>
    `).join("");

    $("endgameModesGrid").innerHTML = (CONTENT.endgameModes || []).map(m => `
      <div class="paper-card">
        <div class="lore-code">${esc(m.code)}</div>
        <h3 style="margin:0 0 8px;font-size:18px;font-weight:900">${esc(m.title)}</h3>
        <p style="margin:0 0 12px;font-size:13.5px;color:var(--ink-secondary)">${esc(m.summary)}</p>
        <ul style="margin:0;padding-left:18px;color:var(--ink-secondary);font-size:13.5px;display:flex;flex-direction:column;gap:8px">
          ${(m.bullets || []).map(b => `<li>${esc(b)}</li>`).join("")}
        </ul>
      </div>
    `).join("");
  }

  function renderPullPlanner() {
    $("pullRulesGrid").innerHTML = (CONTENT.pullRules || []).map(r => `
      <div class="paper-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
          <span class="pull-tier ${esc(r.tierClass)}">${esc(r.tier)}</span>
          <span style="font-family:var(--font-mono);font-size:12px;font-weight:800;color:var(--crimson)">${esc(r.rate)}</span>
        </div>
        <h3 style="margin:0 0 8px;font-size:17px;font-weight:900">${esc(r.title)}</h3>
        <p style="margin:0;font-size:13.5px;color:var(--ink-secondary)">${esc(r.desc)}</p>
      </div>
    `).join("");

    $("wishlistGrid").innerHTML = (CONTENT.wishlistRecs || []).map(w => `
      <div class="meta-team-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3 style="margin:0;font-size:17px;font-weight:900;color:var(--obsidian)">${esc(w.mfr)} 願望清單核心</h3>
          <span class="mini-tag">推薦 5 位</span>
        </div>
        <div class="meta-team-members">
          ${w.slugs.map(slug => {
            const c = bySlug.get(slug);
            if (!c) return "";
            return `
              <div class="meta-member" onclick="window.openNikkeModal('${esc(c.slug)}')" title="${esc(c.name_zh)}">
                <img loading="lazy" src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" />
                <span>${esc(c.name_zh)}</span>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `).join("");

    updatePullCalc();
  }

  function updatePullCalc() {
    const gems = Math.max(0, Number($("calcGems")?.value || 0));
    const tickets = Math.max(0, Number($("calcTickets")?.value || 0));
    const gold = Math.max(0, Number($("calcGold")?.value || 0));
    const gemPulls = Math.floor(gems / 300);
    const totalPulls = gemPulls + tickets;
    const totalGoldAfter = gold + totalPulls;
    const guarantees = Math.floor(totalGoldAfter / 200);
    const needNext = guarantees > 0 ? (200 - (totalGoldAfter % 200)) % 200 : Math.max(0, 200 - totalGoldAfter);

    $("calcResult").innerHTML = `
      <span class="diag-pill">可抽總數：<strong>${totalPulls} 抽</strong>（珠寶 ${gemPulls} + 彩票 ${tickets}）</span>
      <span class="diag-pill">抽完後累積金票：<strong>${totalGoldAfter} 張</strong></span>
      <span class="diag-pill ${guarantees >= 1 ? "ok" : "warn"}">${guarantees >= 1 ? `✓ 可直接金票保底兌換 ${guarantees} 隻 1% 朝聖／超標準！` : `⚠ 距離 200 金票保底還差 ${needNext} 抽`}</span>
      <span class="diag-pill">策略建議：${totalPulls >= 100 ? "可安心投入 2% 限定池累積金票" : "建議先囤積資源，靜待週年／限定人權池"}</span>
    `;
  }

  // ---------------- 04 ARK ARCHIVES ----------------
  function renderArchives() {
    $("worldGlossaryGrid").innerHTML = (CONTENT.worldGlossary || []).map(w => `
      <div class="lore-card">
        <div class="lore-code">${esc(w.code)}</div>
        <h3>${esc(w.title)}</h3>
        <p>${esc(w.body)}</p>
      </div>
    `).join("");

    $("storyConnectionList").innerHTML = (CONTENT.storyConnections || []).map(s => `
      <div class="story-node">
        <div class="story-order">
          <span class="step-no">${esc(s.order)}</span>
          <span class="step-kind">${esc(s.kind)}</span>
        </div>
        <div>
          <h3 style="margin:0 0 8px;font-size:18px;font-weight:900;color:var(--obsidian)">${esc(s.title)}</h3>
          <p style="margin:0 0 12px;font-size:14px;color:var(--ink-secondary)">${esc(s.connection)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <span style="font-size:12px;font-weight:800;color:var(--crimson)">核心登場角色（點頭像看繁中背景）：</span>
            ${s.castSlugs.map(slug => {
              const c = bySlug.get(slug);
              if (!c) return "";
              return `
                <button class="btn-outline" style="padding:4px 10px 4px 4px;display:inline-flex;align-items:center;gap:6px" onclick="window.openNikkeModal('${esc(c.slug)}')">
                  <img src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" style="width:24px;height:24px;object-fit:cover;object-position:top" />
                  <span>${esc(c.name_zh)}</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `).join("");

    renderTimeline();

    $("storyArcsGrid").innerHTML = (CONTENT.storyArcs || []).map(a => `
      <div class="paper-card">
        <span class="step-badge">${esc(a.tag)}</span>
        <h3 style="margin:4px 0 8px;font-size:17px;font-weight:900">${esc(a.title)}</h3>
        <p style="margin:0;font-size:14px;color:var(--ink-secondary)">${esc(a.desc)}</p>
      </div>
    `).join("");

    renderLoreSearch();
  }

  function renderTimeline() {
    const items = (CONTENT.timeline || []).filter(t => timelineFilter === "全部" || t.category === timelineFilter);
    $("timelineList").innerHTML = items.map(t => `
      <div class="tl-item">
        <div class="tl-meta">
          <span class="tl-era">${esc(t.era)}</span>
          <span class="tl-type">${esc(t.category)}</span>
        </div>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.body)}</p>
      </div>
    `).join("");
  }

  function renderLoreSearch() {
    const q = ($("loreSearchInput")?.value || "").trim().toLowerCase();
    const withLore = DATA.filter(c => c.profile?.description || c.profile?.backstory);
    const list = withLore.filter(c => {
      if (!q) return true;
      return [c.name_zh, c.name_en, c.squad_zh, c.squad, c.profile?.description, c.profile?.backstory].join(" ").toLowerCase().includes(q);
    });

    $("loreCount").textContent = `顯示 ${list.length} / ${withLore.length} 份已收錄人物機密檔案`;
    $("loreCharsGrid").innerHTML = list.map(c => {
      const snippet = (c.profile?.description || c.profile?.backstory || "").slice(0, 90);
      return `
        <div class="paper-card" style="padding:16px;display:flex;gap:14px;cursor:pointer;align-items:flex-start" onclick="window.openNikkeModal('${esc(c.slug)}')">
          <img loading="lazy" src="${esc(getImg(c, "avatar"))}" alt="${esc(c.name_zh)}" style="width:68px;height:68px;border-radius:12px;object-fit:cover;object-position:top;flex-shrink:0;border:2px solid var(--border-warm)" />
          <div style="min-width:0">
            <div style="font-weight:900;font-size:15px">${esc(c.name_zh)} <span style="font-size:12px;color:var(--ink-muted);font-weight:600">${esc(c.squad_zh || c.squad || "")}</span></div>
            <p style="margin:6px 0 0;font-size:13px;color:var(--ink-secondary);line-height:1.5">${esc(snippet)}${snippet.length >= 90 ? "..." : ""}</p>
          </div>
        </div>
      `;
    }).join("");
  }

  // ---------------- Character Detail Modal ----------------
  function setModalArt(kind) {
    if (!modalChar) return;
    $("modalArtImg").src = getImg(modalChar, kind);
    document.querySelectorAll(".art-switch button").forEach(b => {
      b.classList.toggle("active", b.dataset.art === kind);
    });
  }

  function openCharModal(slug) {
    const c = bySlug.get(slug);
    if (!c) return;
    modalChar = c;
    setModalArt(c.local_images?.full ? "full" : "card");

    $("modalBody").innerHTML = `
      <button class="modal-close-btn" onclick="window.closeNikkeModal()">← 返回 / 關閉 ✕</button>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
        <span class="pill-rarity ${esc(c.rarity)}" style="position:static">${esc(c.rarity)}</span>
        <span class="mini-tag">${esc(c.manufacturer_zh)}</span>
        <span class="mini-tag">${esc(c.element_zh)}</span>
        <span class="mini-tag">${esc(c.class_zh)}</span>
      </div>
      <h2 style="margin:6px 0 2px;font-size:24px;font-weight:900">${esc(c.name_zh)}</h2>
      <div style="font-size:13px;color:var(--ink-muted)">${esc(c.name_en)}${c.name_ja ? " ｜ " + esc(c.name_ja) : ""}${c.name_ko ? " ｜ " + esc(c.name_ko) : ""}</div>

      <div class="stat-grid">
        <div class="stat-cell"><div class="k">部隊</div><div class="v">${esc(c.squad_zh || c.squad || "-")}</div></div>
        <div class="stat-cell"><div class="k">武器類型</div><div class="v">${esc(c.weapon_zh)}</div></div>
        <div class="stat-cell"><div class="k">爆裂 / 冷卻</div><div class="v">${esc(c.burst_type)} (${esc(c.burst_cooldown_sec || "-")}s)</div></div>
        <div class="stat-cell"><div class="k">裝彈 / 換彈</div><div class="v">${c.combat_stats?.ammo ?? "-"} 發 / ${c.combat_stats?.reload_time_sec ?? "-"}s</div></div>
        <div class="stat-cell"><div class="k">實裝日期</div><div class="v">${esc(c.release_date || "-")}</div></div>
        <div class="stat-cell"><div class="k">評級 (劇/王/PvP)</div><div class="v" style="color:var(--accent)">${esc(c.ratings?.story || "-")} / ${esc(c.ratings?.boss || "-")} / ${esc(c.ratings?.pvp || "-")}</div></div>
      </div>

      <div class="skill-panel">
        <h4>技能 1（繁體中文）</h4>
        <pre>${esc(c.skills_zh?.skill_1 || "（無資料）")}</pre>
      </div>
      <div class="skill-panel">
        <h4>技能 2（繁體中文）</h4>
        <pre>${esc(c.skills_zh?.skill_2 || "（無資料）")}</pre>
      </div>
      <div class="skill-panel">
        <h4>爆裂技能（繁體中文）</h4>
        <pre>${esc(c.skills_zh?.burst_skill || "（無資料）")}</pre>
      </div>
      ${c.profile?.description ? `<div class="skill-panel"><h4>角色簡介</h4><pre>${esc(c.profile.description)}</pre></div>` : ""}
      ${c.profile?.backstory ? `<div class="skill-panel"><h4>機密背景檔案</h4><pre>${esc(c.profile.backstory)}</pre></div>` : ""}
    `;
    $("charModalOverlay").classList.add("open");
  }

  window.openNikkeModal = openCharModal;
  window.closeNikkeModal = function () {
    $("charModalOverlay").classList.remove("open");
  };

  // ---------------- Event Wiring ----------------
  function init() {
    // Top nav & Mobile bottom nav
    document.querySelectorAll(".nav-btn[data-page], .mb-btn[data-page]").forEach(btn => {
      btn.onclick = () => navigate(btn.dataset.page);
    });
    $("mobileMenuBtn").onclick = () => $("navLinks").classList.toggle("open");

    // Sub-tabs
    document.querySelectorAll(".page-section").forEach(sec => {
      const page = sec.id.replace("page-", "");
      sec.querySelectorAll(".sub-tab").forEach(btn => {
        btn.onclick = () => activateSubTab(page, btn.dataset.tab);
      });
    });

    // Dex controls
    ["dexSearch", "dexRarity", "dexMfr", "dexElem", "dexClass", "dexBurst", "dexWeapon"].forEach(id => {
      $(id)?.addEventListener("input", renderDex);
    });
    document.querySelectorAll("[data-dex-mode]").forEach(btn => {
      btn.onclick = () => {
        dexMode = btn.dataset.dexMode;
        document.querySelectorAll("[data-dex-mode]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderDex();
      };
    });
    $("dexReset").onclick = () => {
      ["dexSearch", "dexRarity", "dexMfr", "dexElem", "dexClass", "dexBurst", "dexWeapon"].forEach(id => {
        if ($(id)) $(id).value = "";
      });
      renderDex();
    };

    // Tier controls
    document.querySelectorAll("[data-tier-mode]").forEach(btn => {
      btn.onclick = () => {
        tierMode = btn.dataset.tierMode;
        document.querySelectorAll("[data-tier-mode]").forEach(b => {
          const isAct = b.dataset.tierMode === tierMode;
          b.classList.toggle("active", isAct);
          b.classList.toggle("btn-primary", isAct);
          b.classList.toggle("btn-ghost", !isAct);
        });
        renderTierList();
      };
    });
    ["tierBurst", "tierElem", "tierMfr", "tierSearch"].forEach(id => {
      $(id)?.addEventListener("input", renderTierList);
    });

    // Picker controls
    $("pickerSearch").addEventListener("input", renderPickerGrid);
    $("pickerBurst").addEventListener("change", renderPickerGrid);
    $("pickerModalOverlay").onclick = e => {
      if (e.target.id === "pickerModalOverlay") $("pickerModalOverlay").classList.remove("open");
    };

    // Timeline filters
    document.querySelectorAll("[data-tl-filter]").forEach(btn => {
      btn.onclick = () => {
        timelineFilter = btn.dataset.tlFilter;
        document.querySelectorAll("[data-tl-filter]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderTimeline();
      };
    });

    // Lore search
    $("loreSearchInput")?.addEventListener("input", renderLoreSearch);

    // Modal controls
    $("charModalOverlay").onclick = e => {
      if (e.target.id === "charModalOverlay") window.closeNikkeModal();
    };
    document.querySelectorAll(".art-switch button").forEach(btn => {
      btn.onclick = () => setModalArt(btn.dataset.art);
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        window.closeNikkeModal();
        $("pickerModalOverlay").classList.remove("open");
      }
    });

    // Stage guide filters
    ["stageSearch", "stageMode", "stageElem"].forEach(id => {
      $(id)?.addEventListener("input", renderStageGuide);
    });
    $("stageReset")?.addEventListener("click", () => {
      ["stageSearch", "stageMode", "stageElem"].forEach(id => {
        if ($(id)) $(id).value = "";
      });
      renderStageGuide();
    });

    // Pull calculator inputs
    ["calcGems", "calcTickets", "calcGold"].forEach(id => {
      $(id)?.addEventListener("input", updatePullCalc);
    });

    // Initial render
    renderHero();
    renderHomeSpotlights();
    renderTrainingStatic();
    renderDex();
    renderTierList();
    renderStageGuide();
    renderTowerAndModes();
    renderPullPlanner();
    renderSquadBuilder();
    renderMetaTeamsAndResearch();
    renderArchives();

    // Browser Back / Forward button & mobile swipe-back support
    window.addEventListener("popstate", e => {
      if ($("charModalOverlay")?.classList.contains("open")) {
        window.closeNikkeModal();
      }
      if ($("pickerModalOverlay")?.classList.contains("open")) {
        $("pickerModalOverlay").classList.remove("open");
      }
      const st = e.state;
      if (st && st.page) {
        if (navStack.length > 0) navStack.pop();
        applyRoute(st.page, st.subTab || "", false);
      } else {
        const parts = window.location.hash.replace("#", "").split("/");
        const p = ["home", "training", "command", "archives"].includes(parts[0]) ? parts[0] : "home";
        applyRoute(p, parts[1] || "", false);
      }
    });

    // Respect initial URL hash (#page or #page/subTab)
    const initParts = window.location.hash.replace("#", "").split("/");
    const initPage = ["home", "training", "command", "archives"].includes(initParts[0]) ? initParts[0] : "home";
    const initSub = initParts[1] || "";
    try { history.replaceState({ page: initPage, subTab: initSub }, "", initSub ? `#${initPage}/${initSub}` : `#${initPage}`); } catch {}
    if (initPage !== "home" || initSub) {
      applyRoute(initPage, initSub, false);
    } else {
      updateBackButtons();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
