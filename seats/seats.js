/* ===== 자리 배치 ===== */
(() => {
  "use strict";
  const { store, randInt, shuffle, sound, toast, initSchool, toggleFullscreen, isTyping, bindRoster } = window.CH;
  const $ = (id) => document.getElementById(id);
  const KEY = "seat-planner-v1";

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));
  const blank = () => ({ name: null, off: false, lock: false });

  const saved = store.get(KEY, {});
  const state = {
    rows: clamp(saved.rows ?? 5, 1, 12),
    cols: clamp(saved.cols ?? 6, 1, 12),
    pair: saved.pair !== false,
    view: saved.view === "teacher" ? "teacher" : "student",
    mode: "swap",
    seats: [],
    selected: -1,
    rolling: false,
  };
  state.seats = Array.isArray(saved.seats) && saved.seats.length === state.rows * state.cols
    ? saved.seats.map((s) => ({ name: typeof s?.name === "string" ? s.name : null, off: !!s?.off, lock: !!s?.lock }))
    : Array.from({ length: state.rows * state.cols }, blank);

  const persist = () => store.set(KEY, { rows: state.rows, cols: state.cols, pair: state.pair, view: state.view, seats: state.seats });

  initSchool($("schoolName"), "자리 배치");
  $("fsBtn").addEventListener("click", toggleFullscreen);

  const getRoster = bindRoster({
    input: $("rosterInput"),
    total: $("totalCount"),
    sampleBtn: $("sampleBtn"),
    clearBtn: $("clearRoster"),
  });

  const els = {
    grid: $("seatGrid"), room: $("room"), info: $("roomInfo"), seatCount: $("seatCount"),
    rows: $("rowsIn"), cols: $("colsIn"), pair: $("pairMode"),
    deskTop: $("deskTop"), deskBottom: $("deskBottom"),
    vStudent: $("viewStudent"), vTeacher: $("viewTeacher"),
    help: $("modeHelp"), modeBtns: document.querySelectorAll("[data-mode]"),
  };

  /* ---------- 그리기 ---------- */
  function seatEl(i) { return els.grid.querySelector(`[data-i="${i}"]`); }

  function paintSeat(btn, s, i) {
    const r = Math.floor(i / state.cols) + 1;
    const c = (i % state.cols) + 1;
    btn.className = "seat" + (s.off ? " off" : "") + (s.lock ? " lock" : "") + (!s.off && !s.name ? " empty" : "") + (i === state.selected ? " selected" : "");
    btn.textContent = s.off ? "" : (s.name || `${r}-${c}`);
    btn.setAttribute("aria-label", s.off ? `${r}줄 ${c}칸, 사용 안 함` : `${r}줄 ${c}칸, ${s.name || "빈 자리"}${s.lock ? ", 고정" : ""}`);
  }

  function render() {
    els.grid.innerHTML = "";
    els.grid.style.setProperty("--cols", state.cols);
    els.room.classList.toggle("pair", state.pair);
    const teacher = state.view === "teacher";
    els.deskTop.hidden = teacher;
    els.deskBottom.hidden = !teacher;

    const rowOrder = [...Array(state.rows).keys()];
    const colOrder = [...Array(state.cols).keys()];
    if (teacher) { rowOrder.reverse(); colOrder.reverse(); }

    // 짝 배치면 두 칸마다 통로 칸을 넣음
    const aisleAfter = (k) => state.pair && k < colOrder.length - 1 && Math.min(colOrder[k], colOrder[k + 1]) % 2 === 1;
    const tracks = colOrder.map((_, k) => "minmax(0,1fr)" + (aisleAfter(k) ? " var(--aisle)" : "")).join(" ");

    rowOrder.forEach((r) => {
      const row = document.createElement("div");
      row.className = "seat-row";
      row.style.gridTemplateColumns = tracks;
      colOrder.forEach((c, k) => {
        const i = r * state.cols + c;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.i = i;
        paintSeat(btn, state.seats[i], i);
        row.appendChild(btn);
        if (aisleAfter(k)) row.appendChild(Object.assign(document.createElement("span"), { className: "aisle" }));
      });
      els.grid.appendChild(row);
    });
    updateInfo();
  }

  function repaint(i) {
    const b = seatEl(i);
    if (b) paintSeat(b, state.seats[i], i);
  }

  function updateInfo() {
    const active = state.seats.filter((s) => !s.off).length;
    els.info.textContent = `${state.rows}줄 × ${state.cols}칸`;
    els.seatCount.textContent = active;
  }

  /* ---------- 설정 ---------- */
  function resize() {
    const rows = clamp(els.rows.value, 1, 12);
    const cols = clamp(els.cols.value, 1, 12);
    els.rows.value = rows;
    els.cols.value = cols;
    if (rows === state.rows && cols === state.cols) return;
    const next = Array.from({ length: rows * cols }, blank);
    for (let r = 0; r < Math.min(rows, state.rows); r++)
      for (let c = 0; c < Math.min(cols, state.cols); c++) next[r * cols + c] = state.seats[r * state.cols + c];
    state.rows = rows;
    state.cols = cols;
    state.seats = next;
    state.selected = -1;
    render();
    persist();
  }
  els.rows.value = state.rows;
  els.cols.value = state.cols;
  els.rows.addEventListener("change", resize);
  els.cols.addEventListener("change", resize);

  els.pair.checked = state.pair;
  els.pair.addEventListener("change", () => { state.pair = els.pair.checked; render(); persist(); });

  function setView(v) {
    state.view = v;
    els.vStudent.setAttribute("aria-pressed", String(v === "student"));
    els.vTeacher.setAttribute("aria-pressed", String(v === "teacher"));
    render();
    persist();
  }
  els.vStudent.addEventListener("click", () => setView("student"));
  els.vTeacher.addEventListener("click", () => setView("teacher"));

  const HELP = {
    swap: "두 자리를 차례로 누르면 서로 바뀝니다.",
    off: "누른 자리는 쓰지 않는 자리가 됩니다. 다시 누르면 살아나요.",
    lock: "학생이 앉은 자리를 누르면 고정됩니다. 다시 섞어도 그 자리에 남아요.",
  };
  function setMode(m) {
    state.mode = m;
    state.selected = -1;
    els.modeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    els.help.textContent = HELP[m];
    render();
  }
  els.modeBtns.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

  /* ---------- 자리 클릭 ---------- */
  els.grid.addEventListener("click", (e) => {
    const b = e.target.closest(".seat");
    if (!b || state.rolling) return;
    const i = Number(b.dataset.i);
    const s = state.seats[i];

    if (state.mode === "off") {
      s.off = !s.off;
      if (s.off) {
        if (s.name) toast(`${s.name} 학생의 자리가 비었어요. 다시 섞거나 직접 옮겨 주세요.`);
        s.name = null;
        s.lock = false;
      }
      repaint(i);
      updateInfo();
    } else if (state.mode === "lock") {
      if (s.off || !s.name) { toast("학생이 앉아 있는 자리만 고정할 수 있어요."); return; }
      s.lock = !s.lock;
      repaint(i);
    } else {
      if (s.off) { toast("꺼진 자리예요. '자리 끄기'에서 다시 켤 수 있어요."); return; }
      if (s.lock) { toast("고정된 자리는 바꿀 수 없어요. '고정'에서 먼저 풀어 주세요."); return; }
      if (state.selected === -1) { state.selected = i; repaint(i); return; }
      const j = state.selected;
      state.selected = -1;
      if (j !== i) {
        [state.seats[i].name, state.seats[j].name] = [state.seats[j].name, state.seats[i].name];
        sound.click();
      }
      repaint(i);
      repaint(j);
      [i, j].forEach((k) => { const el = seatEl(k); if (el) { el.classList.remove("landed"); void el.offsetWidth; el.classList.add("landed"); } });
    }
    persist();
  });

  /* ---------- 자리 섞기 ---------- */
  function shuffleSeats() {
    if (state.rolling) return;
    const roster = getRoster();
    if (!roster.length) { toast("먼저 명단에 이름이나 번호를 입력해 주세요."); $("rosterInput").focus(); return; }

    // 명단에서 빠진 학생의 고정은 해제
    const inRoster = new Set(roster);
    state.seats.forEach((s) => { if (s.lock && !inRoster.has(s.name)) { s.lock = false; s.name = null; } });
    const lockedNames = new Set(state.seats.filter((s) => s.lock).map((s) => s.name));
    const names = shuffle(roster.filter((n) => !lockedNames.has(n)));
    const free = state.seats.map((s, i) => (!s.off && !s.lock ? i : -1)).filter((i) => i >= 0); // 앞줄부터

    if (!free.length) { toast("섞을 수 있는 자리가 없어요. 교실 설정을 확인해 주세요."); return; }
    const left = names.slice(free.length);

    sound.unlock();
    state.rolling = true;
    state.selected = -1;
    free.forEach((i) => { state.seats[i].name = null; });
    render();

    const btns = free.map((i) => seatEl(i));
    const pool = roster;
    const start = performance.now();
    const ROLL = 1200;
    const step = () => {
      const t = performance.now() - start;
      if (t >= ROLL) {
        free.forEach((i, k) => { state.seats[i].name = names[k] ?? null; });
        render();
        free.forEach((i, k) => {
          const el = seatEl(i);
          if (el) { el.classList.add("landed"); el.style.animationDelay = `${Math.min(k * 18, 600)}ms`; }
        });
        state.rolling = false;
        sound.fanfare();
        persist();
        if (left.length) toast(`자리가 ${left.length}개 부족해요. 자리를 못 받은 학생: ${left.join(", ")}`);
        return;
      }
      btns.forEach((b) => {
        if (!b) return;
        b.textContent = pool[randInt(pool.length)];
        b.classList.add("rolling");
      });
      sound.drum();
      setTimeout(step, 70 + 120 * (t / ROLL));
    };
    step();
  }

  $("shuffleBtn").addEventListener("click", shuffleSeats);
  $("clearSeats").addEventListener("click", () => {
    if (state.rolling) return;
    state.seats.forEach((s) => { s.name = null; s.lock = false; });
    state.selected = -1;
    render();
    persist();
    toast("배치를 비웠어요. 꺼 둔 자리는 그대로 남아 있어요.");
  });
  $("printBtn").addEventListener("click", () => {
    try { window.print(); } catch { toast("이 화면에서는 인쇄할 수 없어요. 브라우저 메뉴의 인쇄를 이용해 주세요."); }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.selected !== -1) {
      const j = state.selected;
      state.selected = -1;
      repaint(j);
      return;
    }
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space" && e.target.tagName !== "BUTTON") { e.preventDefault(); shuffleSeats(); }
    else if (e.key === "f" || e.key === "F") toggleFullscreen();
  });

  /* ---------- 시작 ---------- */
  setView(state.view);
  setMode("swap");
})();
