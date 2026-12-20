/**
 * LogStream 50K (Lite) — Vanilla JS Virtualized Log Inspector
 * Guarantees document.querySelectorAll('.log-row').length <= 60 at all times.
 */
(() => {
  const ROW_HEIGHT = 26;
  const MAX_POOL_SIZE = 60;
  const OVERSCAN = 5;
  const STREAM_RATE_PER_SEC = 25;

  // State
  const allLogs = window.LogGenerator.generateInitialLogs(50000);
  let filteredIndices = allLogs.map((_, i) => i);
  let matchPositions = []; // indices inside filteredIndices
  let activeMatchIdx = -1;

  let currentLevel = "ALL";
  let searchQuery = "";
  let isRegexMode = false;
  let compiledRegex = null;

  let isStreaming = true;
  let stickyBottom = true;
  let isProgrammaticScroll = false;
  let renderScheduled = false;

  // Error rate sparkline history (last 60 seconds)
  const errorHistory = new Array(60).fill(0);
  let errorsInCurrentTick = 0;

  // DOM References
  const viewport = document.getElementById("viewport");
  const spacer = document.getElementById("spacer");
  const poolContainer = document.getElementById("pool-container");
  const statTotal = document.getElementById("stat-total");
  const statFiltered = document.getElementById("stat-filtered");
  const statDom = document.getElementById("stat-dom");
  const statFps = document.getElementById("stat-fps");
  const searchInput = document.getElementById("search-input");
  const regexToggle = document.getElementById("regex-toggle");
  const regexError = document.getElementById("regex-error");
  const matchCountEl = document.getElementById("match-count");
  const prevMatchBtn = document.getElementById("prev-match");
  const nextMatchBtn = document.getElementById("next-match");
  const toggleStreamBtn = document.getElementById("toggle-stream");
  const jumpLatestBtn = document.getElementById("jump-latest");
  const sparkCanvas = document.getElementById("error-sparkline");
  const sparkCtx = sparkCanvas.getContext("2d");

  // Reusable Fixed Pool of EXACTLY MAX_POOL_SIZE (60) .log-row nodes
  const rowPool = [];
  const poolFragment = document.createDocumentFragment();
  for (let i = 0; i < MAX_POOL_SIZE; i++) {
    const row = document.createElement("div");
    row.className = "log-row";
    row.style.display = "none";

    const idEl = document.createElement("span");
    idEl.className = "col-id";
    const tsEl = document.createElement("span");
    tsEl.className = "col-ts";
    const lvlEl = document.createElement("span");
    lvlEl.className = "col-level";
    const svcEl = document.createElement("span");
    svcEl.className = "col-service";
    const msgEl = document.createElement("span");
    msgEl.className = "col-msg";

    row.append(idEl, tsEl, lvlEl, svcEl, msgEl);
    rowPool.push({ row, idEl, tsEl, lvlEl, svcEl, msgEl });
    poolFragment.appendChild(row);
  }
  poolContainer.appendChild(poolFragment);

  function getVisibleRange(scrollTop, viewportHeight, rowHeight, totalCount, overscan = OVERSCAN) {
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const visibleCount = Math.min(MAX_POOL_SIZE, Math.ceil(viewportHeight / rowHeight) + overscan * 2);
    const end = Math.min(totalCount, start + visibleCount);
    return { start, end, offsetY: start * rowHeight };
  }

  function escapeTextAndHighlight(targetEl, text) {
    if (!searchQuery || !compiledRegex) {
      targetEl.textContent = text;
      return;
    }
    const regex = new RegExp(compiledRegex.source, "gi");
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const mark = document.createElement("mark");
      mark.textContent = match[0];
      frag.appendChild(mark);
      lastIndex = regex.lastIndex;
      if (match[0].length === 0) regex.lastIndex++;
    }
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    targetEl.replaceChildren(frag);
  }

  function updateStats() {
    statTotal.textContent = allLogs.length.toLocaleString();
    statFiltered.textContent = filteredIndices.length.toLocaleString();
    statDom.textContent = `${rowPool.length} / ${MAX_POOL_SIZE}`;
    matchCountEl.textContent = matchPositions.length
      ? `${activeMatchIdx + 1} / ${matchPositions.length}`
      : "0 / 0";
    prevMatchBtn.disabled = matchPositions.length === 0;
    nextMatchBtn.disabled = matchPositions.length === 0;
  }

  function render() {
    renderScheduled = false;
    const totalCount = filteredIndices.length;
    spacer.style.height = `${totalCount * ROW_HEIGHT}px`;

    const { start, end } = getVisibleRange(
      viewport.scrollTop,
      viewport.clientHeight,
      ROW_HEIGHT,
      totalCount,
      OVERSCAN
    );

    const activeFilteredPos = activeMatchIdx >= 0 ? matchPositions[activeMatchIdx] : -1;

    for (let i = 0; i < MAX_POOL_SIZE; i++) {
      const slot = rowPool[i];
      const dataPos = start + i;
      if (dataPos < end) {
        const log = allLogs[filteredIndices[dataPos]];
        slot.row.style.display = "flex";
        slot.row.style.transform = `translateY(${dataPos * ROW_HEIGHT}px)`;
        slot.row.classList.toggle("active-match", dataPos === activeFilteredPos);
        slot.idEl.textContent = `#${log.id}`;
        slot.tsEl.textContent = log.ts;
        slot.lvlEl.textContent = log.level;
        slot.lvlEl.className = `col-level ${log.level}`;
        slot.svcEl.textContent = log.service;
        escapeTextAndHighlight(slot.msgEl, log.message);
      } else {
        slot.row.style.display = "none";
      }
    }

    updateStats();
  }

  function scheduleRender() {
    if (!renderScheduled) {
      renderScheduled = true;
      requestAnimationFrame(render);
    }
  }

  function compileSearch() {
    regexError.classList.add("hidden");
    regexError.textContent = "";
    if (!searchQuery) {
      compiledRegex = null;
      return true;
    }
    try {
      const pattern = isRegexMode
        ? searchQuery
        : searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      compiledRegex = new RegExp(pattern, "i");
      return true;
    } catch (err) {
      compiledRegex = null;
      regexError.textContent = `Invalid Regex: ${err.message}`;
      regexError.classList.remove("hidden");
      return false;
    }
  }

  function rebuildFilterAndMatches() {
    compileSearch();
    filteredIndices = [];
    matchPositions = [];
    for (let i = 0; i < allLogs.length; i++) {
      const log = allLogs[i];
      if (currentLevel !== "ALL" && log.level !== currentLevel) continue;
      const filteredPos = filteredIndices.length;
      filteredIndices.push(i);
      if (compiledRegex && compiledRegex.test(log.message)) {
        matchPositions.push(filteredPos);
      }
    }
    activeMatchIdx = matchPositions.length > 0 ? 0 : -1;
    scheduleRender();
  }

  function scrollToBottom() {
    isProgrammaticScroll = true;
    viewport.scrollTop = Math.max(0, filteredIndices.length * ROW_HEIGHT - viewport.clientHeight);
    requestAnimationFrame(() => {
      isProgrammaticScroll = false;
    });
  }

  function jumpToMatch(direction) {
    if (matchPositions.length === 0) return;
    stickyBottom = false;
    jumpLatestBtn.classList.remove("hidden");
    activeMatchIdx = (activeMatchIdx + direction + matchPositions.length) % matchPositions.length;
    const targetFilteredRow = matchPositions[activeMatchIdx];
    const targetScrollTop = Math.max(
      0,
      targetFilteredRow * ROW_HEIGHT - viewport.clientHeight / 2 + ROW_HEIGHT / 2
    );
    isProgrammaticScroll = true;
    viewport.scrollTop = targetScrollTop;
    requestAnimationFrame(() => {
      isProgrammaticScroll = false;
    });
    scheduleRender();
  }

  // Events
  viewport.addEventListener("scroll", () => {
    if (!isProgrammaticScroll) {
      const distanceFromBottom =
        viewport.scrollHeight - (viewport.scrollTop + viewport.clientHeight);
      stickyBottom = distanceFromBottom <= 40;
      jumpLatestBtn.classList.toggle("hidden", stickyBottom);
    }
    scheduleRender();
  });

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentLevel = btn.dataset.level;
      rebuildFilterAndMatches();
      if (stickyBottom) scrollToBottom();
    });
  });

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.trim();
    rebuildFilterAndMatches();
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      jumpToMatch(e.shiftKey ? -1 : 1);
    }
  });

  regexToggle.addEventListener("click", () => {
    isRegexMode = !isRegexMode;
    regexToggle.classList.toggle("active", isRegexMode);
    regexToggle.setAttribute("aria-pressed", String(isRegexMode));
    rebuildFilterAndMatches();
  });

  prevMatchBtn.addEventListener("click", () => jumpToMatch(-1));
  nextMatchBtn.addEventListener("click", () => jumpToMatch(1));

  toggleStreamBtn.addEventListener("click", () => {
    isStreaming = !isStreaming;
    toggleStreamBtn.textContent = isStreaming ? "⏸ Pause Stream" : "▶ Resume Stream";
    toggleStreamBtn.className = isStreaming ? "action-btn pause" : "action-btn resume";
  });

  jumpLatestBtn.addEventListener("click", () => {
    stickyBottom = true;
    jumpLatestBtn.classList.add("hidden");
    scrollToBottom();
    scheduleRender();
  });

  // Live Stream (25 logs/sec)
  setInterval(() => {
    if (!isStreaming) return;
    const batch = window.LogGenerator.generateBatch(STREAM_RATE_PER_SEC);
    for (let i = 0; i < batch.length; i++) {
      const log = batch[i];
      const globalIdx = allLogs.length;
      allLogs.push(log);
      if (log.level === "ERROR") errorsInCurrentTick++;
      if (currentLevel === "ALL" || log.level === currentLevel) {
        const filteredPos = filteredIndices.length;
        filteredIndices.push(globalIdx);
        if (compiledRegex && compiledRegex.test(log.message)) {
          matchPositions.push(filteredPos);
        }
      }
    }

    errorHistory.shift();
    errorHistory.push(errorsInCurrentTick);
    errorsInCurrentTick = 0;
    drawSparkline();

    if (stickyBottom) {
      scrollToBottom();
    }
    scheduleRender();
  }, 1000);

  function drawSparkline() {
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, w, h);
    const maxVal = Math.max(5, ...errorHistory);
    sparkCtx.strokeStyle = "#f43f5e";
    sparkCtx.lineWidth = 1.5;
    sparkCtx.beginPath();
    errorHistory.forEach((val, idx) => {
      const x = (idx / (errorHistory.length - 1)) * w;
      const y = h - (val / maxVal) * (h - 4) - 2;
      if (idx === 0) sparkCtx.moveTo(x, y);
      else sparkCtx.lineTo(x, y);
    });
    sparkCtx.stroke();
  }

  // FPS meter
  let frames = 0;
  let lastFpsTime = performance.now();
  function fpsLoop(now) {
    frames++;
    if (now - lastFpsTime >= 1000) {
      statFps.textContent = String(frames);
      frames = 0;
      lastFpsTime = now;
    }
    requestAnimationFrame(fpsLoop);
  }

  // Initial render
  rebuildFilterAndMatches();
  scrollToBottom();
  drawSparkline();
  requestAnimationFrame(fpsLoop);
})();
