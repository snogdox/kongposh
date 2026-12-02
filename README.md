# Kongposh — Kashmiri Saffron, Pashmina & Heritage Crafts

Zero-dependency, ₹0-cost Node.js backend + luxury storefront + Atelier Admin Dashboard + **Supabase PostgreSQL**.

## 1. Connect Supabase (Free Tier — ₹0)

1. Create a free project at **https://supabase.com**.
2. Open **SQL Editor** in your Supabase Dashboard, paste the contents of `supabase/schema.sql`, and click **Run**.
3. Go to **Project Settings → API**, copy your credentials into `.env`:
   ```env
   SUPABASE_URL=https://your-project-id.supabase.co
   SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```

*(If `SUPABASE_URL` is left blank, Kongposh automatically runs on local `data/db.json` fallback so development never breaks.)*

## 2. Start Locally (No `npm install` Needed)

Run inside `c:\Users\moomin manzoor\Desktop\kart`:

```powershell
node server.js
```

Then open:
- **Storefront:** http://localhost:4000
- **Atelier Admin Dashboard:** http://localhost:4000/admin (`admin@kongposh.in` / `kongposh2026!`)
- **Database Status Check:** http://localhost:4000/api/health (`"database": "supabase"` once configured)

## 3. Run Automated API Test
With `node server.js` running in one terminal, run:
```powershell
node scripts/test-backend.js
```
