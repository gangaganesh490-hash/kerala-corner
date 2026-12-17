const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const inr = n => "₹" + Number(n).toLocaleString("en-IN");

// Anonymous per-browser session id; the server uses it to scope cart and orders.
let sid = localStorage.getItem("kc-sid");
if (!sid) { sid = crypto.randomUUID(); localStorage.setItem("kc-sid", sid); }

async function api(path, opts = {}) {
  const res = await fetch("/api" + path, {
    ...opts,
    headers: { "Content-Type": "application/json", "X-Session-Id": sid },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

let cat = "", cart = { items: [], total: 0 }, products = [], toastT;
const toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2000); };

async function loadProducts() {
  const qs = new URLSearchParams({ search: $("#q").value.trim(), category: cat, sort: $("#sort").value });
  products = await api("/products?" + qs);
  $("#result").textContent = products.length + " product" + (products.length === 1 ? "" : "s");
  $("#grid").innerHTML = products.length ? products.map(p => `
    <article class="card"><div class="pic" style="background:${esc(p.color)}" data-view="${p.id}">${esc(p.emoji)}</div>
    <div class="info"><h3>${esc(p.name)}</h3><span class="muted">★ ${p.rating} · ${esc(p.category)}</span>
    <div class="row"><span class="price">${inr(p.price)}</span><button class="btn" data-add="${p.id}">Add</button></div></div></article>`).join("")
    : `<div class="empty" style="grid-column:1/-1">No products match your search.</div>`;
}
async function loadCategories() {
  const cats = ["", ...(await api("/categories"))];
  $("#cats").innerHTML = cats.map(c => `<button class="chip ${c === cat ? "on" : ""}" data-cat="${esc(c)}">${c || "All"}</button>`).join("");
}
async function loadCart() {
  cart = await api("/cart");
  $("#count").textContent = cart.items.reduce((a, i) => a + i.qty, 0);
  renderCart();
}
function renderCart() {
  if (!cart.items.length) { $("#cartBody").innerHTML = `<div class="empty">Your cart is empty.</div>`; return; }
  $("#cartBody").innerHTML = cart.items.map(i => `
    <div class="line"><span class="e">${esc(i.emoji)}</span><div class="t"><div>${esc(i.name)}</div><span class="muted">${inr(i.price)}</span></div>
    <div class="qty"><button data-d="-1" data-id="${i.id}" aria-label="Decrease">−</button>${i.qty}<button data-d="1" data-id="${i.id}" aria-label="Increase">+</button></div></div>`).join("") +
    `<div class="total"><span>Total</span><span>${inr(cart.total)}</span></div>
    <input class="field" id="cn" placeholder="Full name" autocomplete="name">
    <input class="field" id="ca" placeholder="Delivery address" autocomplete="street-address">
    <button class="btn" style="width:100%" id="place">Place order</button>`;
}
async function changeCart(productId, delta) {
  try { cart = await api("/cart", { method: "POST", body: { productId, delta } }); await loadCart(); }
  catch (e) { toast(e.message); }
}
async function placeOrder() {
  const customer = $("#cn").value.trim(), address = $("#ca").value.trim();
  if (!customer || !address) return toast("Please enter your name and address");
  $("#place").disabled = true;
  try {
    const o = await api("/orders", { method: "POST", body: { customer, address } });
    $("#cartO").classList.remove("open"); await loadCart(); toast("Order #" + o.id + " placed! 🎉");
  } catch (e) { toast(e.message); $("#place").disabled = false; }
}
function openModal(html) { $("#modalBody").innerHTML = html; $("#modalO").classList.add("open"); }
function viewProduct(id) {
  const p = products.find(x => x.id == id);
  openModal(`<div class="pic" style="background:${esc(p.color)};border-radius:12px;cursor:default">${esc(p.emoji)}</div>
    <h2>${esc(p.name)}</h2><p class="muted">★ ${p.rating} · ${esc(p.category)} · ${p.stock} in stock</p><p>${esc(p.description)}</p>
    <div class="total"><span>${inr(p.price)}</span></div>
    <div style="display:flex;gap:8px"><button class="btn" data-add="${p.id}" data-close>Add to cart</button><button class="btn ghost" data-close>Close</button></div>`);
}
async function showOrders() {
  openModal(`<h2 style="margin-top:0">Your orders</h2><div id="ol" class="muted">Loading…</div><button class="btn ghost" data-close>Close</button>`);
  const os = await api("/orders");
  $("#ol").innerHTML = os.length ? os.map(o => `<div class="order"><strong>Order #${o.id}</strong> · ${new Date(o.created_at + "Z").toLocaleDateString()}<br>
    <span class="muted">${o.items.map(i => esc(i.name) + " ×" + i.qty).join(", ")}</span><br>Total: <strong>${inr(o.total)}</strong><br>
    <span class="muted">Ship to ${esc(o.customer)}, ${esc(o.address)}</span></div>`).join("") : "No orders yet.";
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-cat],[data-add],[data-view],[data-d],[data-close],#place,#cartBtn,#ordersBtn"); if (!t) return;
  if (t.dataset.cat !== undefined) { cat = t.dataset.cat; loadCategories(); loadProducts(); }
  if (t.dataset.add) { changeCart(+t.dataset.add, 1); toast("Added to cart"); }
  if (t.dataset.view) viewProduct(t.dataset.view);
  if (t.dataset.d) changeCart(+t.dataset.id, +t.dataset.d);
  if (t.id === "place") placeOrder();
  if (t.id === "cartBtn") { renderCart(); $("#cartO").classList.add("open"); }
  if (t.id === "ordersBtn") showOrders();
  if (t.hasAttribute("data-close")) document.querySelectorAll(".overlay").forEach(o => o.classList.remove("open"));
});
document.querySelectorAll(".overlay").forEach(o => o.addEventListener("click", e => { if (e.target === o) o.classList.remove("open"); }));
let debounce; $("#q").addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(loadProducts, 250); });
$("#sort").addEventListener("change", loadProducts);

loadCategories(); loadProducts(); loadCart();
