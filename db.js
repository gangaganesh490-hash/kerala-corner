const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.env.DB_FILE || "store.db");
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
db.tx = fn => (...args) => {
  db.exec("BEGIN");
  try { const r = fn(...args); db.exec("COMMIT"); return r; }
  catch (e) { db.exec("ROLLBACK"); throw e; }
};

db.exec(`
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price >= 0), rating REAL DEFAULT 0,
  emoji TEXT, color TEXT, description TEXT, stock INTEGER NOT NULL DEFAULT 100
);
CREATE TABLE IF NOT EXISTS cart_items (
  session_id TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL CHECK(qty > 0), PRIMARY KEY (session_id, product_id)
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL,
  customer TEXT NOT NULL, address TEXT NOT NULL, total INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, qty INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(session_id);
`);

// Seed the catalogue on first run
if (db.prepare("SELECT COUNT(*) c FROM products").get().c === 0) {
  const seed = [
    ["Malabar Pepper (250 g)","Spices",249,4.8,"🌶️","#fde2d3","Bold, aromatic black pepper from the Wayanad hills."],
    ["Cardamom Pods (100 g)","Spices",399,4.7,"🌿","#e3f0d6","Fragrant green cardamom from Idukki, sun dried."],
    ["Cold-Pressed Coconut Oil (1 L)","Pantry",520,4.6,"🥥","#f6efe0","Traditional wood-pressed oil, pure and fresh."],
    ["Banana Chips Family Pack","Pantry",180,4.5,"🍌","#fff3b8","Crisp nendran banana chips fried in coconut oil."],
    ["Kasavu Cotton Saree","Fashion",2899,4.9,"🥻","#f9e7c4","Handloom cotton with the classic golden border."],
    ["Handwoven Coir Doormat","Home",349,4.3,"🧶","#eadcc8","Durable natural coir, made by local weavers."],
    ["Bell Metal Uruli","Home",3499,4.8,"🍯","#f2dcb0","Hand-cast decorative bowl for flowers or water."],
    ["Ayurvedic Herbal Tea","Pantry",210,4.4,"🍵","#dcefe4","Tulsi, ginger and cardamom blend for calm evenings."],
    ["Coconut Shell Craft Set","Home",699,4.2,"🥄","#ead9c2","Eco-friendly spoons and bowls, polished by hand."],
    ["Mundu Cotton Dhoti","Fashion",799,4.5,"👕","#efefef","Soft, breathable everyday wear in pure cotton."],
    ["Cashew Nuts (500 g)","Pantry",650,4.7,"🥜","#fbe6c8","Whole, crunchy cashews from Kollam."],
    ["Sandalwood Incense","Home",149,4.1,"🪔","#f1dfef","Slow-burning sticks with a warm, woody scent."],
  ];
  const ins = db.prepare("INSERT INTO products (name,category,price,rating,emoji,color,description) VALUES (?,?,?,?,?,?,?)");
  db.tx(() => seed.forEach(r => ins.run(...r)))();
}
module.exports = db;