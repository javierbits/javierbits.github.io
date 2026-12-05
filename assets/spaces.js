// Fuzzy search for the X Spaces list. Each query token is matched against a row's title,
// date, listener counts and tags: a literal substring first, then an in-order subsequence
// (so "lais" finds "Local AI Sessions" and "quatum" still finds "quantum"). A token only
// keeps its best tier, so "152" narrows to the session with 152 listeners instead of
// lighting up every date containing 1, 5 and 2. Rows rank title hits first, and the
// original newest-first order comes back when the box is empty.
(() => {
  const input = document.getElementById("spaces-search");
  const list = document.getElementById("spaces-list");
  const count = document.getElementById("spaces-count");
  const empty = document.getElementById("spaces-empty");
  if (!input || !list || !count || !empty) return;

  const fold = (text) =>
    text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  const rows = Array.from(list.querySelectorAll(".row")).map((row, index) => ({
    row,
    index,
    title: fold(row.querySelector(".row-title")?.textContent || ""),
    body: fold(
      [...row.querySelectorAll(".card-meta, .row-desc, .tag")]
        .map((node) => node.textContent || "")
        .join(" "),
    ),
  }));
  if (!rows.length) return;

  // Returns 0 when some character of needle can't be found in order in hay.
  const subsequence = (needle, hay) => {
    let at = 0;
    let score = 0;
    let last = -2;
    let run = 0;
    for (const char of needle) {
      const hit = hay.indexOf(char, at);
      if (hit < 0) return 0;
      if (hit === last + 1) {
        run += 1;
        score += 6 + run * 2;
      } else {
        run = 0;
        score += 1;
        if (hit === 0 || /[\s\-·,./|]/.test(hay[hit - 1])) score += 4;
      }
      last = hit;
      at = hit + 1;
    }
    // Prefer compact matches: "nov20" in "20 nov 2026" over the same letters spread apart.
    return Math.max(1, score - last * 0.05);
  };

  // [tier, score] for one token against one row, or null. Tier 1 beats every subsequence.
  const matchToken = (token, item) => {
    const inTitle = item.title.indexOf(token);
    if (inTitle >= 0) return [1, 80 - inTitle];
    const inBody = item.body.indexOf(token);
    if (inBody >= 0) return [1, 40 - inBody * 0.5];
    const title = subsequence(token, item.title);
    const body = subsequence(token, item.body);
    return title || body ? [2, title * 3 + body] : null;
  };

  const apply = (raw) => {
    const query = fold(raw);
    const tokens = query ? query.split(" ") : [];
    let visible = rows.map((item) => ({ item, rank: 0 }));
    if (tokens.length) {
      const allowed = [];
      const ranks = new Map();
      for (const token of tokens) {
        const matches = [];
        for (const item of rows) {
          const match = matchToken(token, item);
          if (match) matches.push({ item, tier: match[0], score: match[1] });
        }
        if (!matches.length) {
          allowed.push(new Set());
          continue;
        }
        const best = Math.min(...matches.map((match) => match.tier));
        const kept = matches.filter((match) => match.tier === best);
        allowed.push(new Set(kept.map((match) => match.item.row)));
        for (const match of kept) ranks.set(match.item.row, (ranks.get(match.item.row) || 0) + match.score);
      }
      visible = visible.filter(({ item }) => allowed.every((set) => set.has(item.row)));
      for (const entry of visible) entry.rank = ranks.get(entry.item.row) || 0;
      visible.sort((a, b) => b.rank - a.rank || a.item.index - b.item.index);
    }
    const shown = new Set(visible.map(({ item }) => item.row));
    for (const item of rows) item.row.hidden = !shown.has(item.row);
    for (const { item } of visible) list.append(item.row);
    count.textContent = tokens.length
      ? `${visible.length} of ${rows.length} spaces`
      : `${rows.length} ${rows.length === 1 ? "space" : "spaces"}`;
    empty.hidden = visible.length > 0;
  };

  let timer = 0;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => apply(input.value), 90);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      input.value = "";
      apply("");
    }
  });
  apply("");
})();
