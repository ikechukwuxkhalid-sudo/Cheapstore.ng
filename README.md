# CHEAPSTORE.NG

Professional Free Fire Diamonds e-commerce website for Nigeria.

**Stack:** Node.js + Express + EJS + JSON file database  
**Hosting:** Render Web Service with persistent Disk  
**Payments:** Manual Nigerian bank transfer + receipt upload

---

## What's new in this upgrade

- **New look:** cool cyan/violet "neon diamond" theme, animated aurora background, floating sparkles, glowing glass cards, shimmer buttons, scroll reveals, count-up numbers (all respect `prefers-reduced-motion`).
- **Live purchase notifications:** popups such as "Kel*** purchased 1,000 💎" plus a scrolling ticker on the home page. Built from **real** orders (last 14 days) and new sign-ups. Usernames are masked by default. Admin can turn the feed off or show full usernames in **Settings**.
- **Customer bell:** notification dropdown in the navbar with an unread count and a toast when your order status changes.
- **Order tracker:** animated Submitted → Verified → Delivered progress on each order.
- **Packages:** price calculator slider, optional badges (HOT, BEST VALUE...) set per package in Admin, per-1,000 rate on every card.
- **Home page:** stats strip (real delivered orders), features, how-it-works, FAQ.
- **Order form:** drag-and-drop receipt upload with preview, copy-amount button.
- **Admin console:** new sidebar with live pending badge, today's revenue, 7-day revenue chart, order-status donut, top buyers, quick actions, order search + status chips with counts, receipt viewer modal, one-click Approve / Deliver / Reject, package badges, and toggles in Settings.
- **Admin live alerts:** a toast and a short chime the moment a new order arrives (sound can be muted from the dashboard).
- **Maintenance mode now works:** when enabled, customers see a "back soon" page; the admin area stays reachable.
- **Floating WhatsApp button** (uses the support number from Settings).

New JSON API endpoints (no new dependencies): `GET /api/live-feed`, `GET /api/me/notifications`, `POST /api/me/notifications/read`, `GET /admin/api/summary` (admin only).

---

## Features

- Customer registration & login (password hashing with bcrypt)
- Diamond packages (1,000 – 50,000) with automatic pricing (base: 1,000 diamonds = ₦4,250)
- Free Fire Player ID collection
- Manual bank transfer flow with admin-editable bank details
- Payment receipt upload (images / PDF)
- Admin payment verification (approve / reject / complete)
- Customer dashboard + order tracking + notifications
- Admin dashboard with sales stats, order management, package management, customer list, website settings
- WhatsApp & Telegram support links
- JSON-only database (no MySQL / PostgreSQL / MongoDB / SQLite)

---

## Project Structure

```
All files live at the project root (flat layout, no folders):

├── server.js              # Entry point (listens on PORT, binds 0.0.0.0)
├── db.js                  # Safe atomic JSON read/write + locking
├── initDb.js              # Creates default JSON files + admin
├── auth-middleware.js     # requireAuth / requireAdmin guards
├── route-*.js             # Routes (index, api, auth, orders, dashboard, admin)
├── *.ejs                  # Views (admin-*, auth-*, orders-*, dashboard-*, partial-*)
├── style.css, main.js     # Served at /css/style.css and /js/main.js
├── package.json, render.yaml, .env.example, .gitignore
└── data/                  # Created automatically at runtime (JSON DB)
```

---

## Local Development

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env — set SESSION_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD
```

### 3. Start

```bash
npm start
# or for auto-reload: npx nodemon server.js
```

Open http://localhost:3000

Default admin (if not overridden in .env):  
**Username:** `admin`  
**Password:** `ChangeMe123!`

---

## Render Deployment (Recommended)

### Important: Persistent Storage

Render’s filesystem is **ephemeral**. JSON database files and uploaded receipts **must** live on a **Render Disk**.

1. Create a **Web Service** from your GitHub repo.
2. **Runtime:** Node  
3. **Build Command:** `npm install`  
4. **Start Command:** `npm start`  
5. Add a **Disk**:
   - Name: `cheapstore-data` (or any name)
   - **Mount Path:** `/var/data`
   - Size: 1 GB (or more)
6. Environment Variables:

| Key              | Value                          | Notes                                      |
|------------------|--------------------------------|--------------------------------------------|
| `NODE_ENV`       | `production`                   |                                            |
| `SESSION_SECRET` | (long random string)           | Generate one or use Render “Generate”      |
| `DATA_PATH`      | `/var/data`                    | **Must match disk mount path**             |
| `ADMIN_USERNAME` | `admin`                        | Used only on first init                    |
| `ADMIN_PASSWORD` | (strong password)              | Used only on first init                    |
| `PORT`           | (auto-set by Render)           | Do not override                            |

7. Deploy. On first start the app creates JSON files under `/var/data`.

You can also use the included `render.yaml` Blueprint for one-click setup (adjust plan / disk size as needed).

### After Deploy

1. Visit `https://your-app.onrender.com/admin/login`
2. Log in with the admin credentials you set
3. **Immediately change the admin password** in Settings
4. Update bank details, WhatsApp, Telegram in **Settings**
5. Review / edit diamond packages under **Packages**

---

## GitHub Upload

1. Create a new empty GitHub repository.
2. Extract the ZIP **directly** into a folder (no extra parent folder).
3. From that folder:

```bash
git init
git add .
git commit -m "Initial CHEAPSTORE.NG release"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

4. Connect the repository to Render as described above.

**Never commit** `.env`, real customer data, or production secrets.

---

## Environment Variables Reference

| Variable         | Required | Description                                              |
|------------------|----------|----------------------------------------------------------|
| `PORT`           | Auto     | Port to listen on (Render sets this)                     |
| `SESSION_SECRET` | Yes      | Secret for signing session cookies                       |
| `DATA_PATH`      | Yes*     | Absolute path for JSON DB + uploads (`/var/data` on Render) |
| `ADMIN_USERNAME` | First run| Initial admin username                                   |
| `ADMIN_PASSWORD` | First run| Initial admin password (hashed on first start)           |
| `ADMIN_EMAIL`    | Optional | Admin email                                              |
| `NODE_ENV`       | Optional | `production` / `development`                             |

\* If `DATA_PATH` is omitted, the app uses the local `./data` folder (fine for development).

---

## JSON Database Files

All stored under `DATA_PATH` (or `./data`):

| File                 | Purpose                          |
|----------------------|----------------------------------|
| `users.json`         | Customer accounts                |
| `orders.json`        | All orders                       |
| `products.json`      | Diamond packages                 |
| `settings.json`      | Bank details, support, site info |
| `admin.json`         | Admin credentials (hashed)       |
| `notifications.json` | Customer notifications           |
| `uploads/`           | Receipt files                    |

Writes are atomic (temp file + rename) and guarded by a simple in-process lock.

---

## Security Notes

- Passwords are hashed with bcrypt (cost 12).
- Receipt uploads are restricted by type and size (5 MB).
- Uploaded files are only served to authenticated users / admins.
- JSON data files are **not** exposed via public static routes.
- Change the default admin password immediately after first login.
- Use a strong unique `SESSION_SECRET` in production.

---

## License

MIT
