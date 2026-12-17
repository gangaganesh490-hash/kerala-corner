const express = require("express");
const path = require("path");
const db = require("./db");

const app = express();
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

// Each browser gets a random session id (sent as X-Session-Id) that scopes its cart and orders.
app.use("/api", (req, res, next) => {
  const sid = req.get("X-Session-Id");
  if (!sid || !/^[\w-]{8,64}$/.test(sid)) return res.status(400).json({ error: "Missing or invalid X-Session-Id" });
  req.sid = sid;
  next();
});

const wrap = fn => (req, res) => {
  try { fn(req, res); } catch (e) { console.error(e); res.status(500).json({ error: "Server error" }); }
};

/* ---------- Products ---------- */
app.get("/api/categories", wrap((req, res) => {
  res.json(db.prepare("SELECT DISTINCT category FROM products ORDER BY category").all().map(r => r.category));
}));

app.get("/api/products", wrap((req, res) => {
  const { search = "", category = "", sort = "" } = req.query;
  const order = { lo: "price ASC", hi: "price DESC", rate: "rating DESC" }[sort] || "id ASC";
  const rows = db.prepare(`
    SELECT * FROM products
    WHERE (@cat = '' OR category = @cat)
      AND (name LIKE @q OR description LIKE @q)
    ORDER BY ${order}`).all({ cat: String(category), q: `%${String(search)}%` });
  res.json(rows);
}));

app.get("/api/products/:id", wrap((req, res) => {
  const p = db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id);
  p ? res.json(p) : res.status(404).json({ error: "Product not found" });
}));

/* ---------- Cart ---------- */
const getCart = sid => {
  const items = db.prepare(`
    SELECT p.id, p.name, p.price, p.emoji, c.qty
    FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.session_id = ? ORDER BY p.id`).all(sid);
  return { items, total: items.reduce((s, i) => s + i.price * i.qty, 0) };
};

app.get("/api/cart", wrap((req, res) => res.json(getCart(req.sid))));

// Add or change a quantity by `delta` (default 1); quantity reaching 0 removes the line.
app.post("/api/cart", wrap((req, res) => {
  const productId = Number(req.body.productId);
  const delta = Number.isInteger(req.body.delta) ? req.body.delta : 1;
  const product = db.prepare("SELECT id, stock FROM products WHERE id = ?").get(productId);
  if (!product) return res.status(404).json({ error: "Product not found" });
  const cur = db.prepare("SELECT qty FROM cart_items WHERE session_id=? AND product_id=?").get(req.sid, productId);
  const qty = Math.min((cur?.qty || 0) + delta, product.stock);
  if (qty <= 0) db.prepare("DELETE FROM cart_items WHERE session_id=? AND product_id=?").run(req.sid, productId);
  else db.prepare(`INSERT INTO cart_items (session_id, product_id, qty) VALUES (?,?,?)
                   ON CONFLICT(session_id, product_id) DO UPDATE SET qty = excluded.qty`).run(req.sid, productId, qty);
  res.json(getCart(req.sid));
}));

/* ---------- Orders ---------- */
app.post("/api/orders", wrap((req, res) => {
  const customer = String(req.body.customer || "").trim().slice(0, 100);
  const address = String(req.body.address || "").trim().slice(0, 300);
  if (!customer || !address) return res.status(400).json({ error: "Name and address are required" });
  const cart = getCart(req.sid);
  if (!cart.items.length) return res.status(400).json({ error: "Cart is empty" });

  // Price is always computed on the server from the database, never trusted from the client.
  const place = db.tx(() => {
    const { lastInsertRowid: id } = db.prepare("INSERT INTO orders (session_id, customer, address, total) VALUES (?,?,?,?)")
      .run(req.sid, customer, address, cart.total);
    const insItem = db.prepare("INSERT INTO order_items (order_id, product_id, name, price, qty) VALUES (?,?,?,?,?)");
    const dec = db.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?");
    for (const i of cart.items) {
      if (dec.run(i.qty, i.id, i.qty).changes === 0) throw new Error("OUT_OF_STOCK:" + i.name);
      insItem.run(id, i.id, i.name, i.price, i.qty);
    }
    db.prepare("DELETE FROM cart_items WHERE session_id = ?").run(req.sid);
    return id;
  });
  try { res.status(201).json({ id: Number(place()), total: cart.total }); }
  catch (e) {
    if (String(e.message).startsWith("OUT_OF_STOCK:")) return res.status(409).json({ error: e.message.split(":")[1] + " is out of stock" });
    throw e;
  }
}));

app.get("/api/orders", wrap((req, res) => {
  const orders = db.prepare("SELECT * FROM orders WHERE session_id = ? ORDER BY id DESC").all(req.sid);
  const items = db.prepare("SELECT name, qty, price FROM order_items WHERE order_id = ?");
  res.json(orders.map(o => ({ ...o, items: items.all(o.id) })));
}));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Kerala Corner running at http://localhost:${PORT}`));
