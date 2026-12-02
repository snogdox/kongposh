# Kongposh — Kashmiri Saffron, Pashmina & Heritage Crafts

Zero-dependency, ₹0-cost Node.js backend + luxury storefront + Atelier Admin Dashboard.

## Quick Start (No `npm install` Needed)

Run inside `c:\Users\moomin manzoor\Desktop\kart`:

```powershell
node server.js
```

Then open:
- **Storefront:** http://localhost:4000
- **Atelier Admin Dashboard:** http://localhost:4000/admin
  - Default Admin Login: `admin@kongposh.in` / `kongposh2026!`

## API Endpoints
- `GET /api/health` — Backend & database health check
- `GET /api/products?q=&category=` — Catalog & search
- `GET /api/batches/:code` — GI Batch Authenticity verification (`PK-24`, `KP-24`, `KP-SHAWL-09`)
- `POST /api/orders` — Server-verified checkout, GST calculation & stock deduction
- `GET /api/orders/track?orderId=` — Live order tracking & dispatch timeline
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/admin/overview`, `PATCH /api/admin/orders/:id/status`, `PATCH /api/admin/products/:id/stock`

## Run Automated API Test
With `node server.js` running in one terminal, run:
```powershell
node scripts/test-backend.js
```
