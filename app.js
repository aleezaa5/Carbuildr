/* CarBuildr — Garage / Spending / Parts / Marketplace
   Receipts v2 fixes + Select button styling:
   - Strip emojis from Garage kebab menu labels
   - Reliable "Select" via table-level delegation
   - Selected car button: add .select-btn and toggle .active (CSS makes it blue)
   - Remove blue highlight boxes in Receipts (no row-highlight class)
   - Tight right-aligned toolbar for Export CSV / Clear All
   - Persistent receipts + CSV export (unchanged core logic)
   - Layout polish for Spending toolbar
*/

(() => {
  // ---------- DOM HELPERS ----------
  const $  = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const formatMoney = (n, curr="USD") => {
    const v = Number(n || 0);
    try { return new Intl.NumberFormat(undefined, {style:"currency", currency: curr}).format(v); }
    catch { return `$${v.toFixed(2)}`; }
  };
  const uid = () => Math.random().toString(36).slice(2,9);

  // ---------- STATE ----------
  let cars       = JSON.parse(localStorage.getItem("cb.cars") || "[]");
  let purchases  = JSON.parse(localStorage.getItem("cb.purchases") || "[]"); // receipts
  let ui         = JSON.parse(localStorage.getItem("cb.ui") || "{}");
  let currentCarId = ui.currentCarId || null;

  // ---------- SAVE ----------
  const saveCars = () => localStorage.setItem("cb.cars", JSON.stringify(cars));
  const savePurchases = () => localStorage.setItem("cb.purchases", JSON.stringify(purchases));
  const saveUI = () => { ui.currentCarId = currentCarId; localStorage.setItem("cb.ui", JSON.stringify(ui)); };

  const getCarById = id => cars.find(c => c.id === id);
  const currencyOf = (car) => car?.currency || "USD";

  // ---------- TABS underline + routing ----------
  const tabs = $("#tabs"); const u = $("#u");
  function activateTab(hash){
    $$("#tabs .tab").forEach(a => a.removeAttribute("aria-current"));
    const a = $(`#tabs .tab[href="${hash}"]`) || $(`#tabs .tab:first-child`);
    if (a) a.setAttribute("aria-current","page");
    const r = a.getBoundingClientRect();
    const parentR = tabs.getBoundingClientRect();
    u.style.width = r.width + "px";
    u.style.transform = `translateX(${r.left - parentR.left + tabs.scrollLeft}px)`;
    ["garage","spending","parts","market"].forEach(id=>{
      const s = $("#"+id);
      if (!s) return;
      s.hidden = ("#"+id !== hash);
    });
  }
  function onResizeUnderline(){ activateTab(location.hash || "#garage"); }
  window.addEventListener("resize", onResizeUnderline);
  tabs?.addEventListener("click", e=>{
    if (e.target.matches(".tab")) {
      requestAnimationFrame(()=>activateTab(e.target.getAttribute("href")));
    }
  });
  if (!location.hash) location.hash = "#garage";
  activateTab(location.hash);
  window.addEventListener("hashchange", ()=>activateTab(location.hash));

  // ---------- GARAGE UI ----------
  const carSearch = $("#car-search");
  const carsTable = $("#cars-table");
  const carsTableBody = $("#cars-table tbody");
  const btnClearCars = $("#btn-clear-cars");

  const currentCarNameEl = $("#current-car-name");
  const ringPct = $("#pct");
  const ringFg  = $("#ringFg");
  const budgetTarget = $("#budgetTarget");

  const barMap = {
    "Engine": { fill: $("#barEngine"), label: $("#lblEngine") },
    "Suspension": { fill: $("#barSuspension"), label: $("#lblSuspension") },
    "Wheels": { fill: $("#barWheels"), label: $("#lblWheels") },
    "Brakes": { fill: $("#barBrakes"), label: $("#lblBrakes") },
  };

  const expenseInput = $("#expense");
  const catSelect = $("#cat");
  const btnAddExpense = $("#addExpense");

  // Quick Add Car
  const ga = {
    name: $("#ga-name"), year: $("#ga-year"), make: $("#ga-make"), model: $("#ga-model"),
    type: $("#ga-type"), currency: $("#ga-currency"), budget: $("#ga-budget"),
    addBtn: $("#btn-add-car")
  };

  // ---------- STRIP EMOJIS FROM KEBAB MENU ----------
  function sanitizeKebabMenuLabels(){
    const map = {
      color: "Color palette",
      rename: "Rename car",
      duplicate: "Duplicate car",
      delete: "Delete car"
    };
    const items = $$("#kebab-popover .item");
    items.forEach(btn => {
      const act = btn.dataset.action;
      if (map[act]) btn.textContent = map[act];
    });
  }

  // ---------- SPENDING (Receipts) ----------
  const purchaseForm = $("#purchase-form");
  const purchaseCarSel = $("#purchase-car");
  const purchaseCatSel = $("#purchase-category");
  const purchasePart = $("#purchase-part");
  const purchaseVendor = $("#purchase-vendor");
  const purchasePrice = $("#purchase-price");
  const btnResetPurchase = $("#btn-reset-purchase");

  function ensureReceiptsUI(){
    if ($("#receipts-wrap")) return;
    const wrap = document.createElement("div");
    wrap.id = "receipts-wrap";
    wrap.className = "content";
    // Compact, right-aligned toolbar (no wrapping on wide screens)
    wrap.innerHTML = `
      <div class="row" style="justify-content:space-between;align-items:center;margin-top:6px;flex-wrap:nowrap;gap:10px">
        <div class="help" id="receipts-summary" style="white-space:nowrap">Receipts: 0 • Total: $0.00</div>
        <div class="row" style="gap:8px;flex-wrap:nowrap">
          <button class="ghost" id="btn-export-csv" title="Download CSV">Export CSV</button>
          <button class="ghost" id="btn-clear-receipts" title="Remove all receipts">Clear All</button>
        </div>
      </div>
      <div style="margin-top:8px;overflow:auto">
        <table id="receipts-table">
          <thead>
            <tr>
              <th>Date</th><th>Car</th><th>Category</th><th>Part</th><th>Vendor</th><th>Price</th><th>Actions</th>
            </tr>
          </thead>
          <tbody id="receipts-tbody"></tbody>
        </table>
      </div>
    `;
    $("#spending .card").appendChild(wrap);

    $("#btn-clear-receipts").addEventListener("click", () => {
      if (!confirm("Clear ALL receipts?")) return;
      purchases = [];
      savePurchases();
      renderAll();
    });

    $("#btn-export-csv").addEventListener("click", exportCSV);
  }

  function wirePartsPrefill(){
    $("#parts-grid")?.addEventListener("dblclick", (e)=>{
      const tile = e.target.closest(".tile");
      if (!tile) return;
      const name = tile.textContent.trim();
      const cats = (tile.getAttribute("data-cat") || "").split(",").map(s=>s.trim()).filter(Boolean);
      if (currentCarId) purchaseCarSel.value = currentCarId;
      if (cats.length) {
        const opt = Array.from(purchaseCatSel.options).find(o=>o.value===cats[0]) ? cats[0] : "Engine";
        purchaseCatSel.value = opt;
      }
      purchasePart.value = name;
      location.hash = "#spending";
    });
  }

  // ---------- CALCS ----------
  const catKeys = Object.keys(barMap);

  function totalsForCar(carId){
    const items = purchases.filter(p => p.carId === carId);
    const totals = { overall: 0 };
    catKeys.forEach(k => totals[k] = 0);
    for (const p of items) {
      const price = Number(p.price || 0);
      totals.overall += price;
      if (totals[p.category] != null) totals[p.category] += price;
    }
    return totals;
  }

  // ---------- RENDER ----------
  function renderCarSelects(){
    purchaseCarSel.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const c of cars) {
      const opt = document.createElement("option");
      opt.value = c.id; opt.textContent = c.name || `${c.make||""} ${c.model||""}`.trim() || "Untitled Car";
      frag.appendChild(opt);
    }
    purchaseCarSel.appendChild(frag);
    if (currentCarId && getCarById(currentCarId)) purchaseCarSel.value = currentCarId;
  }

  function renderPurchaseCategorySelect(){
    const cats = ["Engine","Suspension","Wheels","Brakes","Drivetrain","Exterior","Interior","Electronics","Fluids","Exhaust","Intake","Other"];
    purchaseCatSel.innerHTML = cats.map(c => `<option>${c}</option>`).join("");
  }

  function renderCarsTable(){
    carsTableBody.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const c of cars) {
      const t = totalsForCar(c.id);
      const spent = t.overall;
      const left = Math.max(0, Number(c.budget||0) - spent);
      const tr = document.createElement("tr");
      if (c.id === currentCarId) tr.classList.add("selected");
      tr.innerHTML = `
        <td>
          <div class="car-label">${c.name || `${c.make||""} ${c.model||""}`.trim() || "Untitled Car"}</div>
          <div class="car-color-line" style="background:${c.color||'#cbd5e1'}"></div>
        </td>
        <td>${c.year||"-"}</td>
        <td>${c.type||"-"}</td>
        <td>${formatMoney(c.budget||0, c.currency||"USD")}</td>
        <td>${c.currency||"USD"}</td>
        <td>${formatMoney(spent, c.currency||"USD")}</td>
        <td>${formatMoney(left, c.currency||"USD")}</td>
        <td class="actions-cell">
          <button class="kebab" data-car-id="${c.id}">⋮</button>
          <!-- Select button gets .select-btn and .active when current -->
          <button class="ghost select-btn ${c.id===currentCarId ? 'active' : ''}" data-act="select" data-car-id="${c.id}">Select</button>
        </td>
      `;
      frag.appendChild(tr);
    }
    carsTableBody.appendChild(frag);
  }

  function renderRingAndBars(){
    const car = getCarById(currentCarId);
    currentCarNameEl.textContent = car ? (car.name || `${car.make||""} ${car.model||""}`.trim() || "Selected car") : "No car selected";
    const budget = Number(car?.budget || 0);
    if (Number.isFinite(budgetTarget.valueAsNumber)) {
      budgetTarget.value = budget;
    }
    const t = car ? totalsForCar(car.id) : {overall:0};
    const used = t.overall || 0;
    const pct = budget ? Math.min(100, Math.round(used*100/budget)) : 0;
    ringPct.textContent = `${pct}%`;
    const C = 2*Math.PI*54;
    ringFg.style.strokeDasharray = String(C);
    ringFg.style.strokeDashoffset = String(C * (1 - pct/100));

    Object.keys(barMap).forEach(k=>{
      const fill = barMap[k].fill, lbl = barMap[k].label;
      const val = (t[k] || 0);
      const w = budget ? Math.min(100, (val*100)/budget) : 0;
      fill.style.width = w + "%";
      lbl.textContent = car ? formatMoney(val, car.currency) : formatMoney(val);
    });
  }

  function renderReceipts(){
    ensureReceiptsUI();
    const tbody = $("#receipts-tbody");
    const sumEl = $("#receipts-summary");
    tbody.innerHTML = "";

    let list = purchases.slice().sort((a,b)=> new Date(b.date) - new Date(a.date));
    const frag = document.createDocumentFragment();
    let total = 0;
    for (const p of list) {
      total += Number(p.price || 0);
      const tr = document.createElement("tr");
      // No .row-highlight class -> removes blue boxes
      tr.innerHTML = `
        <td>${new Date(p.date).toLocaleDateString()}</td>
        <td>${p.carName || "-"}</td>
        <td>${p.category || "-"}</td>
        <td>${p.part || "-"}</td>
        <td>${p.vendor || "-"}</td>
        <td>${formatMoney(p.price, p.currency || "USD")}</td>
        <td><button class="ghost" data-del="${p.id}">Delete</button></td>
      `;
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    const carCurrency = getCarById(currentCarId)?.currency || "USD";
    sumEl.textContent = `Receipts: ${list.length} • Total: ${formatMoney(total, carCurrency)}`;

    tbody.addEventListener("click", (e)=>{
      const id = e.target.getAttribute("data-del");
      if (!id) return;
      purchases = purchases.filter(x => x.id !== id);
      savePurchases();
      renderAll();
    }, { once:true });
  }

  function renderAll(){
    renderCarSelects();
    renderPurchaseCategorySelect();
    renderCarsTable();
    renderRingAndBars();
    renderReceipts();
    sanitizeKebabMenuLabels();
  }

  // ---------- GARAGE EVENTS ----------
  // Reliable Select button via table-level delegation
  carsTable.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act='select']");
    if (btn && carsTable.contains(btn)) {
      const id = btn.getAttribute("data-car-id");
      if (!id) return;
      currentCarId = id;
      saveUI();
      renderAll(); // re-renders and toggles .active on the right button
    }
  });

  // Kebab menu actions (use currently opened kebab row if available; fallback to current car)
  document.addEventListener("car:rename", ()=>{
    const id = document.querySelector(".kebab[data-car-id]")?.dataset.carId || currentCarId;
    const car = getCarById(id);
    if (!car) return;
    const nv = prompt("Rename car:", car.name || `${car.make||""} ${car.model||""}`.trim());
    if (nv!=null) { car.name = nv.trim(); saveCars(); renderAll(); }
  });
  document.addEventListener("car:duplicate", ()=>{
    const id = document.querySelector(".kebab[data-car-id]")?.dataset.carId || currentCarId;
    const car = getCarById(id);
    if (!car) return;
    const copy = { ...car, id: uid(), name: (car.name||"Car")+" (Copy)" };
    cars.push(copy); saveCars(); renderAll();
  });
  document.addEventListener("car:delete", ()=>{
    const id = document.querySelector(".kebab[data-car-id]")?.dataset.carId || currentCarId;
    const car = getCarById(id);
    if (!car) return;
    if (!confirm(`Delete "${car.name || 'car'}"? This removes linked receipts too.`)) return;
    cars = cars.filter(c => c.id !== car.id);
    purchases = purchases.filter(p => p.carId !== car.id);
    if (currentCarId === car.id) currentCarId = cars[0]?.id || null;
    saveCars(); savePurchases(); saveUI(); renderAll();
  });

  btnClearCars?.addEventListener("click", ()=>{
    if (!confirm("Remove ALL cars (and their receipts)?")) return;
    cars = [];
    purchases = [];
    currentCarId = null;
    saveCars(); savePurchases(); saveUI(); renderAll();
  });

  ga.addBtn?.addEventListener("click", ()=>{
    const c = {
      id: uid(),
      name: (ga.name.value || `${ga.make.value||""} ${ga.model.value||""}`.trim() || "Untitled Car"),
      year: ga.year.value.trim(),
      make: ga.make.value.trim(),
      model: ga.model.value.trim(),
      type: ga.type.value,
      currency: ga.currency.value,
      budget: Number(ga.budget.value||0),
      color: "#0ea5e9"
    };
    cars.push(c); saveCars();
    if (!currentCarId) currentCarId = c.id;
    renderAll();
    ga.name.value = ga.year.value = ga.make.value = ga.model.value = ga.budget.value = "";
  });

  carSearch?.addEventListener("keydown", (e)=>{
    if (e.key === "Enter") {
      const term = carSearch.value.toLowerCase().trim();
      const found = cars.find(c => (c.name||"").toLowerCase().includes(term) ||
                                   (c.make||"").toLowerCase().includes(term) ||
                                   (c.model||"").toLowerCase().includes(term));
      if (found) { currentCarId = found.id; saveUI(); renderAll(); }
    }
  });

  budgetTarget?.addEventListener("change", ()=>{
    const car = getCarById(currentCarId);
    if (!car) return;
    car.budget = Number(budgetTarget.value || 0);
    saveCars(); renderRingAndBars(); renderCarsTable();
  });

  btnAddExpense?.addEventListener("click", ()=>{
    const car = getCarById(currentCarId);
    if (!car) { alert("Select a car first."); return; }
    const amt = Number(expenseInput.value || 0);
    const cat = catSelect.value || "Engine";
    if (!(amt>0)) { alert("Enter a valid amount."); return; }
    const rec = {
      id: uid(),
      date: new Date().toISOString(),
      carId: car.id,
      carName: car.name || `${car.make||""} ${car.model||""}`.trim(),
      category: cat,
      part: "Manual expense",
      vendor: "",
      price: amt,
      currency: car.currency||"USD"
    };
    purchases.push(rec); savePurchases(); expenseInput.value = "";
    renderAll();
  });

