/*
  "Story of Dhaka" as a question game, one card at a time.
  Chapters and facts come from stories.js (CHAPTERS); questions, photos and all wording from quiz.js
  (processing/build_story_quiz.py), so this file has no language of its own.
  The old long page (storyPage in stories-ui.js) stays available as "read the full text".
*/
(function () {
  if (typeof STORY_QUIZ === "undefined" || typeof CHAPTERS === "undefined") return;
  const UI = STORY_QUIZ.ui;
  const QZ = STORY_QUIZ.q;
  const PH = STORY_QUIZ.photo;
  const STORE = "dhaka-story-quiz-v1";
  const fmt = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => (k in o ? o[k] : ""));
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  let full = false;      // showing the old long page
  let chap = null;       // open chapter
  let cards = [];
  let at = 0;
  let picks = {};        // fact index -> chosen option (-1 = skipped)

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save(v) {
    try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private mode: no saving */ }
  }
  const qCount = (c) => Object.keys(QZ[c.id] || {}).length;
  const totalQ = CHAPTERS.reduce((n, c) => n + qCount(c), 0);

  function photoOf(id) {
    const list = typeof SITE_PHOTOS !== "undefined" && SITE_PHOTOS[String(id)];
    return list && list.length ? list[0] : null;
  }
  function chapterPhoto(c) {
    for (const id of c.sites) if (photoOf(id)) return photoOf(id);
    return null;
  }
  function firstSentence(t) {
    const m = t.match(/^.*?[।.!?](\s|$)/);
    return (m ? m[0] : t).trim();
  }

  // ---------- chapter list ----------
  function overview() {
    const best = load();
    const got = CHAPTERS.reduce((n, c) => n + ((best[c.id] && best[c.id].s) || 0), 0);
    const cardsHtml = CHAPTERS.map((c, n) => {
      const p = chapterPhoto(c);
      const b = best[c.id];
      const chars = c.intro.length + c.items.reduce((k, it) => k + it.t.length, 0);
      const mins = Math.max(2, Math.round(chars / 600));
      return `<a class="sq-ch${b ? " done" : ""}" href="#story-${c.id}">
          <div class="sq-ch-img"${p ? ` style="background-image:url('${p.src}')"` : ""}><span class="sq-ch-no">${bnNum(n + 1)}</span>
            ${b ? `<span class="sq-ch-score">✓ ${bnNum(b.s)}/${bnNum(qCount(c))}</span>` : ""}</div>
          <div class="sq-ch-body"><h3>${c.title}</h3><p>${firstSentence(c.intro)}</p>
          <div class="sq-ch-meta">${fmt(UI.meta, { q: bnNum(qCount(c)), n: bnNum(c.items.length) })} · ${fmt(UI.minutes, { m: bnNum(mins) })}</div></div>
        </a>`;
    }).join("");
    return `<header class="page-head sq-head"><div class="kicker">${UI.kicker}</div><h1>${UI.title}</h1>
        <p>${fmt(UI.lead, { ch: bnNum(CHAPTERS.length), q: bnNum(totalQ) })}</p>
        <div class="sq-total"><span>${UI.score}</span><b>${bnNum(got)}</b> / ${bnNum(totalQ)}
          <div class="sq-total-bar"><i style="width:${(100 * got / totalQ).toFixed(1)}%"></i></div></div>
      </header>
      <div class="sq-grid">${cardsHtml}</div>
      <div class="sq-foot"><button type="button" class="sq-link" data-sq="full">${UI.full}</button>
        ${got ? `<button type="button" class="sq-link" data-sq="reset">${UI.reset}</button>` : ""}</div>`;
  }

  // ---------- one chapter ----------
  function openChapter(c) {
    chap = c;
    at = 0;
    picks = {};
    cards = [{ t: "intro" }, ...c.items.map((it, i) => ({ t: QZ[c.id] && QZ[c.id][i] ? "q" : "fact", i })), { t: "end" }];
  }
  const answered = (card) => card.t !== "q" || card.i in picks;
  function score() {
    return Object.entries(picks).filter(([i, v]) => QZ[chap.id][i].a === v).length;
  }

  function factBlock(it, i) {
    const site = PH[chap.id] && PH[chap.id][i];
    const p = site && photoOf(site);
    const year = it.y ? `<span class="bf-year">${bnNum(it.y)}</span>` : "";
    return `<div class="sq-fact${p ? " has-photo" : ""}">
        ${p ? `<figure class="sq-photo"><img src="${p.src}" alt="" loading="lazy"><figcaption>${UI.photo}: ${esc(p.by)}, ${esc(p.lic)}</figcaption></figure>` : ""}
        <div class="sq-fact-text">
          <div class="bf-head"><span class="bf-kind">${KIND_LABEL[it.k] || ""}</span>${year}</div>
          <p>${it.t}</p>
          <div class="bf-foot">${site ? siteChip(site) : ""}<cite>${cite(it.s)}</cite></div>
        </div></div>`;
  }

  function cardHtml() {
    const c = chap;
    const card = cards[at];
    const n = CHAPTERS.indexOf(c);
    if (card.t === "intro") {
      const p = chapterPhoto(c);
      return `<div class="sq-card sq-intro">
          ${p ? `<div class="sq-intro-img" style="background-image:url('${p.src}')"></div>` : ""}
          <div class="ch-no">${UI.chapter} ${bnNum(n + 1)}</div><h2>${c.title}</h2>
          <p class="ch-intro">${c.intro}</p>
          <div class="sq-ch-meta">${fmt(UI.meta, { q: bnNum(qCount(c)), n: bnNum(c.items.length) })}</div>
          <button type="button" class="sq-go" data-sq="next">${UI.start}</button>
          <p class="sq-keys">${UI.keys}</p></div>`;
    }
    if (card.t === "end") {
      const s = score(), q = qCount(c);
      const msg = s === q ? UI.perfect : s >= q / 2 ? UI.good : UI.low;
      const next = CHAPTERS[n + 1];
      return `<div class="sq-card sq-end">
          <div class="ch-no">${UI.end}</div><h2>${c.title}</h2>
          <div class="sq-result"><b>${bnNum(s)}</b><span>/ ${bnNum(q)}</span></div>
          <p class="sq-result-txt">${fmt(UI.result, { s: bnNum(s), q: bnNum(q) })} ${msg}</p>
          ${c.sites.length ? `<div class="ch-sites"><h4>${UI.places}</h4>${c.sites.map(siteChip).join("")}</div>` : ""}
          <div class="sq-end-btns">
            ${next ? `<a class="sq-go" href="#story-${next.id}">${UI.next}: ${next.title} →</a>` : ""}
            <button type="button" class="sq-link" data-sq="again">${UI.again}</button>
            <a class="sq-link" href="#story">${UI.all}</a></div></div>`;
    }
    const it = c.items[card.i];
    if (card.t === "fact") {
      return `<div class="sq-card sq-know"><div class="sq-label">✦ ${UI.didyou}</div>${factBlock(it, card.i)}</div>`;
    }
    const qz = QZ[c.id][card.i];
    const qNo = Object.keys(QZ[c.id]).map(Number).indexOf(card.i) + 1;
    const done = card.i in picks;
    const pick = picks[card.i];
    const opts = qz.o.map((o, k) => {
      let cls = "";
      if (done) cls = k === qz.a ? " right" : k === pick ? " wrong" : " dim";
      return `<button type="button" class="sq-opt${cls}" data-opt="${k}"${done ? " disabled" : ""}><span>${bnNum(k + 1)}</span>${o}</button>`;
    }).join("");
    const verdict = !done ? "" : pick === qz.a
      ? `<div class="sq-verdict ok">✓ ${UI.right}</div>`
      : `<div class="sq-verdict no">${pick >= 0 ? "✗ " : ""}${UI.wrong}<b>${qz.o[qz.a]}</b></div>`;
    return `<div class="sq-card sq-q${done ? " done" : ""}">
        <div class="sq-label">${UI.question} ${bnNum(qNo)} / ${bnNum(qCount(c))}</div>
        <h3 class="sq-question">${qz.q}</h3>
        <div class="sq-opts">${opts}</div>
        ${done ? `${verdict}<div class="sq-label sq-books">${UI.story}</div>${factBlock(it, card.i)}`
               : `<p class="sq-hint">${UI.pick} · <button type="button" class="sq-link" data-sq="skip">${UI.skip}</button></p>`}
      </div>`;
  }

  function chapterView() {
    const dots = cards.map((card, k) => {
      let cls = k === at ? " now" : k < at ? " past" : "";
      if (card.t === "q" && card.i in picks) cls += picks[card.i] === QZ[chap.id][card.i].a ? " ok" : " no";
      if (card.t === "q") cls += " isq";
      return `<i class="sq-dot${cls}"></i>`;
    }).join("");
    const canNext = at < cards.length - 1 && answered(cards[at]);
    return `<div class="sq-reader">
        <div class="sq-top"><a class="sq-link" href="#story">${UI.all}</a>
          <span class="sq-top-title">${chap.title}</span>
          <span class="sq-top-score">${UI.score}: <b>${bnNum(score())}</b></span></div>
        <div class="sq-dots">${dots}</div>
        <div class="sq-stage" id="sq-stage">${cardHtml()}</div>
        <div class="sq-nav">
          <button type="button" class="sq-arrow" data-sq="prev" aria-label="${UI.prev_page}"${at === 0 ? " disabled" : ""}>‹</button>
          <span class="sq-count">${bnNum(at + 1)} / ${bnNum(cards.length)}</span>
          <button type="button" class="sq-arrow" data-sq="next" aria-label="${UI.next_page}"${canNext ? "" : " disabled"}>›</button>
        </div></div>`;
  }

  function draw(dir) {
    readerBody.innerHTML = chapterView();
    const st = document.getElementById("sq-stage");
    if (dir && !REDUCED_MOTION) st.classList.add(dir > 0 ? "in-right" : "in-left");
    reader.scrollTop = 0;
  }
  function go(d) {
    if (!chap) return;
    if (d > 0 && !answered(cards[at])) return;     // answer first (or press "just show me")
    const to = Math.max(0, Math.min(cards.length - 1, at + d));
    if (to === at) return;
    at = to;
    if (cards[at].t === "end") {
      const best = load();
      const s = score();
      if (!best[chap.id] || best[chap.id].s < s) { best[chap.id] = { s }; save(best); }
    }
    draw(d);
  }
  function answer(k) {
    const card = cards[at];
    if (!chap || card.t !== "q" || card.i in picks) return;
    picks[card.i] = k;
    draw(0);
  }

  // ---------- page ----------
  RENDER.story = function () {
    const p = pageFromHash();
    const id = p && p.anchor ? p.anchor.replace(/^ch-/, "") : null;
    if (full) {
      return `<div class="sq-foot sq-foot-top"><button type="button" class="sq-link" data-sq="game">← ${UI.back}</button></div>${storyPage()}`;
    }
    const c = id && CHAPTERS.find((x) => x.id === id);
    if (!c) { chap = null; return overview(); }
    openChapter(c);
    return chapterView();
  };

  readerBody.addEventListener("click", (e) => {
    if (currentPage !== "story") return;
    const opt = e.target.closest(".sq-opt");
    if (opt && !opt.disabled) { answer(Number(opt.dataset.opt)); return; }
    const b = e.target.closest("[data-sq]");
    if (!b) return;
    const what = b.dataset.sq;
    if (what === "next") go(1);
    else if (what === "prev") go(-1);
    else if (what === "skip") answer(-1);
    else if (what === "again") { openChapter(chap); draw(1); }
    else if (what === "full") { full = true; showPage("story"); }
    else if (what === "game") { full = false; if (location.hash !== "#story") location.hash = "#story"; else showPage("story"); }
    else if (what === "reset") { save({}); showPage("story"); }
  });

  document.addEventListener("keydown", (e) => {
    if (currentPage !== "story" || full || !chap) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (/^[1-4]$/.test(e.key)) answer(Number(e.key) - 1);
  });

  let touchX = null;
  readerBody.addEventListener("touchstart", (e) => { touchX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  readerBody.addEventListener("touchend", (e) => {
    if (touchX === null || currentPage !== "story" || full || !chap) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
  });

  // the page may already be open (the script loads after the first render)
  if (currentPage === "story") showPage("story");
})();
