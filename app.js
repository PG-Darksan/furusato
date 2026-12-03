/* ふるさと図鑑 — アプリケーション本体 */
(function () {
  "use strict";

  const STORAGE_KEY = "furusato-atlas-saved-v1";
  const DEFAULT_PREF_ID = 26; // 京都府
  const INITIAL_VISIBLE = 4;
  const MAX_SEARCH_RESULTS = 40;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const REGIONS = [
    { name: "北海道", color: "#a8d5e2" },
    { name: "東北", color: "#b5ddb8" },
    { name: "関東", color: "#f4d3a4" },
    { name: "中部", color: "#f3c1cc" },
    { name: "近畿", color: "#d4bfe6" },
    { name: "中国", color: "#eed79c" },
    { name: "四国", color: "#a8dccb" },
    { name: "九州・沖縄", color: "#f4bca9" }
  ];

  const REGION_COLOR_MAP = Object.fromEntries(REGIONS.map((r) => [r.name, r.color]));

  const CATEGORY_META = {
    spots: { label: "名所", subPrefix: "" },
    dialects: { label: "方言", subPrefix: "意味：" },
    foods: { label: "郷土料理", subPrefix: "" },
    souvenirs: { label: "お土産", subPrefix: "" }
  };

  const CATEGORY_ORDER = ["spots", "dialects", "foods", "souvenirs"];

  const SPOT_TAG_CLASS = {
    "世界遺産": "tag-heritage",
    "絶景・自然": "tag-nature",
    "寺社・歴史": "tag-history",
    "城・街並み": "tag-town",
    "温泉": "tag-onsen",
    "海・島": "tag-sea",
    "文化・公園": "tag-culture"
  };

  const PREF_READINGS = {
    1: "ほっかいどう",
    2: "あおもりけん",
    3: "いわてけん",
    4: "みやぎけん",
    5: "あきたけん",
    6: "やまがたけん",
    7: "ふくしまけん",
    8: "いばらきけん",
    9: "とちぎけん",
    10: "ぐんまけん",
    11: "さいたまけん",
    12: "ちばけん",
    13: "とうきょうと",
    14: "かながわけん",
    15: "にいがたけん",
    16: "とやまけん",
    17: "いしかわけん",
    18: "ふくいけん",
    19: "やまなしけん",
    20: "ながのけん",
    21: "ぎふけん",
    22: "しずおかけん",
    23: "あいちけん",
    24: "みえけん",
    25: "しがけん",
    26: "きょうとふ",
    27: "おおさかふ",
    28: "ひょうごけん",
    29: "ならけん",
    30: "わかやまけん",
    31: "とっとりけん",
    32: "しまねけん",
    33: "おかやまけん",
    34: "ひろしまけん",
    35: "やまぐちけん",
    36: "とくしまけん",
    37: "かがわけん",
    38: "えひめけん",
    39: "こうちけん",
    40: "ふくおかけん",
    41: "さがけん",
    42: "ながさきけん",
    43: "くまもとけん",
    44: "おおいたけん",
    45: "みやざきけん",
    46: "かごしまけん",
    47: "おきなわけん"
  };

  // ==================== Normalization & Helpers ====================
  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFKC")
      .replace(/[\u30A1-\u30F6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeKey(str) {
    return normalizeText(str).replace(/[\s・,、。()（）「」『』]/g, "");
  }

  function splitVariants(title) {
    return String(title || "")
      .split(/[／/]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function stripPrefSuffix(reading) {
    return reading.replace(/(と|ふ|けん)$/, "");
  }

  function formatNumber(n) {
    return Number(n).toLocaleString("ja-JP");
  }

  // ==================== Build Integrated Dataset ====================
  function buildAtlasModel() {
    const prefsById = new Map();
    const prefList = [];
    const totals = { spots: 0, dialects: 0, foods: 0, souvenirs: 0 };

    const extraSpots = typeof ATLAS_SPOTS !== "undefined" ? ATLAS_SPOTS : {};
    const extraDialects = typeof ATLAS_DIALECTS !== "undefined" ? ATLAS_DIALECTS : {};
    const extraFoods = typeof ATLAS_FOODS !== "undefined" ? ATLAS_FOODS : {};
    const foodAliases = typeof ATLAS_FOOD_ALIASES !== "undefined" ? ATLAS_FOOD_ALIASES : {};
    const extraSouvenirs = typeof ATLAS_SOUVENIRS !== "undefined" ? ATLAS_SOUVENIRS : {};

    for (const row of ATLAS_DATA) {
      const [id, name, region, intro, leadDialect, leadFood, leadSouvenir] = row;
      const reading = PREF_READINGS[id] || "";

      const spots = mergeSpots(extraSpots[id] || extraSpots[String(id)] || []);
      const dialects = mergeDialects(leadDialect, extraDialects[id] || []);
      const foods = mergeFoods(leadFood, extraFoods[id] || [], foodAliases[id] || {});
      const souvenirs = mergeSouvenirs(leadSouvenir, extraSouvenirs[id] || []);

      totals.spots += spots.length;
      totals.dialects += dialects.length;
      totals.foods += foods.length;
      totals.souvenirs += souvenirs.length;

      const prefObj = {
        id,
        name,
        shortName: name.replace(/(都|府|県)$/, ""),
        region,
        reading,
        shortReading: id === 1 ? reading : stripPrefSuffix(reading),
        intro,
        items: { spots, dialects, foods, souvenirs }
      };
      prefsById.set(id, prefObj);
      prefList.push(prefObj);
    }

    return { prefsById, prefList, totals };
  }

  function makeItem(raw, isLead, category, index) {
    const [title, sub, desc, url] = raw;
    return {
      key: `${category}-${index}-${title}`,
      title: String(title || "").trim(),
      sub: String(sub || "").trim(),
      desc: String(desc || "").trim(),
      url: url ? String(url).trim() : "",
      tag: "",
      season: "",
      aliases: [],
      isLead: Boolean(isLead)
    };
  }

  function mergeSpots(rawList) {
    const list = [];
    const byNormTitle = new Map();
    for (let i = 0; i < rawList.length; i++) {
      const raw = rawList[i];
      if (!raw || !raw[0]) continue;
      const [title, sub, desc, tag, season] = raw;
      const cleanTitle = String(title || "").trim();
      const key = normalizeKey(cleanTitle);
      if (byNormTitle.has(key)) continue;
      const item = {
        key: `spots-${list.length}-${cleanTitle}`,
        title: cleanTitle,
        sub: String(sub || "").trim(),
        desc: String(desc || "").trim(),
        url: "",
        tag: String(tag || "").trim(),
        season: String(season || "").trim(),
        aliases: [],
        isLead: list.length === 0
      };
      list.push(item);
      byNormTitle.set(key, item);
    }
    return list;
  }

  function mergeDialects(leadRaw, extras) {
    const list = [];
    const seenExact = new Map();
    const seenWord = new Map();

    const addOne = (raw, isLead) => {
      if (!raw || !raw[0]) return;
      const item = makeItem(raw, isLead, "dialects", list.length);
      const wordKey = normalizeKey(item.title);
      const pairKey = `${wordKey}::${normalizeKey(item.sub)}`;

      const existing = seenExact.get(pairKey) || (isLead ? null : seenWord.get(wordKey));
      if (existing) {
        if (!existing.url && item.url) existing.url = item.url;
        if (item.title !== existing.title && !existing.aliases.includes(item.title)) {
          existing.aliases.push(item.title);
        }
        return;
      }

      list.push(item);
      seenExact.set(pairKey, item);
      if (!seenWord.has(wordKey)) {
        seenWord.set(wordKey, item);
      }
    };

    addOne(leadRaw, true);
    for (const ex of extras) addOne(ex, false);
    return list;
  }

  function mergeFoods(leadRaw, extras, aliasMap) {
    const list = [];
    const byNormTitle = new Map();

    // Normalized alias lookup: normalized MAFF heading -> normalized target heading
    const normAliasMap = new Map();
    for (const [maffTitle, targetTitle] of Object.entries(aliasMap || {})) {
      normAliasMap.set(normalizeKey(maffTitle), normalizeKey(targetTitle));
      for (const v of splitVariants(maffTitle)) {
        normAliasMap.set(normalizeKey(v), normalizeKey(targetTitle));
      }
    }

    const registerKeys = (item, rawTitle) => {
      const fullKey = normalizeKey(rawTitle);
      if (!byNormTitle.has(fullKey)) byNormTitle.set(fullKey, item);
      for (const v of splitVariants(rawTitle)) {
        const vk = normalizeKey(v);
        if (vk && !byNormTitle.has(vk)) byNormTitle.set(vk, item);
      }
    };

    const findExisting = (rawTitle) => {
      const fullKey = normalizeKey(rawTitle);
      if (byNormTitle.has(fullKey)) return byNormTitle.get(fullKey);
      if (normAliasMap.has(fullKey)) {
        const target = normAliasMap.get(fullKey);
        if (byNormTitle.has(target)) return byNormTitle.get(target);
      }
      for (const v of splitVariants(rawTitle)) {
        const vk = normalizeKey(v);
        if (byNormTitle.has(vk)) return byNormTitle.get(vk);
        if (normAliasMap.has(vk)) {
          const target = normAliasMap.get(vk);
          if (byNormTitle.has(target)) return byNormTitle.get(target);
        }
      }
      return null;
    };

    const addOne = (raw, isLead) => {
      if (!raw || !raw[0]) return;
      const item = makeItem(raw, isLead, "foods", list.length);
      const existing = findExisting(item.title);
      if (existing) {
        // Keep original display name; inherit source URL and record variant spellings for search
        if (!existing.url && item.url) existing.url = item.url;
        const candidates = [item.title, ...splitVariants(item.title)];
        for (const cand of candidates) {
          if (
            cand &&
            normalizeKey(cand) !== normalizeKey(existing.title) &&
            !existing.aliases.includes(cand)
          ) {
            existing.aliases.push(cand);
          }
        }
        registerKeys(existing, item.title);
        return;
      }
      list.push(item);
      registerKeys(item, item.title);
    };

    addOne(leadRaw, true);
    for (const ex of extras) addOne(ex, false);
    return list;
  }

  function mergeSouvenirs(leadRaw, extras) {
    const list = [];
    const byNormTitle = new Map();

    const addOne = (raw, isLead) => {
      if (!raw || !raw[0]) return;
      const item = makeItem(raw, isLead, "souvenirs", list.length);
      const key = normalizeKey(item.title);
      const existing = byNormTitle.get(key);
      if (existing) {
        if (!existing.url && item.url) existing.url = item.url;
        return;
      }
      list.push(item);
      byNormTitle.set(key, item);
    };

    addOne(leadRaw, true);
    for (const ex of extras) addOne(ex, false);
    return list;
  }

  // ==================== Search Index ====================
  function buildSearchIndex(prefList) {
    const entries = [];
    for (const pref of prefList) {
      entries.push({
        type: "pref",
        prefId: pref.id,
        prefName: pref.name,
        region: pref.region,
        title: pref.name,
        sub: `${pref.region}（${pref.reading}）`,
        normTitle: normalizeText(pref.name),
        normTitleShort: normalizeText(pref.shortName),
        normReading: normalizeText(pref.reading),
        normReadingShort: normalizeText(pref.shortReading),
        normRegion: normalizeText(pref.region),
        normAliases: [],
        normSub: normalizeText(pref.region),
        normDesc: normalizeText(pref.intro)
      });

      for (const cat of CATEGORY_ORDER) {
        for (const item of pref.items[cat]) {
          const allVariants = [
            ...item.aliases,
            ...splitVariants(item.title).filter((v) => v !== item.title)
          ];
          entries.push({
            type: cat,
            prefId: pref.id,
            prefName: pref.name,
            region: pref.region,
            itemKey: item.key,
            title: item.title,
            sub: item.tag ? `${item.tag}・${item.sub}` : item.sub,
            desc: item.desc,
            normTitle: normalizeText(item.title),
            normAliases: allVariants.map((a) => normalizeText(a)),
            normSub: normalizeText(`${item.sub} ${item.tag || ""} ${item.season || ""}`),
            normDesc: normalizeText(item.desc),
            normPref: normalizeText(`${pref.name} ${pref.reading} ${pref.region}`)
          });
        }
      }
    }
    return entries;
  }

  function runSearch(query, searchIndex) {
    const q = normalizeText(query);
    if (!q) return [];
    const tokens = q.split(" ").filter(Boolean);
    if (!tokens.length) return [];

    const scored = [];
    for (const e of searchIndex) {
      let totalScore = 0;
      let matchedAll = true;

      for (const tok of tokens) {
        let s = 0;
        if (e.type === "pref") {
          if (e.normTitle === tok || e.normTitleShort === tok || e.normReading === tok || e.normReadingShort === tok) {
            s = 120;
          } else if (
            e.normTitle.startsWith(tok) ||
            e.normReading.startsWith(tok)
          ) {
            s = 105;
          } else if (e.normTitle.includes(tok) || e.normReading.includes(tok)) {
            s = 90;
          } else if (e.normRegion.includes(tok)) {
            s = 55;
          } else if (e.normDesc.includes(tok)) {
            s = 25;
          }
        } else {
          if (e.normTitle === tok || e.normAliases.some((a) => a === tok)) {
            s = 115;
          } else if (
            e.normTitle.startsWith(tok) ||
            e.normAliases.some((a) => a.startsWith(tok))
          ) {
            s = 98;
          } else if (
            e.normTitle.includes(tok) ||
            e.normAliases.some((a) => a.includes(tok))
          ) {
            s = 82;
          } else if (e.normSub.includes(tok)) {
            s = 52;
          } else if (e.normDesc.includes(tok)) {
            s = 22;
          } else if (tokens.length > 1 && e.normPref.includes(tok)) {
            s = 18;
          }
        }

        if (s === 0) {
          matchedAll = false;
          break;
        }
        totalScore += s;
      }

      if (matchedAll) {
        scored.push({ entry: e, score: totalScore });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.entry.type === "pref" && b.entry.type !== "pref") return -1;
      if (b.entry.type === "pref" && a.entry.type !== "pref") return 1;
      if (a.entry.type === "spots" && b.entry.type !== "spots") return -1;
      if (b.entry.type === "spots" && a.entry.type !== "spots") return 1;
      if (a.entry.prefId !== b.entry.prefId) return a.entry.prefId - b.entry.prefId;
      return a.entry.title.localeCompare(b.entry.title, "ja");
    });

    return scored.slice(0, MAX_SEARCH_RESULTS).map((x) => x.entry);
  }

  // ==================== Saved Regions Persistence ====================
  function createSavedStore(validIds) {
    let memoryIds = [];
    let storageAvailable = true;

    function load() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
          .map((n) => Number(n))
          .filter((n, idx, arr) => validIds.has(n) && arr.indexOf(n) === idx);
      } catch (_err) {
        storageAvailable = false;
        return memoryIds.slice();
      }
    }

    function save(ids) {
      memoryIds = ids.slice();
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
        storageAvailable = true;
      } catch (_err) {
        storageAvailable = false;
      }
    }

    memoryIds = load();

    return {
      getAll() {
        return memoryIds.slice();
      },
      has(id) {
        return memoryIds.includes(id);
      },
      toggle(id) {
        if (memoryIds.includes(id)) {
          save(memoryIds.filter((x) => x !== id));
          return false;
        }
        save([...memoryIds, id]);
        return true;
      },
      remove(id) {
        save(memoryIds.filter((x) => x !== id));
      },
      clear() {
        save([]);
      },
      isMemoryOnly() {
        return !storageAvailable;
      }
    };
  }

  // ==================== Main Application ====================
  function init() {
    if (typeof ATLAS_DATA === "undefined" || typeof ATLAS_MAP === "undefined") {
      return;
    }

    const { prefsById, prefList, totals } = buildAtlasModel();
    const searchIndex = buildSearchIndex(prefList);
    const savedStore = createSavedStore(new Set(prefsById.keys()));

    // Application state
    const state = {
      selectedPrefId: DEFAULT_PREF_ID,
      activeCategory: "spots",
      activeSpotTag: "すべて",
      activeRegion: "全国",
      activeJourneyId:
        typeof THEMED_JOURNEYS !== "undefined" && THEMED_JOURNEYS.length
          ? THEMED_JOURNEYS[0].id
          : "",
      expanded: false,
      pinnedItemKey: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      searchResults: [],
      searchActiveIndex: -1
    };

    // DOM References
    const dom = {
      statSpots: document.getElementById("stat-spots"),
      statDialects: document.getElementById("stat-dialects"),
      statFoods: document.getElementById("stat-foods"),
      statSouvenirs: document.getElementById("stat-souvenirs"),
      heroRandomBtn: document.getElementById("hero-random-btn"),
      heroFujiBtn: document.getElementById("hero-fuji-btn"),
      featuredGallery: document.getElementById("featured-gallery"),
      atlasMain: document.getElementById("atlas-main"),
      prefSelect: document.getElementById("pref-select"),
      mapRandomBtn: document.getElementById("map-random-btn"),
      regionChips: document.getElementById("region-chips"),
      zoomInBtn: document.getElementById("zoom-in-btn"),
      zoomOutBtn: document.getElementById("zoom-out-btn"),
      zoomResetBtn: document.getElementById("zoom-reset-btn"),
      mapStage: document.getElementById("map-stage"),
      mapSvg: document.getElementById("japan-map"),
      mapViewport: document.getElementById("map-viewport"),
      mapInsetLayer: document.getElementById("map-inset-layer"),
      mapPrefsLayer: document.getElementById("map-prefectures-layer"),
      mapLabelsLayer: document.getElementById("map-labels-layer"),
      mapPinLayer: document.getElementById("map-pin-layer"),
      mapTooltip: document.getElementById("map-tooltip"),
      detailPanel: document.getElementById("detail-panel"),
      detailRegion: document.getElementById("detail-region"),
      detailCode: document.getElementById("detail-code"),
      detailPrefName: document.getElementById("detail-pref-name"),
      detailPrefReading: document.getElementById("detail-pref-reading"),
      detailVisualWrap: document.getElementById("detail-visual-wrap"),
      detailVisualBtn: document.getElementById("detail-visual-btn"),
      detailVisualImg: document.getElementById("detail-visual-img"),
      detailVisualCaption: document.getElementById("detail-visual-caption"),
      detailIntro: document.getElementById("detail-intro"),
      bookmarkBtn: document.getElementById("bookmark-btn"),
      bookmarkBtnLabel: document.getElementById("bookmark-btn-label"),
      categoryTabs: Array.from(document.querySelectorAll(".category-tab")),
      countSpots: document.getElementById("count-spots"),
      countDialects: document.getElementById("count-dialects"),
      countFoods: document.getElementById("count-foods"),
      countSouvenirs: document.getElementById("count-souvenirs"),
      spotTagFilters: document.getElementById("spot-tag-filters"),
      itemsPanel: document.getElementById("items-panel"),
      itemList: document.getElementById("item-list"),
      expandWrap: document.getElementById("expand-wrap"),
      expandBtn: document.getElementById("expand-btn"),
      journeyLead: document.getElementById("journey-lead"),
      journeyTabs: document.getElementById("journey-tabs"),
      journeyGrid: document.getElementById("journey-grid"),
      searchInput: document.getElementById("global-search"),
      searchClearBtn: document.getElementById("search-clear-btn"),
      searchResults: document.getElementById("search-results"),
      openSavedBtn: document.getElementById("open-saved-btn"),
      savedCountBadge: document.getElementById("saved-count-badge"),
      savedDialog: document.getElementById("saved-dialog"),
      closeSavedBtn: document.getElementById("close-saved-btn"),
      closeSavedFooterBtn: document.getElementById("close-saved-footer-btn"),
      clearSavedBtn: document.getElementById("clear-saved-btn"),
      savedListWrap: document.getElementById("saved-list-wrap"),
      storageFallbackNote: document.getElementById("storage-fallback-note"),
      sourcesSummary: document.getElementById("sources-summary"),
      sourcesList: document.getElementById("sources-list"),
      mapCreditText: document.getElementById("map-credit-text"),
      headerAdBtn: document.getElementById("header-ad-btn"),
      footerLicenseBtn: document.getElementById("footer-license-btn"),
      adDialog: document.getElementById("dialog-ad-popup"),
      adPopupLicenseBtn: document.getElementById("ad-popup-license-btn"),
      adPopupDismissBtn: document.getElementById("ad-popup-dismiss-btn"),
      adFreeDialog: document.getElementById("dialog-adfree"),
      adFreeDialogBody: document.getElementById("adfree-dialog-body")
    };

    // Update summary counters
    const grandTotal = totals.spots + totals.dialects + totals.foods + totals.souvenirs;
    if (dom.statSpots) dom.statSpots.textContent = formatNumber(totals.spots);
    dom.statDialects.textContent = formatNumber(totals.dialects);
    dom.statFoods.textContent = formatNumber(totals.foods);
    dom.statSouvenirs.textContent = formatNumber(totals.souvenirs);
    dom.sourcesSummary.textContent =
      `全47都道府県 ／ 名所 ${formatNumber(totals.spots)}件・方言 ${formatNumber(totals.dialects)}件・郷土料理 ${formatNumber(totals.foods)}件・お土産 ${formatNumber(totals.souvenirs)}件（合計 ${formatNumber(grandTotal)}件）`;

    // Populate Prefecture Dropdown grouped by 8 regions
    function renderPrefSelect() {
      dom.prefSelect.innerHTML = "";
      for (const reg of REGIONS) {
        const group = document.createElement("optgroup");
        group.label = reg.name;
        for (const pref of prefList) {
          if (pref.region !== reg.name) continue;
          const opt = document.createElement("option");
          opt.value = String(pref.id);
          opt.textContent = pref.name;
          group.appendChild(opt);
        }
        dom.prefSelect.appendChild(group);
      }
      dom.prefSelect.value = String(state.selectedPrefId);
    }

    // Populate Region Filter Chips
    function renderRegionChips() {
      dom.regionChips.innerHTML = "";
      const allRegions = [{ name: "全国", color: null }, ...REGIONS];
      for (const reg of allRegions) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "region-chip" + (state.activeRegion === reg.name ? " is-active" : "");
        btn.dataset.region = reg.name;
        btn.setAttribute("aria-pressed", String(state.activeRegion === reg.name));
        if (reg.color) {
          const dot = document.createElement("span");
          dot.className = "region-dot";
          dot.style.backgroundColor = reg.color;
          btn.appendChild(dot);
        }
        btn.appendChild(document.createTextNode(reg.name));
        btn.addEventListener("click", () => handleRegionFilter(reg.name));
        dom.regionChips.appendChild(btn);
      }
    }

    // Render SVG Japan Map
    const shapeByPrefId = new Map();
    let okiBadgeEl = null;
    let pinGroupEl = null;

    function createSvgEl(tag, attrs) {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        el.setAttribute(k, String(v));
      }
      return el;
    }

    function renderMap() {
      dom.mapSvg.setAttribute("viewBox", ATLAS_MAP.viewBox || "0 0 600 550");
      dom.mapInsetLayer.innerHTML = "";
      dom.mapPrefsLayer.innerHTML = "";
      dom.mapLabelsLayer.innerHTML = "";
      dom.mapPinLayer.innerHTML = "";

      // Nansei Islands inset box
      const inset = ATLAS_MAP.inset;
      if (inset) {
        const frame = createSvgEl("rect", {
          x: inset.x,
          y: inset.y,
          width: inset.width,
          height: inset.height,
          rx: 10,
          class: "inset-frame"
        });
        dom.mapInsetLayer.appendChild(frame);

        const title = createSvgEl("text", {
          x: inset.labelX || inset.x + 10,
          y: inset.labelY || inset.y + 16,
          class: "inset-title"
        });
        title.textContent = "南西諸島";
        dom.mapInsetLayer.appendChild(title);

        // Make whole inset area easy to click for Okinawa (47)
        const hit = createSvgEl("rect", {
          x: inset.x,
          y: inset.y,
          width: inset.width,
          height: inset.height,
          rx: 10,
          class: "inset-hit-area",
          "aria-label": "沖縄県を選択"
        });
        hit.addEventListener("click", (ev) => {
          if (wasDragged) return;
          ev.stopPropagation();
          selectPrefecture(47, { scrollOnMobile: true });
        });
        hit.addEventListener("mousemove", (ev) => showTooltip(ev, prefsById.get(47)));
        hit.addEventListener("mouseleave", hideTooltip);
        dom.mapInsetLayer.appendChild(hit);
      }

      // 47 Prefecture paths
      for (const pref of prefList) {
        const d = ATLAS_MAP.paths[pref.id] || ATLAS_MAP.paths[String(pref.id)];
        if (!d) continue;
        const path = createSvgEl("path", {
          d,
          class: "pref-shape",
          fill: REGION_COLOR_MAP[pref.region] || "#e8d5da",
          tabindex: "0",
          role: "button",
          "aria-label": `${pref.name}（${pref.region}）`,
          "data-pref-id": pref.id
        });

        path.addEventListener("click", () => {
          if (wasDragged) return;
          selectPrefecture(pref.id, { scrollOnMobile: true });
        });
        path.addEventListener("mousemove", (ev) => showTooltip(ev, pref));
        path.addEventListener("mouseleave", hideTooltip);
        path.addEventListener("focus", () => showTooltipAtAnchor(pref));
        path.addEventListener("blur", hideTooltip);
        path.addEventListener("keydown", (ev) => handleMapKeydown(ev, pref.id));

        dom.mapPrefsLayer.appendChild(path);
        shapeByPrefId.set(pref.id, path);
      }

      // Clickable "沖縄" label inside Nansei inset so clicking「沖縄」is effortless
      if (inset) {
        const badgeG = createSvgEl("g", {
          class: "inset-oki-badge",
          role: "button",
          tabindex: "0",
          "aria-label": "沖縄（沖縄県）を選択"
        });
        const pillX = inset.x + 10;
        const pillY = inset.y + inset.height - 28;
        const pill = createSvgEl("rect", {
          x: pillX,
          y: pillY,
          width: 42,
          height: 20,
          rx: 10,
          class: "inset-oki-pill"
        });
        const txt = createSvgEl("text", {
          x: pillX + 21,
          y: pillY + 13.8,
          "text-anchor": "middle",
          class: "inset-oki-text"
        });
        txt.textContent = "沖縄";
        badgeG.appendChild(pill);
        badgeG.appendChild(txt);
        badgeG.addEventListener("click", (ev) => {
          if (wasDragged) return;
          ev.stopPropagation();
          selectPrefecture(47, { scrollOnMobile: true });
        });
        badgeG.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            selectPrefecture(47, { scrollOnMobile: true });
          } else {
            handleMapKeydown(ev, 47);
          }
        });
        dom.mapLabelsLayer.appendChild(badgeG);
        okiBadgeEl = badgeG;
      }

      // Selection Pin
      pinGroupEl = createSvgEl("g", { class: "map-pin-group" });
      const pulse = createSvgEl("circle", { cx: 0, cy: 0, r: 9.5, class: "map-pin-pulse" });
      const pinPath = createSvgEl("path", {
        d: "M0,0 C-5.5,-7 -8,-11.5 -8,-16 A8,8 0 1,1 8,-16 C8,-11.5 5.5,-7 0,0 Z",
        class: "map-pin-body"
      });
      const pinDot = createSvgEl("circle", { cx: 0, cy: -16, r: 2.7, class: "map-pin-dot" });
      pinGroupEl.appendChild(pulse);
      pinGroupEl.appendChild(pinPath);
      pinGroupEl.appendChild(pinDot);
      dom.mapPinLayer.appendChild(pinGroupEl);
    }

    function updateMapSelection() {
      for (const [id, el] of shapeByPrefId.entries()) {
        const pref = prefsById.get(id);
        const isSelected = id === state.selectedPrefId;
        const isDimmed = state.activeRegion !== "全国" && pref.region !== state.activeRegion;
        el.classList.toggle("is-selected", isSelected);
        el.classList.toggle("is-dimmed", isDimmed);
        el.setAttribute("aria-pressed", String(isSelected));
        if (isSelected) {
          // Bring selected path to top of layer so stroke isn't occluded
          dom.mapPrefsLayer.appendChild(el);
        }
      }
      if (okiBadgeEl) {
        okiBadgeEl.classList.toggle("is-selected", state.selectedPrefId === 47);
      }
      updatePinPosition();
    }

    function updatePinPosition() {
      if (!pinGroupEl) return;
      const anchor =
        ATLAS_MAP.anchors[state.selectedPrefId] ||
        ATLAS_MAP.anchors[String(state.selectedPrefId)];
      if (!anchor) return;
      const invScale = 1 / Math.pow(state.zoom, 0.55);
      pinGroupEl.setAttribute(
        "transform",
        `translate(${anchor[0]}, ${anchor[1]}) scale(${invScale.toFixed(3)})`
      );
    }

    // Keyboard arrow navigation between prefectures on map
    function handleMapKeydown(ev, currentId) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        selectPrefecture(currentId, { scrollOnMobile: true });
        return;
      }
      const dirMap = {
        ArrowRight: [1, 0],
        ArrowLeft: [-1, 0],
        ArrowDown: [0, 1],
        ArrowUp: [0, -1]
      };
      const dir = dirMap[ev.key];
      if (!dir) return;
      ev.preventDefault();

      const cur = ATLAS_MAP.anchors[currentId] || ATLAS_MAP.anchors[String(currentId)];
      if (!cur) return;

      let bestId = null;
      let bestScore = Infinity;
      for (const pref of prefList) {
        if (pref.id === currentId) continue;
        if (state.activeRegion !== "全国" && pref.region !== state.activeRegion) continue;
        const pt = ATLAS_MAP.anchors[pref.id] || ATLAS_MAP.anchors[String(pref.id)];
        if (!pt) continue;
        const dx = pt[0] - cur[0];
        const dy = pt[1] - cur[1];
        const proj = dx * dir[0] + dy * dir[1];
        if (proj <= 2) continue;
        const perp = Math.abs(dx * dir[1] - dy * dir[0]);
        // Strongly prefer targets aligned along the arrow direction
        const score = proj + perp * 2.1;
        if (score < bestScore) {
          bestScore = score;
          bestId = pref.id;
        }
      }

      if (bestId != null) {
        const targetEl = shapeByPrefId.get(bestId);
        if (targetEl) targetEl.focus();
      }
    }

    // Map Tooltip
    function formatTooltipText(pref) {
      const leadSpot = pref.items.spots && pref.items.spots[0];
      return leadSpot
        ? `${pref.name}（${pref.region}）｜${leadSpot.title}`
        : `${pref.name}（${pref.region}）`;
    }

    function showTooltip(ev, pref) {
      if (!pref) return;
      const rect = dom.mapStage.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      dom.mapTooltip.textContent = formatTooltipText(pref);
      dom.mapTooltip.style.left = `${Math.max(88, Math.min(rect.width - 88, x))}px`;
      dom.mapTooltip.style.top = `${Math.max(32, y)}px`;
      dom.mapTooltip.hidden = false;
    }

    function showTooltipAtAnchor(pref) {
      const anchor = ATLAS_MAP.anchors[pref.id] || ATLAS_MAP.anchors[String(pref.id)];
      if (!anchor) return;
      const rect = dom.mapStage.getBoundingClientRect();
      const sx = (anchor[0] * state.zoom + state.panX) * (rect.width / 600);
      const sy = (anchor[1] * state.zoom + state.panY) * (rect.height / 550);
      dom.mapTooltip.textContent = formatTooltipText(pref);
      dom.mapTooltip.style.left = `${Math.max(88, Math.min(rect.width - 88, sx))}px`;
      dom.mapTooltip.style.top = `${Math.max(32, sy)}px`;
      dom.mapTooltip.hidden = false;
    }

    function hideTooltip() {
      dom.mapTooltip.hidden = true;
    }

    // ==================== Map Zoom & Pan ====================
    const MIN_ZOOM = 1;
    const MAX_ZOOM = 4;
    let isPointerDown = false;
    let wasDragged = false;
    let dragStartClientX = 0;
    let dragStartClientY = 0;
    let dragStartPanX = 0;
    let dragStartPanY = 0;

    function clampPan() {
      if (state.zoom <= 1) {
        state.panX = 0;
        state.panY = 0;
        return;
      }
      const minX = 600 - 600 * state.zoom;
      const minY = 550 - 550 * state.zoom;
      state.panX = Math.max(minX, Math.min(0, state.panX));
      state.panY = Math.max(minY, Math.min(0, state.panY));
    }

    function applyTransform() {
      clampPan();
      dom.mapViewport.setAttribute(
        "transform",
        `translate(${state.panX.toFixed(2)}, ${state.panY.toFixed(2)}) scale(${state.zoom.toFixed(3)})`
      );
      dom.mapStage.classList.toggle("is-zoomed", state.zoom > 1.01);
      dom.zoomOutBtn.disabled = state.zoom <= MIN_ZOOM + 0.01;
      dom.zoomInBtn.disabled = state.zoom >= MAX_ZOOM - 0.01;
      updatePinPosition();
    }

    function setZoom(nextZoom, centerSvgX = 300, centerSvgY = 275) {
      const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
      if (clamped <= 1.01) {
        state.zoom = 1;
        state.panX = 0;
        state.panY = 0;
      } else {
        const ratio = clamped / state.zoom;
        state.panX = centerSvgX - (centerSvgX - state.panX) * ratio;
        state.panY = centerSvgY - (centerSvgY - state.panY) * ratio;
        state.zoom = clamped;
      }
      applyTransform();
    }

    dom.zoomInBtn.addEventListener("click", () => {
      const anchor = ATLAS_MAP.anchors[state.selectedPrefId] || [300, 275];
      const cx = anchor[0] * state.zoom + state.panX;
      const cy = anchor[1] * state.zoom + state.panY;
      setZoom(state.zoom * 1.45, cx, cy);
    });

    dom.zoomOutBtn.addEventListener("click", () => {
      setZoom(state.zoom / 1.45, 300, 275);
    });

    dom.zoomResetBtn.addEventListener("click", () => {
      setZoom(1);
    });

    dom.mapStage.addEventListener(
      "wheel",
      (ev) => {
        if (state.zoom <= 1 && ev.deltaY > 0) return;
        ev.preventDefault();
        const rect = dom.mapSvg.getBoundingClientRect();
        const svgX = ((ev.clientX - rect.left) / rect.width) * 600;
        const svgY = ((ev.clientY - rect.top) / rect.height) * 550;
        const factor = ev.deltaY < 0 ? 1.22 : 1 / 1.22;
        setZoom(state.zoom * factor, svgX, svgY);
      },
      { passive: false }
    );

    dom.mapStage.addEventListener("pointerdown", (ev) => {
      wasDragged = false;
      if (state.zoom <= 1.01) return;
      isPointerDown = true;
      dragStartClientX = ev.clientX;
      dragStartClientY = ev.clientY;
      dragStartPanX = state.panX;
      dragStartPanY = state.panY;
    });

    window.addEventListener("pointermove", (ev) => {
      if (!isPointerDown) return;
      const dxPx = ev.clientX - dragStartClientX;
      const dyPx = ev.clientY - dragStartClientY;
      if (Math.hypot(dxPx, dyPx) > 4) {
        wasDragged = true;
        dom.mapStage.classList.add("is-dragging");
      }
      if (!wasDragged) return;
      const rect = dom.mapSvg.getBoundingClientRect();
      state.panX = dragStartPanX + (dxPx / rect.width) * 600;
      state.panY = dragStartPanY + (dyPx / rect.height) * 550;
      applyTransform();
    });

    window.addEventListener("pointerup", () => {
      if (isPointerDown) {
        isPointerDown = false;
        dom.mapStage.classList.remove("is-dragging");
        if (wasDragged) {
          setTimeout(() => {
            wasDragged = false;
          }, 0);
        }
      }
    });

    // ==================== Selection, Region Filter & Details ====================
    function handleRegionFilter(regionName) {
      state.activeRegion = regionName;
      renderRegionChips();
      const currentPref = prefsById.get(state.selectedPrefId);
      if (regionName !== "全国" && currentPref && currentPref.region !== regionName) {
        const firstInRegion = prefList.find((p) => p.region === regionName);
        if (firstInRegion) {
          selectPrefecture(firstInRegion.id, { preserveTab: true, scrollOnMobile: false });
          return;
        }
      }
      updateMapSelection();
    }

    function selectPrefecture(prefId, opts = {}) {
      const id = Number(prefId);
      if (!prefsById.has(id)) return;
      const { category = null, pinnedItemKey = null, scrollOnMobile = false, scrollToAtlas = false } = opts;

      state.selectedPrefId = id;
      if (category && CATEGORY_META[category]) {
        state.activeCategory = category;
      }
      state.activeSpotTag = "すべて";
      state.pinnedItemKey = pinnedItemKey || null;
      state.expanded = false;

      // If current region filter hides newly chosen pref (e.g. from search/dropdown/saved), lift filter
      const pref = prefsById.get(id);
      if (state.activeRegion !== "全国" && pref.region !== state.activeRegion) {
        state.activeRegion = "全国";
        renderRegionChips();
      }

      dom.prefSelect.value = String(id);
      updateMapSelection();
      renderDetail();

      if (scrollToAtlas) {
        const target = window.innerWidth <= 760 ? dom.detailPanel : dom.atlasMain || dom.detailPanel;
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (scrollOnMobile && window.innerWidth <= 760) {
        dom.detailPanel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function jumpToSpot(prefId, spotTitle, opts = {}) {
      const pref = prefsById.get(Number(prefId));
      if (!pref) return;
      const match = pref.items.spots.find((it) => it.title === spotTitle);
      selectPrefecture(pref.id, {
        category: "spots",
        pinnedItemKey: match ? match.key : null,
        scrollToAtlas: opts.scrollToAtlas !== false
      });
    }

    function pickRandomPrefecture(opts = {}) {
      const candidates = prefList.filter((p) => p.id !== state.selectedPrefId);
      if (!candidates.length) return;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      selectPrefecture(chosen.id, {
        category: "spots",
        scrollToAtlas: Boolean(opts.scrollToAtlas),
        scrollOnMobile: !opts.scrollToAtlas
      });
    }

    function setCategory(cat, focusTab = false) {
      if (!CATEGORY_META[cat]) return;
      state.activeCategory = cat;
      state.activeSpotTag = "すべて";
      state.expanded = false;
      state.pinnedItemKey = null;
      renderTabs(focusTab);
      renderSpotTagFilters();
      renderItemList();
    }

    function renderDetail() {
      const pref = prefsById.get(state.selectedPrefId);
      if (!pref) return;

      dom.detailRegion.textContent = pref.region;
      dom.detailRegion.style.backgroundColor = REGION_COLOR_MAP[pref.region] || "#f9eaed";
      dom.detailCode.textContent = `No.${String(pref.id).padStart(2, "0")}`;
      dom.detailPrefName.textContent = pref.name;
      dom.detailPrefReading.textContent = pref.reading;
      dom.detailIntro.textContent = pref.intro;

      // Panoramic watercolor spotlight when this prefecture has bespoke artwork
      const prefVisuals = typeof PREF_VISUALS !== "undefined" ? PREF_VISUALS : {};
      const visual = prefVisuals[pref.id] || prefVisuals[String(pref.id)];
      if (dom.detailVisualWrap && dom.detailVisualImg && dom.detailVisualCaption) {
        if (visual) {
          dom.detailVisualImg.src = visual.image;
          dom.detailVisualImg.alt = `${visual.caption}の水彩画イラスト`;
          dom.detailVisualCaption.textContent = visual.caption;
          dom.detailVisualBtn.dataset.spotTitle = visual.spotTitle || "";
          dom.detailVisualWrap.hidden = false;
        } else {
          dom.detailVisualWrap.hidden = true;
        }
      }

      if (dom.countSpots) dom.countSpots.textContent = `${pref.items.spots.length}件`;
      dom.countDialects.textContent = `${pref.items.dialects.length}件`;
      dom.countFoods.textContent = `${pref.items.foods.length}件`;
      dom.countSouvenirs.textContent = `${pref.items.souvenirs.length}件`;

      updateBookmarkUI();
      renderTabs(false);
      renderSpotTagFilters();
      renderItemList();
    }

    function renderTabs(moveFocus) {
      for (const tab of dom.categoryTabs) {
        const isActive = tab.dataset.category === state.activeCategory;
        tab.setAttribute("aria-selected", String(isActive));
        tab.tabIndex = isActive ? 0 : -1;
        if (isActive) {
          dom.itemsPanel.setAttribute("aria-labelledby", tab.id);
          if (moveFocus) tab.focus();
        }
      }
    }

    function renderSpotTagFilters() {
      if (!dom.spotTagFilters) return;
      if (state.activeCategory !== "spots") {
        dom.spotTagFilters.hidden = true;
        dom.spotTagFilters.innerHTML = "";
        return;
      }

      const pref = prefsById.get(state.selectedPrefId);
      if (!pref || !pref.items.spots.length) {
        dom.spotTagFilters.hidden = true;
        return;
      }

      const presentTags = [];
      for (const item of pref.items.spots) {
        if (item.tag && !presentTags.includes(item.tag)) {
          presentTags.push(item.tag);
        }
      }

      if (presentTags.length <= 1) {
        dom.spotTagFilters.hidden = true;
        return;
      }

      dom.spotTagFilters.innerHTML = "";
      const tags = ["すべて", ...presentTags];
      for (const tag of tags) {
        const btn = document.createElement("button");
        btn.type = "button";
        const isActive = state.activeSpotTag === tag;
        btn.className = "spot-filter-chip" + (isActive ? " is-active" : "");
        btn.setAttribute("aria-pressed", String(isActive));
        btn.textContent = tag;
        btn.addEventListener("click", () => {
          state.activeSpotTag = tag;
          state.expanded = false;
          state.pinnedItemKey = null;
          renderSpotTagFilters();
          renderItemList();
        });
        dom.spotTagFilters.appendChild(btn);
      }
      dom.spotTagFilters.hidden = false;
    }

    function renderItemList() {
      const pref = prefsById.get(state.selectedPrefId);
      if (!pref) return;

      const rawItems = pref.items[state.activeCategory] || [];
      let ordered = rawItems.slice();

      if (state.activeCategory === "spots" && state.activeSpotTag !== "すべて") {
        ordered = ordered.filter((it) => it.tag === state.activeSpotTag);
      }

      // Float search-selected or gallery-selected item to the very top
      if (state.pinnedItemKey) {
        const idx = ordered.findIndex((it) => it.key === state.pinnedItemKey);
        if (idx > 0) {
          const [picked] = ordered.splice(idx, 1);
          ordered.unshift(picked);
        }
      }

      const visibleCount = state.expanded ? ordered.length : Math.min(INITIAL_VISIBLE, ordered.length);
      const visibleItems = ordered.slice(0, visibleCount);
      const remaining = ordered.length - INITIAL_VISIBLE;

      dom.itemList.innerHTML = "";
      const meta = CATEGORY_META[state.activeCategory];

      for (const item of visibleItems) {
        const isPicked = Boolean(state.pinnedItemKey && item.key === state.pinnedItemKey);
        const li = document.createElement("li");
        li.className = "item-card" + (isPicked ? " is-highlighted" : "");

        const top = document.createElement("div");
        top.className = "item-card-top";

        const headingWrap = document.createElement("div");
        headingWrap.className = "item-heading-wrap";

        const h4 = document.createElement("h4");
        h4.className = "item-heading";
        h4.textContent = item.title;
        headingWrap.appendChild(h4);

        if (isPicked) {
          const badge = document.createElement("span");
          badge.className = "item-picked-tag";
          badge.textContent = "ピックアップ";
          headingWrap.appendChild(badge);
        } else if (item.isLead) {
          const badge = document.createElement("span");
          badge.className = "item-lead-tag";
          badge.textContent = "代表";
          headingWrap.appendChild(badge);
        }

        top.appendChild(headingWrap);

        if (state.activeCategory === "spots" && item.tag) {
          const tagSpan = document.createElement("span");
          const tagCls = SPOT_TAG_CLASS[item.tag] || "tag-culture";
          tagSpan.className = `spot-tag-badge ${tagCls}`;
          tagSpan.textContent = item.tag;
          top.appendChild(tagSpan);
        }

        li.appendChild(top);

        if (item.sub) {
          const sub = document.createElement("div");
          sub.className = "item-sub";
          sub.textContent = meta.subPrefix ? `${meta.subPrefix}${item.sub}` : item.sub;
          li.appendChild(sub);
        }

        const desc = document.createElement("p");
        desc.className = "item-desc";
        desc.textContent = item.desc;
        li.appendChild(desc);

        const showMapLink = state.activeCategory === "spots";
        if (item.url || item.aliases.length > 0 || showMapLink) {
          const footer = document.createElement("div");
          footer.className = "item-footer";

          if (item.aliases.length > 0) {
            const aliasEl = document.createElement("span");
            aliasEl.className = "item-aliases";
            aliasEl.textContent = `別名・表記：${item.aliases.join("・")}`;
            footer.appendChild(aliasEl);
          }

          if (showMapLink) {
            const mapLink = document.createElement("a");
            mapLink.className = "item-source-link item-map-link";
            mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${pref.name} ${item.title}`
            )}`;
            mapLink.target = "_blank";
            mapLink.rel = "noopener noreferrer";
            mapLink.textContent = "Googleマップ ↗";
            mapLink.setAttribute("aria-label", `${item.title}の場所をGoogleマップで開く`);
            footer.appendChild(mapLink);
          }

          if (item.url) {
            const link = document.createElement("a");
            link.className = "item-source-link";
            link.href = item.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "出典 ↗";
            link.setAttribute("aria-label", `${item.title}の出典を新しいタブで開く`);
            footer.appendChild(link);
          }

          li.appendChild(footer);
        }

        dom.itemList.appendChild(li);
      }

      if (remaining > 0) {
        dom.expandWrap.hidden = false;
        dom.expandBtn.textContent = state.expanded
          ? "最初の4件に戻す"
          : `残り${remaining}件を表示`;
        dom.expandBtn.setAttribute("aria-expanded", String(state.expanded));
      } else {
        dom.expandWrap.hidden = true;
      }
    }

    // ==================== Featured 8-Region Watercolor Gallery ====================
    function renderFeaturedGallery() {
      if (!dom.featuredGallery || typeof FEATURED_SPOTS === "undefined") return;
      dom.featuredGallery.innerHTML = "";

      for (const spot of FEATURED_SPOTS) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "featured-card";
        card.setAttribute(
          "aria-label",
          `${spot.prefName}の${spot.displayTitle}を地図と図鑑でひらく`
        );

        const media = document.createElement("div");
        media.className = "featured-media";

        const img = document.createElement("img");
        img.className = "featured-img";
        img.src = spot.image;
        img.alt = spot.alt;
        img.width = 960;
        img.height = 640;
        img.loading = "lazy";
        img.decoding = "async";
        media.appendChild(img);

        const seasonPill = document.createElement("span");
        seasonPill.className = "featured-season-pill";
        seasonPill.textContent = spot.season;
        media.appendChild(seasonPill);

        card.appendChild(media);

        const body = document.createElement("div");
        body.className = "featured-body";

        const metaRow = document.createElement("div");
        metaRow.className = "featured-meta";

        const dot = document.createElement("span");
        dot.className = "region-dot";
        dot.style.backgroundColor = REGION_COLOR_MAP[spot.region] || "#f3c1cc";
        metaRow.appendChild(dot);

        const loc = document.createElement("span");
        loc.className = "featured-loc";
        loc.textContent =
          spot.region === spot.prefName ? spot.prefName : `${spot.region}・${spot.prefName}`;
        metaRow.appendChild(loc);

        const tag = document.createElement("span");
        tag.className = `spot-tag-badge ${SPOT_TAG_CLASS[spot.tag] || "tag-culture"}`;
        tag.textContent = spot.tag;
        metaRow.appendChild(tag);

        body.appendChild(metaRow);

        const title = document.createElement("h3");
        title.className = "featured-title";
        title.textContent = spot.displayTitle;
        body.appendChild(title);

        const desc = document.createElement("p");
        desc.className = "featured-desc";
        desc.textContent = spot.summary;
        body.appendChild(desc);

        const cta = document.createElement("span");
        cta.className = "featured-cta";
        cta.setAttribute("aria-hidden", "true");
        cta.textContent = "地図でひらく →";
        body.appendChild(cta);

        card.appendChild(body);

        card.addEventListener("click", () => {
          jumpToSpot(spot.prefId, spot.spotTitle, { scrollToAtlas: true });
        });

        dom.featuredGallery.appendChild(card);
      }
    }

    // ==================== Curated Nationwide Themed Journeys ====================
    function renderJourneys() {
      if (!dom.journeyTabs || !dom.journeyGrid || typeof THEMED_JOURNEYS === "undefined") return;

      dom.journeyTabs.innerHTML = "";
      THEMED_JOURNEYS.forEach((journey, idx) => {
        const isActive = journey.id === state.activeJourneyId;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "journey-tab" + (isActive ? " is-active" : "");
        btn.role = "tab";
        btn.id = `journey-tab-${journey.id}`;
        btn.setAttribute("aria-selected", String(isActive));
        btn.tabIndex = isActive ? 0 : -1;
        btn.textContent = journey.label;

        btn.addEventListener("click", () => {
          state.activeJourneyId = journey.id;
          renderJourneys();
        });

        btn.addEventListener("keydown", (ev) => {
          let nextIdx = -1;
          if (ev.key === "ArrowRight") nextIdx = (idx + 1) % THEMED_JOURNEYS.length;
          else if (ev.key === "ArrowLeft")
            nextIdx = (idx - 1 + THEMED_JOURNEYS.length) % THEMED_JOURNEYS.length;
          if (nextIdx >= 0) {
            ev.preventDefault();
            state.activeJourneyId = THEMED_JOURNEYS[nextIdx].id;
            renderJourneys();
            const nextEl = document.getElementById(`journey-tab-${THEMED_JOURNEYS[nextIdx].id}`);
            if (nextEl) nextEl.focus();
          }
        });

        dom.journeyTabs.appendChild(btn);
      });

      const current =
        THEMED_JOURNEYS.find((j) => j.id === state.activeJourneyId) || THEMED_JOURNEYS[0];
      if (!current) return;

      if (dom.journeyLead) dom.journeyLead.textContent = current.lead;
      dom.journeyGrid.setAttribute("aria-labelledby", `journey-tab-${current.id}`);
      dom.journeyGrid.innerHTML = "";

      for (const [prefId, spotTitle] of current.stops) {
        const pref = prefsById.get(prefId);
        if (!pref) continue;
        const spot = pref.items.spots.find((s) => s.title === spotTitle);
        if (!spot) continue;

        const card = document.createElement("button");
        card.type = "button";
        card.className = "journey-card";
        card.setAttribute("aria-label", `${pref.name}の${spot.title}を地図でひらく`);

        const top = document.createElement("div");
        top.className = "journey-card-top";

        const prefBadge = document.createElement("span");
        prefBadge.className = "journey-pref-badge";
        const dot = document.createElement("span");
        dot.className = "region-dot";
        dot.style.backgroundColor = REGION_COLOR_MAP[pref.region] || "#f3c1cc";
        prefBadge.appendChild(dot);
        prefBadge.appendChild(document.createTextNode(`${pref.name}`));
        top.appendChild(prefBadge);

        if (spot.tag) {
          const tagSpan = document.createElement("span");
          tagSpan.className = `spot-tag-badge ${SPOT_TAG_CLASS[spot.tag] || "tag-culture"}`;
          tagSpan.textContent = spot.tag;
          top.appendChild(tagSpan);
        }

        card.appendChild(top);

        const title = document.createElement("h3");
        title.className = "journey-card-title";
        title.textContent = spot.title;
        card.appendChild(title);

        if (spot.sub) {
          const sub = document.createElement("div");
          sub.className = "journey-card-sub";
          sub.textContent = spot.sub;
          card.appendChild(sub);
        }

        const desc = document.createElement("p");
        desc.className = "journey-card-desc";
        desc.textContent = spot.desc;
        card.appendChild(desc);

        const cta = document.createElement("span");
        cta.className = "journey-card-cta";
        cta.setAttribute("aria-hidden", "true");
        cta.textContent = "地図で見る →";
        card.appendChild(cta);

        card.addEventListener("click", () => {
          jumpToSpot(pref.id, spot.title, { scrollToAtlas: true });
        });

        dom.journeyGrid.appendChild(card);
      }
    }

    // Tab clicks & Left/Right arrow key navigation
    for (const tab of dom.categoryTabs) {
      tab.addEventListener("click", () => setCategory(tab.dataset.category, false));
      tab.addEventListener("keydown", (ev) => {
        const curIdx = CATEGORY_ORDER.indexOf(tab.dataset.category);
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          setCategory(CATEGORY_ORDER[(curIdx + 1) % CATEGORY_ORDER.length], true);
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          setCategory(CATEGORY_ORDER[(curIdx - 1 + CATEGORY_ORDER.length) % CATEGORY_ORDER.length], true);
        } else if (ev.key === "Home") {
          ev.preventDefault();
          setCategory(CATEGORY_ORDER[0], true);
        } else if (ev.key === "End") {
          ev.preventDefault();
          setCategory(CATEGORY_ORDER[CATEGORY_ORDER.length - 1], true);
        }
      });
    }

    dom.expandBtn.addEventListener("click", () => {
      state.expanded = !state.expanded;
      renderItemList();
    });

    dom.prefSelect.addEventListener("change", () => {
      selectPrefecture(Number(dom.prefSelect.value), { scrollOnMobile: true });
    });

    if (dom.heroRandomBtn) {
      dom.heroRandomBtn.addEventListener("click", () => {
        pickRandomPrefecture({ scrollToAtlas: true });
      });
    }

    if (dom.mapRandomBtn) {
      dom.mapRandomBtn.addEventListener("click", () => {
        pickRandomPrefecture({ scrollToAtlas: false });
      });
    }

    if (dom.heroFujiBtn) {
      dom.heroFujiBtn.addEventListener("click", () => {
        jumpToSpot(19, "富士山・新倉山浅間公園（忠霊塔）", { scrollToAtlas: true });
      });
    }

    if (dom.detailVisualBtn) {
      dom.detailVisualBtn.addEventListener("click", () => {
        const spotTitle = dom.detailVisualBtn.dataset.spotTitle;
        if (spotTitle) {
          jumpToSpot(state.selectedPrefId, spotTitle, { scrollToAtlas: false });
        } else {
          setCategory("spots", false);
        }
      });
    }

    // ==================== Search UI ====================
    function closeSearchDropdown() {
      dom.searchResults.hidden = true;
      dom.searchInput.setAttribute("aria-expanded", "false");
      state.searchActiveIndex = -1;
    }

    function renderSearchResults() {
      const q = dom.searchInput.value.trim();
      dom.searchClearBtn.hidden = q.length === 0;
      if (!q) {
        closeSearchDropdown();
        return;
      }

      const results = runSearch(q, searchIndex);
      state.searchResults = results;
      state.searchActiveIndex = -1;
      dom.searchResults.innerHTML = "";

      if (results.length === 0) {
        const empty = document.createElement("div");
        empty.className = "search-empty";
        empty.textContent = `「${q}」に一致する地域・項目は見つかりませんでした。`;
        dom.searchResults.appendChild(empty);
      } else {
        const metaBar = document.createElement("div");
        metaBar.className = "search-meta-bar";
        metaBar.textContent =
          results.length >= MAX_SEARCH_RESULTS
            ? `上位 ${MAX_SEARCH_RESULTS} 件を表示`
            : `${results.length} 件見つかりました`;
        dom.searchResults.appendChild(metaBar);

        results.forEach((entry, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "search-option";
          btn.role = "option";
          btn.id = `search-opt-${idx}`;
          btn.setAttribute("aria-selected", "false");

          const top = document.createElement("div");
          top.className = "search-option-top";

          const badge = document.createElement("span");
          badge.className = `search-badge type-${entry.type}`;
          badge.textContent =
            entry.type === "pref" ? "都道府県" : CATEGORY_META[entry.type].label;
          top.appendChild(badge);

          const title = document.createElement("span");
          title.className = "search-option-title";
          title.textContent = entry.title;
          top.appendChild(title);

          if (entry.type !== "pref") {
            const prefSpan = document.createElement("span");
            prefSpan.className = "search-option-pref";
            prefSpan.textContent = entry.prefName;
            top.appendChild(prefSpan);
          }

          btn.appendChild(top);

          const sub = document.createElement("div");
          sub.className = "search-option-sub";
          sub.textContent = entry.sub || entry.desc || "";
          btn.appendChild(sub);

          btn.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            chooseSearchResult(entry);
          });

          dom.searchResults.appendChild(btn);
        });
      }

      dom.searchResults.hidden = false;
      dom.searchInput.setAttribute("aria-expanded", "true");
    }

    function chooseSearchResult(entry) {
      closeSearchDropdown();
      if (entry.type === "pref") {
        selectPrefecture(entry.prefId, { scrollOnMobile: true });
      } else {
        selectPrefecture(entry.prefId, {
          category: entry.type,
          pinnedItemKey: entry.itemKey,
          scrollOnMobile: true
        });
      }
      // On desktop too, ensure atlas is visible if user searched from above or below
      if (window.innerWidth > 760) {
        const rect = dom.detailPanel.getBoundingClientRect();
        if (rect.top > window.innerHeight * 0.55 || rect.bottom < 140) {
          document.getElementById("atlas-main").scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }

    function updateSearchHighlight() {
      const options = dom.searchResults.querySelectorAll(".search-option");
      options.forEach((el, idx) => {
        const active = idx === state.searchActiveIndex;
        el.setAttribute("aria-selected", String(active));
        if (active) el.scrollIntoView({ block: "nearest" });
      });
    }

    dom.searchInput.addEventListener("input", renderSearchResults);
    dom.searchInput.addEventListener("focus", () => {
      if (dom.searchInput.value.trim()) renderSearchResults();
    });

    dom.searchInput.addEventListener("keydown", (ev) => {
      if (dom.searchResults.hidden) return;
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (state.searchResults.length) {
          state.searchActiveIndex = (state.searchActiveIndex + 1) % state.searchResults.length;
          updateSearchHighlight();
        }
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (state.searchResults.length) {
          state.searchActiveIndex =
            (state.searchActiveIndex - 1 + state.searchResults.length) % state.searchResults.length;
          updateSearchHighlight();
        }
      } else if (ev.key === "Enter") {
        if (state.searchResults.length) {
          ev.preventDefault();
          const idx = state.searchActiveIndex >= 0 ? state.searchActiveIndex : 0;
          chooseSearchResult(state.searchResults[idx]);
        }
      } else if (ev.key === "Escape") {
        closeSearchDropdown();
      }
    });

    dom.searchClearBtn.addEventListener("click", () => {
      dom.searchInput.value = "";
      dom.searchClearBtn.hidden = true;
      closeSearchDropdown();
      dom.searchInput.focus();
    });

    document.addEventListener("click", (ev) => {
      if (!ev.target.closest(".header-search-wrap")) {
        closeSearchDropdown();
      }
    });

    // ==================== Bookmarks & Saved Dialog ====================
    function updateBookmarkUI() {
      const isSaved = savedStore.has(state.selectedPrefId);
      dom.bookmarkBtn.setAttribute("aria-pressed", String(isSaved));
      dom.bookmarkBtnLabel.textContent = isSaved ? "保存済み" : "保存";
      dom.bookmarkBtn.setAttribute(
        "aria-label",
        isSaved ? "この地域の保存を解除" : "この地域を保存"
      );

      const allSaved = savedStore.getAll();
      dom.savedCountBadge.textContent = String(allSaved.length);
      dom.savedCountBadge.hidden = allSaved.length === 0;
    }

    function renderSavedDialog() {
      const ids = savedStore.getAll();
      dom.storageFallbackNote.hidden = !savedStore.isMemoryOnly();
      dom.clearSavedBtn.hidden = ids.length === 0;
      dom.savedListWrap.innerHTML = "";

      if (ids.length === 0) {
        const p = document.createElement("p");
        p.className = "saved-empty";
        p.textContent = "保存した地域はまだありません。都道府県詳細の「保存」ボタンで追加できます。";
        dom.savedListWrap.appendChild(p);
        return;
      }

      const ul = document.createElement("ul");
      ul.className = "saved-list";

      for (const id of ids) {
        const pref = prefsById.get(id);
        if (!pref) continue;

        const li = document.createElement("li");
        li.className = "saved-row";

        const jumpBtn = document.createElement("button");
        jumpBtn.type = "button";
        jumpBtn.className = "saved-jump-btn";

        const regDot = document.createElement("span");
        regDot.className = "region-dot";
        regDot.style.backgroundColor = REGION_COLOR_MAP[pref.region] || "#f3c1cc";
        jumpBtn.appendChild(regDot);

        const label = document.createElement("span");
        label.className = "saved-pref-label";
        label.textContent = pref.name;
        jumpBtn.appendChild(label);

        const meta = document.createElement("span");
        meta.className = "saved-pref-meta";
        meta.textContent = `${pref.region}・名所${pref.items.spots.length} / 方言${pref.items.dialects.length} / 料理${pref.items.foods.length} / 土産${pref.items.souvenirs.length}`;
        jumpBtn.appendChild(meta);

        jumpBtn.addEventListener("click", () => {
          closeSavedDialog();
          selectPrefecture(pref.id, { scrollToAtlas: true });
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "saved-remove-btn";
        delBtn.setAttribute("aria-label", `${pref.name}の保存を解除`);
        delBtn.textContent = "×";
        delBtn.addEventListener("click", () => {
          savedStore.remove(pref.id);
          updateBookmarkUI();
          renderSavedDialog();
        });

        li.appendChild(jumpBtn);
        li.appendChild(delBtn);
        ul.appendChild(li);
      }

      dom.savedListWrap.appendChild(ul);
    }

    function openSavedDialog() {
      renderSavedDialog();
      if (typeof dom.savedDialog.showModal === "function") {
        dom.savedDialog.showModal();
      } else {
        dom.savedDialog.setAttribute("open", "");
      }
    }

    function closeSavedDialog() {
      if (typeof dom.savedDialog.close === "function") {
        dom.savedDialog.close();
      } else {
        dom.savedDialog.removeAttribute("open");
      }
    }

    dom.bookmarkBtn.addEventListener("click", () => {
      savedStore.toggle(state.selectedPrefId);
      updateBookmarkUI();
    });

    dom.openSavedBtn.addEventListener("click", openSavedDialog);
    dom.closeSavedBtn.addEventListener("click", closeSavedDialog);
    dom.closeSavedFooterBtn.addEventListener("click", closeSavedDialog);
    dom.clearSavedBtn.addEventListener("click", () => {
      savedStore.clear();
      updateBookmarkUI();
      renderSavedDialog();
    });
    dom.savedDialog.addEventListener("click", (ev) => {
      if (ev.target === dom.savedDialog) closeSavedDialog();
    });
    dom.savedDialog.addEventListener("close", () => {
      showPendingAdIfAny();
    });

    // ==================== HisatorNotebook Ad & Ad-Free License ====================
    const licenseApi = window.hisatorLicense || null;
    const OVERLAY_DIALOGS = {
      ad: dom.adDialog,
      adfree: dom.adFreeDialog
    };
    let activeOverlayName = null;
    let overlayOpener = null;
    let currentAdIsPreview = false;
    let pendingAdPopup = false;

    function formatDateTime(unixMs) {
      const d = new Date(unixMs);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${y}/${m}/${day} ${hh}:${mm}`;
    }

    function focusElement(el) {
      if (el && typeof el.focus === "function") {
        el.focus();
      }
    }

    function isSavedDialogOpen() {
      return Boolean(dom.savedDialog && dom.savedDialog.open);
    }

    function getLicenseStatus() {
      if (licenseApi && typeof licenseApi.getStatus === "function") {
        return licenseApi.getStatus();
      }
      return { plan: "free", isAdFree: false, uid: null, verifiedAt: null, reason: null };
    }

    function applyLicenseUi() {
      const lic = getLicenseStatus();
      const adFree = Boolean(lic.isAdFree);

      if (dom.headerAdBtn) {
        dom.headerAdBtn.hidden = adFree;
      }
      if (dom.footerLicenseBtn) {
        dom.footerLicenseBtn.textContent = adFree
          ? `Hisator ${lic.plan.toUpperCase()}（広告非表示）`
          : "広告非表示";
      }

      if (adFree && activeOverlayName === "ad") {
        pendingAdPopup = false;
        closeOverlayDialog({ restoreFocus: true });
      }
      if (activeOverlayName === "adfree") {
        renderAdFreeDialog();
      }
    }

    function renderAdFreeDialog() {
      const body = dom.adFreeDialogBody;
      if (!body) return;
      body.innerHTML = "";

      const lic = getLicenseStatus();
      const statusBox = document.createElement("div");
      statusBox.className = "license-status-card" + (lic.isAdFree ? " is-pro" : "");

      const head = document.createElement("div");
      head.className = "license-status-head";

      const planBadge = document.createElement("span");
      planBadge.className = "license-plan-badge";
      planBadge.id = "license-plan-badge";
      planBadge.textContent = lic.isAdFree
        ? `✓ HisatorNotebook ${lic.plan.toUpperCase()} で広告非表示中`
        : "広告あり";
      head.appendChild(planBadge);

      if (lic.uid) {
        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "ad-btn ad-btn-danger ad-btn-sm";
        clearBtn.id = "license-clear-btn";
        clearBtn.textContent = "登録を解除";
        clearBtn.addEventListener("click", () => {
          if (licenseApi) licenseApi.clearUid();
        });
        head.appendChild(clearBtn);
      }

      const desc = document.createElement("p");
      desc.className = "license-status-desc";
      if (lic.isAdFree) {
        desc.textContent = `HisatorNotebook ${lic.plan.toUpperCase()} の利用者 ID で広告を非表示にしています。ヘッダーの広告ボタンと画面中央の広告は表示されません。`;
      } else if (lic.reason === "lapsed") {
        desc.textContent = "登録した利用者 ID をログイン済みのアカウントとして確認できなくなったため、広告表示に戻りました。";
      } else if (lic.reason === "unverified") {
        desc.textContent = "しばらく利用者 ID を確認できていないため、広告表示に戻っています。インターネットに接続すると自動で再確認します。";
      } else {
        desc.textContent = "HisatorNotebook に Google アカウントでログインしている方は、Free プランでも利用者 ID (UID) を入力すると広告が非表示になります。";
      }

      statusBox.appendChild(head);
      statusBox.appendChild(desc);

      const metaList = document.createElement("ul");
      metaList.className = "license-meta-list";
      if (lic.uid) {
        const liUid = document.createElement("li");
        liUid.textContent = `登録中の利用者 ID：${lic.uid}`;
        metaList.appendChild(liUid);
      }
      if (lic.isAdFree && lic.verifiedAt) {
        const liChecked = document.createElement("li");
        liChecked.textContent = `最終確認：${formatDateTime(lic.verifiedAt)}`;
        metaList.appendChild(liChecked);
      }
      if (!lic.isAdFree && licenseApi) {
        const nextAt = licenseApi.getNextAdAt();
        if (nextAt) {
          const mins = Math.max(0, Math.ceil((nextAt - Date.now()) / 60000));
          const liNext = document.createElement("li");
          liNext.id = "license-next-ad-info";
          liNext.textContent =
            mins === 0
              ? "次回の広告：間もなく画面中央に表示されます（30分に1回）"
              : `次回の広告まで：約 ${mins} 分（30分に1回、画面中央に表示）`;
          metaList.appendChild(liNext);
        }
      }
      if (metaList.children.length > 0) statusBox.appendChild(metaList);

      if (!lic.isAdFree && licenseApi) {
        const previewWrap = document.createElement("div");
        previewWrap.className = "adfree-preview-wrap";
        const previewBtn = document.createElement("button");
        previewBtn.type = "button";
        previewBtn.className = "ad-btn ad-btn-secondary ad-btn-sm";
        previewBtn.id = "ad-preview-btn";
        previewBtn.textContent = "画面中央の広告をプレビュー";
        previewBtn.addEventListener("click", () => {
          licenseApi.triggerAdPreview();
        });
        previewWrap.appendChild(previewBtn);
        statusBox.appendChild(previewWrap);
      }

      body.appendChild(statusBox);

      const feedbackP = document.createElement("p");
      feedbackP.className = "adfree-message";
      feedbackP.setAttribute("role", "alert");
      feedbackP.hidden = true;

      function setMessage(kind, text) {
        feedbackP.className = "adfree-message " + (kind === "error" ? "is-error" : "is-success");
        feedbackP.textContent = text;
        feedbackP.hidden = false;
      }

      if (!lic.isAdFree) {
        const form = document.createElement("form");
        form.className = "adfree-form";
        form.noValidate = true;

        const uidField = document.createElement("div");
        uidField.className = "adfree-field";

        const uidLabel = document.createElement("label");
        uidLabel.className = "adfree-label";
        uidLabel.htmlFor = "adfree-uid-input";
        uidLabel.textContent = "HisatorNotebook の利用者 ID (UID)";

        const uidInput = document.createElement("input");
        uidInput.id = "adfree-uid-input";
        uidInput.className = "adfree-input";
        uidInput.type = "text";
        uidInput.maxLength = 160;
        uidInput.autocomplete = "off";
        uidInput.spellcheck = false;
        uidInput.setAttribute("autocapitalize", "off");
        uidInput.placeholder = "利用者 ID を貼り付け";
        if (lic.uid) uidInput.value = lic.uid;

        const uidHint = document.createElement("span");
        uidHint.className = "adfree-hint";
        uidHint.textContent =
          "HisatorNotebook の設定 →「Google アカウント」にある「利用者 ID (UID)」をコピーして貼り付けてください。";

        uidField.appendChild(uidLabel);
        uidField.appendChild(uidInput);
        uidField.appendChild(uidHint);

        const verifyBtn = document.createElement("button");
        verifyBtn.type = "submit";
        verifyBtn.className = "ad-btn ad-btn-primary";
        verifyBtn.id = "adfree-verify-btn";
        verifyBtn.textContent = "確認して広告を非表示にする";

        form.appendChild(uidField);
        form.appendChild(feedbackP);
        form.appendChild(verifyBtn);

        const errorMessages = {
          empty: "利用者 ID (UID) を入力してください。",
          format: "利用者 ID の形式が正しくありません。HisatorNotebook からコピーした ID をそのまま貼り付けてください。",
          "not-pro": "この利用者 ID はログイン済みのアカウントではありません。HisatorNotebook の設定 →「Google アカウント」でログインしてから、そこに表示される利用者 ID を入力してください。",
          "rate-limit": "確認の回数が多すぎます。1分ほど待ってから再度お試しください。",
          storage: "ブラウザの保存領域が利用できないため、登録できません。",
          network: "確認できませんでした。インターネット接続を確認して、しばらくしてから再度お試しください。"
        };

        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          feedbackP.hidden = true;
          if (!licenseApi) {
            setMessage("error", errorMessages.network);
            return;
          }
          verifyBtn.disabled = true;
          verifyBtn.textContent = "確認中...";
          const res = await licenseApi.applyUid(uidInput.value);
          verifyBtn.disabled = false;
          verifyBtn.textContent = "確認して広告を非表示にする";
          if (!res.ok) {
            setMessage("error", errorMessages[res.reason] || errorMessages.network);
            return;
          }
          if (activeOverlayName === "adfree") {
            const successText = `HisatorNotebook ${res.status.plan.toUpperCase()} を確認しました！広告を非表示にしました。`;
            const afterMsg = body.querySelector(".adfree-message");
            if (afterMsg) {
              afterMsg.className = "adfree-message is-success";
              afterMsg.textContent = successText;
              afterMsg.hidden = false;
            } else {
              body.appendChild(feedbackP);
              setMessage("success", successText);
            }
          }
        });

        body.appendChild(form);
      } else {
        body.appendChild(feedbackP);
      }
    }

    function openOverlayDialog(name, openerEl) {
      const overlay = OVERLAY_DIALOGS[name];
      if (!overlay) return;

      closeSearchDropdown();

      let inheritedOpener = null;
      if (activeOverlayName && activeOverlayName !== name) {
        const prevName = activeOverlayName;
        const prevOverlay = OVERLAY_DIALOGS[prevName];
        if (prevOverlay) {
          if (openerEl && prevOverlay.contains(openerEl) && overlayOpener) {
            inheritedOpener = overlayOpener;
          }
          prevOverlay.hidden = true;
        }
        if (prevName === "ad") {
          const wasPreview = currentAdIsPreview;
          currentAdIsPreview = false;
          if (!wasPreview && licenseApi) {
            licenseApi.recordAdDismissed();
          }
        }
      }

      activeOverlayName = name;
      overlayOpener = inheritedOpener || openerEl || document.activeElement;

      if (name === "adfree") {
        renderAdFreeDialog();
      }

      overlay.hidden = false;
      const titleEl = overlay.querySelector(".modal-title");
      focusElement(titleEl || overlay.querySelector("[data-dialog-close]"));
    }

    function closeOverlayDialog(options) {
      const opts = options || {};
      const restoreFocus = opts.restoreFocus !== false;
      if (!activeOverlayName) return;

      const closingName = activeOverlayName;
      const overlay = OVERLAY_DIALOGS[closingName];
      if (overlay) overlay.hidden = true;

      const opener = overlayOpener;
      activeOverlayName = null;
      overlayOpener = null;

      if (closingName === "ad") {
        const wasPreview = currentAdIsPreview;
        currentAdIsPreview = false;
        if (!wasPreview && licenseApi) {
          licenseApi.recordAdDismissed();
        }
      }

      if (restoreFocus && opener && document.contains(opener) && opener.offsetParent !== null) {
        focusElement(opener);
      }

      if (closingName !== "ad" && pendingAdPopup && !opts.suppressPendingAd && !isSavedDialogOpen()) {
        pendingAdPopup = false;
        if (!getLicenseStatus().isAdFree) {
          showAdPopupDialog({ preview: false });
        }
      }
    }

    // options.preview: preview from ad-free dialog (doesn't count as shown)
    // options.manual: opened from the header ad button (counts as shown; next ad 30 min later)
    function showAdPopupDialog(options) {
      const preview = Boolean(options && options.preview);
      const manual = Boolean(options && options.manual);
      if (!preview && !manual && getLicenseStatus().isAdFree) return;

      if (isSavedDialogOpen()) {
        if (preview || manual) {
          closeSavedDialog();
        } else {
          pendingAdPopup = true;
          return;
        }
      }

      if (activeOverlayName && activeOverlayName !== "ad") {
        if (preview || manual) {
          closeOverlayDialog({ restoreFocus: false, suppressPendingAd: true });
        } else {
          pendingAdPopup = true;
          return;
        }
      }

      if (activeOverlayName === "ad") return;

      currentAdIsPreview = preview;
      if (dom.adPopupDismissBtn) {
        dom.adPopupDismissBtn.textContent = preview ? "閉じる（プレビュー）" : "閉じる（次は30分後）";
      }
      openOverlayDialog("ad", (options && options.openerEl) || document.activeElement);
      // The 30-minute schedule counts from the moment the ad is actually on screen
      if (!preview && licenseApi && typeof licenseApi.recordAdShown === "function") {
        licenseApi.recordAdShown();
      }
    }

    function showPendingAdIfAny() {
      if (!pendingAdPopup || activeOverlayName || isSavedDialogOpen()) return;
      pendingAdPopup = false;
      if (!getLicenseStatus().isAdFree) {
        window.setTimeout(() => {
          showAdPopupDialog({ preview: false });
        }, 0);
      }
    }

    if (dom.headerAdBtn) {
      dom.headerAdBtn.addEventListener("click", () => {
        showAdPopupDialog({ manual: true, openerEl: dom.headerAdBtn });
      });
    }

    document.querySelectorAll("[data-open-license]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openOverlayDialog("adfree", btn);
      });
    });

    if (dom.adPopupLicenseBtn) {
      dom.adPopupLicenseBtn.addEventListener("click", () => {
        closeOverlayDialog({ restoreFocus: false, suppressPendingAd: true });
        openOverlayDialog("adfree", dom.footerLicenseBtn || dom.headerAdBtn);
      });
    }

    Object.values(OVERLAY_DIALOGS).forEach((overlay) => {
      if (!overlay) return;
      // Close only on a genuine backdrop click (not a text-selection drag released over the overlay)
      let pressStartedOnOverlay = false;
      overlay.addEventListener("pointerdown", (ev) => {
        pressStartedOnOverlay = ev.target === overlay;
      });
      overlay.addEventListener("click", (ev) => {
        const startedOnOverlay = pressStartedOnOverlay;
        pressStartedOnOverlay = false;
        if (ev.target === overlay && startedOnOverlay) {
          closeOverlayDialog({ restoreFocus: true });
        }
      });

      overlay.querySelectorAll("[data-dialog-close]").forEach((closeBtn) => {
        closeBtn.addEventListener("click", () => {
          closeOverlayDialog({ restoreFocus: true });
        });
      });
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && activeOverlayName) {
        ev.preventDefault();
        closeOverlayDialog({ restoreFocus: true });
      }
    });

    if (licenseApi) {
      licenseApi.setAdTriggerHandler((opts) => {
        showAdPopupDialog(opts);
      });
      licenseApi.onChange(() => {
        applyLicenseUi();
      });
    }

    // ==================== Render Sources Footer ====================
    function renderSources() {
      const merged = [];
      const seenUrl = new Set();
      const lists = [
        typeof ATLAS_SOURCES !== "undefined" ? ATLAS_SOURCES : [],
        typeof SPOT_SOURCES !== "undefined" ? SPOT_SOURCES : [],
        typeof DIALECT_SOURCES !== "undefined" ? DIALECT_SOURCES : [],
        typeof FOOD_SOURCES !== "undefined" ? FOOD_SOURCES : [],
        typeof SOUVENIR_SOURCES !== "undefined" ? SOUVENIR_SOURCES : [],
        ATLAS_MAP.source ? [ATLAS_MAP.source] : []
      ];

      for (const srcList of lists) {
        for (const pair of srcList) {
          if (!Array.isArray(pair) || pair.length < 2) continue;
          const [label, url] = pair;
          if (!url || seenUrl.has(url)) continue;
          seenUrl.add(url);
          merged.push([label, url]);
        }
      }

      dom.sourcesList.innerHTML = "";
      for (const [label, url] of merged) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = label;
        li.appendChild(a);
        dom.sourcesList.appendChild(li);
      }

      dom.mapCreditText.textContent = ATLAS_MAP.credit || "";
    }

    // ==================== Initialize UI ====================
    renderFeaturedGallery();
    renderPrefSelect();
    renderRegionChips();
    renderMap();
    renderJourneys();
    renderSources();
    applyLicenseUi();
    applyTransform();
    selectPrefecture(DEFAULT_PREF_ID, { scrollOnMobile: false });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