/* ===================== MARKETPLACE TAB ===================== */
(() => {
  const $  = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  // ---------- Elements ----------
  const root      = $("#market");
  const resultsEl = $("#market-results");
  const qInput    = $("#market-search");
  const regionSel = $("#market-region");
  const locBtn    = $("#btn-use-location");

  if (!root) return; // safety

  // ---------- Mock inventory (you can swap with live data later) ----------
  const inventory = [
    {id:'p1', name:'Cold Air Intake', cats:['Engine','Intake'], vendor:'GripKing',     price:299, ship:25, rating:4.6, region:'US', lat:34.05, lng:-118.24, img:'Intake', history:[420,380,349,329,319,299]},
    {id:'p2', name:'Cold Air Intake', cats:['Engine','Intake'], vendor:'AirMaxx',      price:289, ship:35, rating:4.2, region:'US', lat:36.16, lng:-115.14, img:'Intake', history:[399,360,340,335,310,289]},
    {id:'p3', name:'Performance Pads',cats:['Brakes'],          vendor:'BrakePro',     price:189, ship:10, rating:4.8, region:'AU', lat:-33.87,lng:151.21,  img:'Pads',   history:[220,220,210,205,195,189]},
    {id:'p4', name:'Performance Pads',cats:['Brakes'],          vendor:'RotorHaus',    price:219, ship: 0, rating:4.4, region:'EU', lat:52.52, lng:13.40,  img:'Pads',   history:[260,245,240,239,230,219]},
    {id:'p5', name:'Coilovers',        cats:['Suspension'],     vendor:'StreetFlex',   price:899, ship:40, rating:4.5, region:'US', lat:40.71,lng:-74.00,  img:'Coilovers', history:[1100,1040,999,975,940,899]},
    {id:'p6', name:'Coilovers',        cats:['Suspension'],     vendor:'TrackSpec',    price:859, ship:60, rating:4.7, region:'EU', lat:51.50,lng:-0.12,   img:'Coilovers', history:[1200,1100,1000,980,900,859]},
    {id:'p7', name:'Wireless CarPlay', cats:['Electronics'],    vendor:'DashLink',     price:139, ship: 0, rating:4.1, region:'US', lat:41.88,lng:-87.62,  img:'CarPlay', history:[199,189,169,159,149,139]},
    {id:'p8', name:'19" Forged Wheels',cats:['Wheels'],         vendor:'ForgeWorks',   price:2199,ship:90, rating:4.9, region:'AU', lat:-37.81,lng:144.96, img:'Wheels', history:[2600,2490,2390,2290,2250,2199]},
    {id:'p9', name:'Dash Cam',         cats:['Electronics'],    vendor:'RoadEye',      price:119, ship: 0, rating:4.0, region:'EU', lat:48.85,lng:2.35,    img:'DashCam', history:[180,160,150,140,129,119]},
    {id:'p10',name:'Intercooler',      cats:['Engine'],         vendor:'CoolWorks',    price:699, ship:50, rating:4.6, region:'EU', lat:50.11,lng:8.68,    img:'Intercooler', history:[899,850,820,780,740,699]},
    {id:'p11',name:'Slotted Rotors',   cats:['Brakes'],         vendor:'RotorHaus',    price:329, ship: 0, rating:4.5, region:'EU', lat:52.52,lng:13.40,   img:'Rotors', history:[420,399,380,360,340,329]},
  ];

  // ---------- State ----------
  const state = {
    q: "", region: "auto", userLoc: null,
    compare: new Map(),
    page: 1, per: 9
  };

  // ---------- Utils ----------
  const distanceKm = (a,b)=>{
    if(!a||!b) return Infinity;
    const R=6371, toRad=x=>x*Math.PI/180;
    const dLat=toRad(b.lat-a.lat), dLng=toRad(b.lng-a.lng);
    const s1=Math.sin(dLat/2), s2=Math.sin(dLng/2);
    const A=s1*s1 + Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*s2*s2;
    return 2*R*Math.asin(Math.sqrt(A));
  };
  const starStr = r => {
    const f=Math.floor(r), half=r-f>=.5;
    return "★".repeat(f) + (half?"½":"") + "☆".repeat(Math.max(0,5-f-(half?1:0)));
  };
  const bestByName = (items)=>{
    const m=new Map();
    items.forEach(it=>{
      const key=it.name, total=it.price + (it.ship||0);
      if(!m.has(key) || total < m.get(key).total){ m.set(key,{id:it.id,total}); }
    });
    return m;
  };

  // ---------- Compute ----------
  function compute(){
    let items = inventory
      .filter(it => state.region==='auto' ? true : it.region===state.region)
      .filter(it => !state.q ? true :
        (it.name+' '+it.vendor+' '+it.cats.join(' ')).toLowerCase().includes(state.q));
    // decorate with distance
    items = items.map(it => state.userLoc ? ({...it, distance: distanceKm(state.userLoc, {lat:it.lat,lng:it.lng})}) : it);
    // sort (best: rating desc, then total asc)
    items.sort((a,b)=> (b.rating-a.rating) || ((a.price+(a.ship||0)) - (b.price+(b.ship||0))));
    const best = bestByName(items);
    const end = Math.min(state.page*state.per, items.length);
    return { items: items.slice(0,end), total: items.length, hasMore: end<items.length, best };
  }

  // ---------- Sparkline (tiny price trend) ----------
  function drawSpark(el, series=[10,9,8,7,6,5]){
    const c = document.createElement("canvas");
    el.innerHTML = ""; el.appendChild(c);
    const W = c.width = el.clientWidth || 160;
    const H = c.height = el.clientHeight || 34;
    const pad=4, ctx=c.getContext('2d');
    const min=Math.min(...series), max=Math.max(...series);
    const x=i=> pad + (W-2*pad)*(i/(series.length-1));
    const y=v=> H-pad - (H-2*pad)*((v-min)/((max-min)||1));
    // area
    ctx.beginPath();
    series.forEach((v,i)=> i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v)));
    ctx.lineTo(x(series.length-1),H-pad); ctx.lineTo(x(0),H-pad); ctx.closePath();
    const g=ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'rgba(13,99,255,.24)'); g.addColorStop(1,'rgba(13,99,255,.06)');
    ctx.fillStyle=g; ctx.fill();
    // line
    ctx.beginPath();
    series.forEach((v,i)=> i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v)));
    ctx.lineWidth=2; ctx.strokeStyle='#0D63FF'; ctx.stroke();
  }

  // ---------- Render ----------
  function render(){
    const {items, total, hasMore, best} = compute();
    resultsEl.innerHTML = "";

    items.forEach(it=>{
      const totalPrice = it.price + (it.ship||0);
      const card = document.createElement("div");
      card.className = "result-card";
      if(best.get(it.name)?.id === it.id) card.dataset.best = "true";

      // header-ish
      const title = document.createElement("div");
      title.style.display='flex'; title.style.justifyContent='space-between'; title.style.alignItems='center';
      title.innerHTML = `<strong>${it.name}</strong><span class="help">${it.vendor}</span>`;

      // meta line
      const meta = document.createElement("div");
      meta.className = "help";
      const distText = (Number.isFinite(it.distance) ? `${Math.round(it.distance)} km • ` : "");
      meta.textContent = `${distText}${it.region} • ${starStr(it.rating)} • ${it.ship ? ('Ship $'+it.ship) : 'Free ship'}`;

      // price + tiny spark
      const price = document.createElement("div");
      price.innerHTML = `<div style="font-weight:900;font-size:18px">$${totalPrice.toFixed(2)} <span class="help" style="margin-left:6px;text-decoration:line-through">$${(totalPrice*1.12).toFixed(0)}</span></div>`;
      const spark = document.createElement("div"); spark.style.height='34px'; spark.style.border='1px solid var(--line)'; spark.style.borderRadius='8px'; spark.style.marginTop='6px'; spark.style.background='#fff';

      // actions
      const actions = document.createElement("div");
      actions.className = "actions";
      const btnAdd = document.createElement("button"); btnAdd.className='btn'; btnAdd.textContent='Add to Spending';
      btnAdd.addEventListener('click', ()=>{
        document.dispatchEvent(new CustomEvent('spending:add', {
          detail:{ car:null, category:it.cats[0]||'Engine', part:it.name, vendor:it.vendor, price: totalPrice }
        }));
        btnAdd.textContent='Added ✓'; setTimeout(()=> btnAdd.textContent='Add to Spending', 1200);
      });
      const btnBest = document.createElement("button"); btnBest.className='btn btn-outline'; btnBest.textContent='Find Best Deals';
      btnBest.addEventListener('click', ()=>{
        // simple: scroll to first “Best Deal” badge for this name
        const first = Array.from(resultsEl.querySelectorAll('.result-card[data-best="true"]'))
          .find(el => el.querySelector('strong')?.textContent === it.name);
        if(first) first.scrollIntoView({behavior:'smooth', block:'center'});
      });
      const btnMaps = document.createElement("button"); btnMaps.className='btn'; btnMaps.textContent='Open in Maps';
      btnMaps.addEventListener('click', ()=> window.open(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(it.vendor)}`, '_blank'
      ));
      const btnCmp = document.createElement("button"); btnCmp.className='btn btn-ghost fullrow'; btnCmp.textContent='Compare Vendors';
      btnCmp.addEventListener('click', ()=> toggleCompare(it));

      actions.append(btnAdd, btnBest, btnMaps, btnCmp);

      card.append(title, meta, price, spark, actions);
      resultsEl.appendChild(card);

      // draw sparkline after in DOM
      requestAnimationFrame(()=> drawSpark(spark, it.history||[10,9,8,7,6,5]));
    });

    // simple pager
    let pager = root.querySelector('#market-pager');
    if (!pager) {
      pager = document.createElement('div');
      pager.id = 'market-pager';
      pager.style.display='flex'; pager.style.justifyContent='center'; pager.style.marginTop='10px';
      const btn = document.createElement('button'); btn.className='btn btn-outline'; btn.id='market-more'; btn.textContent='Show more';
      pager.appendChild(btn);
      root.querySelector('.content')?.appendChild(pager);
      btn.addEventListener('click', ()=>{ state.page++; render(); });
    }
    pager.style.display = hasMore ? 'flex' : 'none';

    // let your CSS tweak the buttons if needed
    document.dispatchEvent(new CustomEvent('market:decorateButtons', { detail:{ container: resultsEl }}));
  }

  // ---------- Compare tray (super lightweight) ----------
  function ensureCompareTray(){
    let tray = document.getElementById('market-compare-tray');
    if (tray) return tray;
    tray = document.createElement('div');
    tray.id = 'market-compare-tray';
    tray.style.position='sticky'; tray.style.bottom='0'; tray.style.zIndex='30';
    tray.style.display='none';
    tray.innerHTML = `
      <div style="margin:12px auto 0;max-width:1100px;background:#0f172a;color:#fff;border-radius:14px;padding:10px 12px;border:1px solid #1f2937;box-shadow:0 16px 40px rgba(0,0,0,.35)">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <strong>Compare</strong>
          <div id="market-cmp-chips" style="display:flex;gap:8px;flex-wrap:wrap"></div>
          <div style="margin-left:auto;display:flex;gap:8px">
            <button class="btn btn-outline" id="market-cmp-clear">Clear</button>
            <button class="btn" id="market-cmp-open">Open comparison</button>
          </div>
        </div>
      </div>`;
    root.appendChild(tray);

    tray.querySelector('#market-cmp-clear').addEventListener('click', ()=>{ state.compare.clear(); renderCompare(); });
    tray.querySelector('#market-cmp-open').addEventListener('click', ()=>{
      if(!state.compare.size) return;
      const rows=[...state.compare.values()].map(it=>`<tr><td>${it.name}</td><td>${it.vendor}</td><td>${it.cats.join(', ')}</td><td>$${(it.price+(it.ship||0)).toFixed(2)}</td><td>${it.region}</td><td>${it.rating}</td></tr>`).join('');
      const html=`<style>body{font:14px system-ui;margin:0;background:#fff;color:#0b1220} table{border-collapse:collapse;width:100%} th,td{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left} thead{background:#f8fafc;font-weight:900}</style>
        <table><thead><tr><th>Part</th><th>Vendor</th><th>Category</th><th>Total</th><th>Region</th><th>Rating</th></tr></thead><tbody>${rows}</tbody></table>`;
      const w=window.open('', '_blank', 'width=820,height=520'); w.document.write(html);
    });
    return tray;
  }
  function toggleCompare(it){
    if(state.compare.has(it.id)) state.compare.delete(it.id); else state.compare.set(it.id,it);
    renderCompare();
  }
  function renderCompare(){
    const tray = ensureCompareTray();
    const chips = tray.querySelector('#market-cmp-chips');
    chips.innerHTML='';
    [...state.compare.values()].forEach(it=>{
      const c=document.createElement('div');
      c.style.cssText='background:#111827;border:1px solid #374151;border-radius:999px;padding:6px 10px;display:flex;gap:8px;align-items:center';
      c.innerHTML=`<span><strong>${it.name}</strong> • ${it.vendor} • $${(it.price+(it.ship||0)).toFixed(0)}</span>`;
      const x=document.createElement('button'); x.className='btn btn-ghost'; x.textContent='✕';
      x.addEventListener('click', ()=>{ state.compare.delete(it.id); renderCompare(); });
      c.appendChild(x); chips.appendChild(c);
    });
    tray.style.display = state.compare.size ? 'block' : 'none';
  }

  // ---------- Events ----------
  qInput?.addEventListener('input', e=>{ state.q = e.target.value.trim().toLowerCase(); state.page=1; render(); });
  regionSel?.addEventListener('change', e=>{ state.region = e.target.value; state.page=1; render(); });

  locBtn?.addEventListener('click', ()=>{
    if (!navigator.geolocation) { alert('Geolocation not supported'); return; }
    navigator.geolocation.getCurrentPosition(
      pos=>{ state.userLoc = {lat:pos.coords.latitude, lng:pos.coords.longitude}; locBtn.textContent='Location on ✓'; render(); },
      _=> alert('Could not get your location'),
      {enableHighAccuracy:false, timeout:8000}
    );
  });

  // (Optional) let your Spending tab consume marketplace adds
  // Example:
  // document.addEventListener('spending:add', e => console.log('spending:add', e.detail));

  // ---------- Initial render when tab first opens ----------
  // If your tab system hides #market initially, re-render on hashchange when it becomes visible.
  const renderIfMarket = ()=> { if (location.hash==="#market") render(); };
  window.addEventListener('hashchange', renderIfMarket);
  // First time:
  renderIfMarket();
})();




  // ---------- RECEIPTS EVENTS ----------
  function exportCSV(){
    const rows = [["Date","Car","Category","Part","Vendor","Price","Currency"]];
    purchases.forEach(p=>{
      rows.push([
        new Date(p.date).toISOString(),
        p.carName||"",
        p.category||"",
        p.part||"",
        p.vendor||"",
        (Number(p.price||0)).toFixed(2),
        p.currency||"USD"
      ]);
    });
    const csv = rows.map(r => r.map(v=>{
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s;
    }).join(",")).join("\n");
    const blob = new Blob([csv], {type:"text/csv"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "carbuildr_receipts.csv";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  purchaseForm?.addEventListener("submit", (e)=>{
    e.preventDefault();
    const carId = purchaseCarSel.value || currentCarId;
    const car = getCarById(carId);
    if (!car) { alert("Please choose a car."); return; }
    const rec = {
      id: uid(),
      date: new Date().toISOString(),
      carId: car.id,
      carName: car.name || `${car.make||""} ${car.model||""}`.trim(),
      category: purchaseCatSel.value || "Engine",
      part: purchasePart.value.trim(),
      vendor: purchaseVendor.value.trim(),
      price: Number(purchasePrice.value || 0),
      currency: car.currency || "USD"
    };
    if (!(rec.part && rec.price>0)) { alert("Enter part and a valid price."); return; }
    purchases.push(rec); savePurchases();
    purchasePart.value = ""; purchaseVendor.value = ""; purchasePrice.value = "";
    renderAll();
  });

  btnResetPurchase?.addEventListener("click", ()=>{
    purchasePart.value = ""; purchaseVendor.value = ""; purchasePrice.value = "";
  });

  // ---------- INIT ----------
  if (!cars.length) {
    const demo = { id: uid(), name:"Demo Build", year:"2020", make:"BMW", model:"M2", type:"Modern", currency:"USD", budget: 5000, color:"#0ea5e9" };
    cars.push(demo);
    currentCarId = demo.id;
    saveCars(); saveUI();
  } else if (!currentCarId || !getCarById(currentCarId)) {
    currentCarId = cars[0].id; saveUI();
  }

  sanitizeKebabMenuLabels();
  wirePartsPrefill();
  renderAll();
})();
