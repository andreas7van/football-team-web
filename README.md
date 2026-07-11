# Partouzan FC — Full-Stack Club Website

A full-stack web application for Partouzan FC, an amateur football club from Kalamata, Greece, competing in the Propathlima League. Public site + REST API + admin panel, in the club's purple & black identity with a gold accent.

![Homepage preview](docs/preview.png)

## Features

### Public site
- **Next match** card with live countdown to kick-off
- **Fixtures & results** — full season schedule with scoreboard-style match cards, result chips (win/draw/loss), match reports, photos and embedded video highlights
- **Squad statistics** — positions, goals, assists, cards and appearances, captain badge
- **League standings** — the club's own Group F table (highlighted row for Partouzan FC) plus links to the official competition tables
- **News feed on the home page** — every Instagram post rendered as a native news card (photo, date, full caption with read-more), served from locally-cached images so nothing ever breaks
- **Social page** — the club's Instagram posts embedded on the site (official Instagram embeds, managed from the admin panel)
- **Club shop** — order the official kits with size/quantity selection, a persistent cart, and checkout (pickup or courier; cash or bank transfer). Prices are always recalculated server-side.
- **Sponsorship page** showcasing club partners and official kits
- **Contact form** that stores messages in the club database (no mail client required)
- **Responsive layout**, mobile navigation, custom 404 page
- **Accessibility**: semantic HTML, keyboard focus states, `prefers-reduced-motion` support, ARIA labels and live regions

### Admin panel (`/admin`)
- Session login (bcrypt-hashed passwords)
- CRUD for **matches** (fixtures and results with reports/media), **players** and the **standings** table
- **Instagram feed manager** — paste a post/reel link and it appears on the public Social page
- **Instagram auto-sync (free)** — connect the club account via the official Instagram Graph API and every post is pulled in automatically (every 6 hours, token auto-refreshes); manual adds still work alongside
- **Shop manager** — products with prices, sizes and visibility; **orders inbox** with pending badge, status workflow (pending → confirmed → completed / cancelled) and full order details
- **Inbox** for contact-form messages with unread badge, mark-as-read and delete
- Password change

### API
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/matches?status=finished\|scheduled` | – | All matches, optionally filtered |
| GET | `/api/matches/next` | – | Next scheduled match |
| GET | `/api/matches/:id` | – | One match |
| GET | `/api/players` | – | Squad with season statistics |
| GET | `/api/standings` | – | League table (sorted by points, goal difference) |
| GET | `/api/products` | – | Active shop products |
| POST | `/api/orders` | rate-limited | Place an order (totals computed server-side) |
| GET | `/api/news` | – | Instagram posts as news items (caption, image, date) |
| GET | `/api/instagram` | – | Instagram posts shown on the Social page |
| POST | `/api/contact` | rate-limited | Store a contact message |
| POST | `/api/auth/login` `/logout` · GET `/me` | – | Session auth |
| POST/PUT/DELETE | `/api/admin/matches(/:id)` | session | Manage matches |
| POST/PUT/DELETE | `/api/admin/players(/:id)` | session | Manage players |
| POST/PUT/DELETE | `/api/admin/standings(/:id)` | session | Manage the table |
| POST/DELETE | `/api/admin/instagram(/:id)` | session | Manage the Instagram feed |
| GET/PUT/POST | `/api/admin/instagram/status` `/token` `/sync` | session | Instagram API connection & sync |
| GET/POST/PUT/DELETE | `/api/admin/products(/:id)` | session | Manage shop products |
| GET/PUT/DELETE | `/api/admin/orders(/:id)(/status)` | session | Manage orders |
| GET/PUT/DELETE | `/api/admin/messages…` | session | Contact inbox |
| PUT | `/api/admin/password` | session | Change admin password |

## Tech stack

- **Backend**: Node.js, Express 4, better-sqlite3 (SQLite, WAL mode), express-session, bcryptjs
- **Security**: Helmet with a strict Content-Security-Policy, rate limiting on login and contact endpoints, parameterised SQL statements, server-side input validation, httpOnly/SameSite session cookie, session regeneration on login, timing-safe login responses
- **Frontend**: plain HTML5/CSS3/ES6+ — no frameworks, no build step; data rendered from the API with HTML-escaping
- **Fonts**: Anton, Barlow, Barlow Condensed (Google Fonts)

## Project structure

```
├── server.js               # Express app: security headers, sessions, routing
├── src/
│   ├── db.js               # SQLite schema + first-run seed
│   ├── validate.js         # Input validation helpers
│   └── routes/
│       ├── public.js       # Read-only API + contact endpoint
│       ├── auth.js         # Login/logout/session
│       └── admin.js        # Protected CRUD
├── data/                   # SQLite database (created on first run, gitignored)
└── public/
    ├── index.html          # Home — next match + latest results
    ├── 404.html
    ├── pages/              # fixtures, players, standings, sponsorship, contact, terms, privacy
    ├── admin/              # Admin panel (SPA)
    ├── css/                # style.css (design system) + admin.css
    ├── js/main.js          # Site scripts + API rendering
    └── assets/img/
```

## Running locally

```bash
npm install
npm start          # http://localhost:3000  (or: PORT=3010 npm start)
```

First run creates `data/partouzan.db` seeded with the club's content and an admin account:

- **Username**: `admin`
- **Password**: `partouzan2022` (default — set `ADMIN_PASSWORD` before the first run, or change it in Admin → Settings)

Environment variables: `PORT`, `ADMIN_PASSWORD` (first run only), `SESSION_SECRET` (set in production so sessions survive restarts), `NODE_ENV=production` (enables the `Secure` cookie flag behind HTTPS).

> The seeded standings, player statistics and shop prices are sample data — set the real values through the admin panel.
>
> The shop takes orders with cash-on-pickup/delivery or bank transfer; the club confirms each order from Admin → Orders. Online card payments (Stripe/Viva) can be plugged into `POST /api/orders` when the club opens a payment-provider account.

### Instagram auto-sync setup (free, one-time)

1. In the Instagram app, switch the club account to **Professional** (Settings → Account type — free).
2. At [developers.facebook.com](https://developers.facebook.com/) create an app and add the **Instagram API with Instagram Login** product.
3. In the app dashboard, add the club account as an Instagram tester / log in with it, and generate a **long-lived access token** (60-day, auto-refreshed by the server).
4. Paste the token in **Admin → Instagram → Save token & sync**. Posts appear on the Social page and re-sync every 6 hours.

## Design

The visual identity is built on the club's colors — purple and black — with a gold detail accent used for scores, the captain badge and section markers. Display typography (Anton) echoes jersey and scoreboard lettering, while Barlow keeps body text readable. The hero features a subtle diagonal "kit sash" motif.
