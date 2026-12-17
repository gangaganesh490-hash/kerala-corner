# Kerala Corner – Responsive E-Commerce Website

Full-stack demo: **Express** REST API + **SQLite** database + responsive **vanilla HTML/CSS/JS** frontend.
public webpage link
https://kerala-corner.onrender.com

## Run
```bash
npm install
npm start        # http://localhost:3000
```
Requires Node.js 18+. The database file `store.db` is created and seeded automatically on first run.

## Structure
```
server.js        Express app and REST API
db.js            SQLite schema + seed data
public/          Frontend (index.html, style.css, app.js)
```

## API (all routes need an `X-Session-Id` header; the frontend generates one per browser)
| Method | Route | Purpose |
|---|---|---|
| GET | /api/products?search=&category=&sort=lo\|hi\|rate | List/filter/sort products |
| GET | /api/products/:id | Product detail |
| GET | /api/categories | Category list |
| GET | /api/cart | Current cart |
| POST | /api/cart `{productId, delta}` | Add/remove quantity |
| POST | /api/orders `{customer, address}` | Checkout (transactional, decrements stock) |
| GET | /api/orders | Order history |

## Concepts demonstrated
- **Responsive UI:** CSS Grid `auto-fill`, wrapping header, drawer and modal, fluid type with `clamp()`, dark mode via `prefers-color-scheme`.
- **Frontend logic:** debounced search, filters, sorting, cart state synced with the server.
- **Database:** normalized tables with foreign keys, prepared statements (no SQL injection), server-side price calculation, and a transaction for checkout.
