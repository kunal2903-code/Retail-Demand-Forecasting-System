(() => {
  const $ = (id) => document.getElementById(id);
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const fmt = new Intl.NumberFormat();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const el = {
    store: $("store"), sku: $("sku"), category: $("category"), months: $("months"),
    year: $("year"), form: $("form"), submit: $("submit"), status: $("status"),
    storeList: $("storeList"), skuList: $("skuList"),
  };
  const views = ["empty", "loading", "error", "result"];
  const show = (name) => views.forEach((v) => ($(v).hidden = v !== name));

  const now = new Date();
  const state = { options: null, month: ((now.getMonth() + 1) % 12) + 1, year: now.getFullYear() + (now.getMonth() === 11 ? 1 : 0), series: null, last: null };

  /* Theme */
  const root = document.documentElement;
  const saved = (() => { try { return localStorage.getItem("theme"); } catch { return null; } })();
  if (saved) root.dataset.theme = saved;
  $("themeBtn").addEventListener("click", () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch {}
  });

  /* Month chips + year stepper */
  MONTHS.forEach((m, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = m; b.setAttribute("role", "radio");
    b.setAttribute("aria-label", FULL[i]);
    b.addEventListener("click", () => { state.month = i + 1; paintMonths(); if (state.series) selectMonth(state.month); });
    el.months.appendChild(b);
  });
  function paintMonths() {
    [...el.months.children].forEach((b, i) => b.setAttribute("aria-checked", String(i + 1 === state.month)));
  }
  function paintYear() { el.year.textContent = state.year; }
  $("yearDown").addEventListener("click", () => { state.year = Math.max(2000, state.year - 1); paintYear(); });
  $("yearUp").addEventListener("click", () => { state.year = Math.min(2100, state.year + 1); paintYear(); });
  paintMonths(); paintYear();

  /* Load dropdown options */
  async function loadOptions() {
    try {
      const res = await fetch("/options");
      if (!res.ok) throw new Error();
      const o = await res.json();
      state.options = o;
      o.store_ids.forEach((v) => el.storeList.appendChild(new Option(v)));
      o.sku_ids.forEach((v) => el.skuList.appendChild(new Option(v)));
      o.categories.forEach((v) => el.category.appendChild(new Option(v, v)));
      el.store.placeholder = `Choose from ${o.store_ids.length} stores`;
      el.sku.placeholder = `Search ${fmt.format(o.sku_ids.length)} products`;
      [el.store, el.sku, el.category, el.submit].forEach((x) => (x.disabled = false));
      el.status.className = "status on"; el.status.lastElementChild.textContent = "Model ready";
    } catch {
      el.status.className = "status off"; el.status.lastElementChild.textContent = "Offline";
      $("errorMsg").textContent = "The model is still starting up. Wait a few seconds, then try again.";
      show("error");
    }
  }

  /* Validation */
  function check(input, list, errId, label) {
    const ok = state.options[list].includes(input.value.trim());
    input.classList.toggle("bad", !ok);
    $(errId).textContent = ok ? "" : `Choose a ${label} from the list.`;
    return ok;
  }
  ["store", "sku"].forEach((k) => el[k].addEventListener("input", () => { el[k].classList.remove("bad"); $(k + "Err").textContent = ""; }));

  /* Predict */
  async function predict(month) {
    const res = await fetch("/predict", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_id: el.store.value.trim(), sku_id: el.sku.value.trim(), category: el.category.value, month, year: state.year }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "The server returned an error.");
    return data.predicted_sales;
  }

  el.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.options) return;
    const a = check(el.store, "store_ids", "storeErr", "store");
    const b = check(el.sku, "sku_ids", "skuErr", "product");
    if (!a || !b) return;
    el.submit.classList.add("busy"); el.submit.disabled = true; show("loading");
    try {
      state.series = await Promise.all(MONTHS.map((_, i) => predict(i + 1)));
      state.last = { store: el.store.value.trim(), sku: el.sku.value.trim(), cat: el.category.value, year: state.year };
      render();
      if (matchMedia("(max-width:860px)").matches) $("result").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      $("errorMsg").textContent = err.message; show("error");
    } finally {
      el.submit.classList.remove("busy"); el.submit.disabled = false;
    }
  });
  $("retry").addEventListener("click", () => { state.options ? show(state.series ? "result" : "empty") : location.reload(); });

  /* Render */
  function render() {
    const s = state.series, max = Math.max(...s, 1);
    const chart = $("chart"); chart.replaceChildren();
    s.forEach((v, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "bar"; b.dataset.m = i + 1;
      b.setAttribute("aria-label", `${FULL[i]}: ${fmt.format(Math.round(v))} units`);
      const tip = Object.assign(document.createElement("span"), { className: "tip", textContent: fmt.format(Math.round(v)) });
      const fill = Object.assign(document.createElement("span"), { className: "fill" });
      const lbl = Object.assign(document.createElement("span"), { className: "lbl", textContent: MONTHS[i][0] + (innerWidth > 480 ? MONTHS[i].slice(1) : "") });
      b.append(tip, fill, lbl);
      b.addEventListener("click", () => { state.month = i + 1; paintMonths(); selectMonth(i + 1, true); });
      chart.appendChild(b);
      requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.height = Math.max(3, (v / max) * 100) + "%")));
    });

    const total = s.reduce((x, y) => x + y, 0), avg = total / 12;
    const hi = s.indexOf(Math.max(...s)), lo = s.indexOf(Math.min(...s));
    $("total").textContent = fmt.format(Math.round(total)) + " units";
    $("avg").textContent = fmt.format(Math.round(avg)) + " units";
    $("peak").textContent = `${FULL[hi]} · ${fmt.format(Math.round(s[hi]))}`;
    $("low").textContent = `${FULL[lo]} · ${fmt.format(Math.round(s[lo]))}`;

    show("result");
    const r = $("result"); r.classList.remove("fresh"); void r.offsetWidth; r.classList.add("fresh");
    selectMonth(state.month, false, true);
  }

  let shown = 0, raf;
  function countTo(target) {
    cancelAnimationFrame(raf);
    const out = $("value"), from = shown, t0 = performance.now(), dur = reduce ? 0 : 700;
    const step = (t) => {
      const p = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - p, 3);
      shown = from + (target - from) * e;
      out.textContent = fmt.format(Math.round(shown));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function selectMonth(m, fromBar, first) {
    state.month = m;
    const v = state.series[m - 1], avg = state.series.reduce((x, y) => x + y, 0) / 12, L = state.last;
    [...$("chart").children].forEach((b, i) => b.classList.toggle("on", i + 1 === m));
    $("context").textContent = `${L.sku} at ${L.store}, category ${L.cat} · ${FULL[m - 1]} ${L.year}`;
    if (first) shown = 0;
    countTo(Math.round(v));
    const diff = avg ? ((v - avg) / avg) * 100 : 0, up = diff >= 0;
    $("delta").innerHTML = `<b class="${up ? "up" : "down"}">${up ? "▲" : "▼"} ${Math.abs(diff).toFixed(1)}%</b> ${up ? "above" : "below"} the ${L.year} monthly average`;
  }

  loadOptions();
})();
