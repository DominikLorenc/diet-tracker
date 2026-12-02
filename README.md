# 🥗 Diet Tracker

A full-stack diet & nutrition tracking application — plan meals, build recipes, scan products
by barcode, generate shopping lists, and track body-measurement progress over time.
It also ships an **MCP server**, so AI assistants (Claude, ChatGPT, Claude Code) can read your
diary and log or plan meals for you — always with a preview and your explicit confirmation.

Built as a portfolio project to practice **production-grade full-stack patterns**:
strict TypeScript across the whole stack, **end-to-end type safety** (Zod → OpenAPI → typed
client), a layered backend, JWT auth, automated API tests, and a real deployment.

> 🟢 **Live:** [diet-tracker-lime.vercel.app](https://diet-tracker-lime.vercel.app)
> (backend runs on Render's free tier — first request after idle can take 30–50s to cold-start)

![Diet Tracker — demo](./docs/demo.gif)

---

## 📱 Tour

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./docs/media/diary.gif" width="240" alt="Food diary: ticking off a meal updates the daily macros" /><br />
      <b>Food diary</b><br /><sub>Tick off a meal and the day's macros update instantly</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/media/add-product.gif" width="240" alt="Adding a product with live search" /><br />
      <b>Add a product</b><br /><sub>Live search, adjust grams, add to the chosen meal</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/media/recipes.gif" width="240" alt="Browsing recipes with ingredients and steps" /><br />
      <b>Recipes</b><br /><sub>790 recipes with macros, ingredients and steps</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="./docs/media/progress.gif" width="240" alt="Body measurement progress charts" /><br />
      <b>Progress</b><br /><sub>Body measurements charted over time</sub>
    </td>
    <td align="center">
      <img src="./docs/media/shopping-list.gif" width="240" alt="Shopping list generated from planned meals" /><br />
      <b>Shopping list</b><br /><sub>Generated from planned meals, grouped by aisle, PDF export</sub>
    </td>
    <td align="center">
      🎬 <a href="./docs/media/showcase.mp4"><b>Full walkthrough (MP4, 55s)</b></a><br />
      <sub>All flows in one video</sub>
    </td>
  </tr>
</table>

<sub>Recorded on a local demo account with sample data.</sub>

---

## ✨ Features

- 🔐 **Authentication** — register / login with JWT stored in an httpOnly cookie, bcrypt-hashed passwords, rate limiting
- 📊 **Food diary** — log meals and track daily macros & calories, with a per-item "eaten" toggle; copy a whole meal to another day or meal type
- 🍳 **Recipes** — build recipes from products, save your own, browse a shared catalogue with categories, search and pagination
- 📷 **Barcode scanner** — scan a product (camera) and pull nutrition data from the **Open Food Facts** API
- 🛒 **Shopping list** — auto-generated from your planned meals, with **PDF export**
- 📈 **Progress tracking** — record body measurements over time, visualised with charts
- ⭐ **Favorites & recent searches** — quick access to frequently logged products
- 🖼️ **Image upload** — product images stored via Supabase Storage
- 📚 **Self-documenting API** — interactive Swagger UI generated from the same schemas that validate requests
- 🤖 **AI assistant integration (MCP)** — connect the diary to Claude / ChatGPT as a connector (OAuth) or to a local client like Claude Code (personal API token)
- 🔑 **Personal API tokens** — scoped (`read` / opt-in `write`) tokens managed on the profile page
- 📱 **PWA** — installable web app with a manifest and portrait orientation lock

---

## 🏗️ Architecture highlights

### End-to-end type safety

The core idea: **a single source of truth for the API contract.**

```
Zod schemas (backend)  →  generated OpenAPI spec  →  typed API client (frontend)
```

1. Request/response shapes are defined once as **Zod** schemas and used to validate input at runtime.
2. Those schemas are turned into an **OpenAPI** spec (`zod-to-openapi`), served as Swagger docs.
3. The frontend generates a fully **typed client** from that spec (`openapi-typescript` + `openapi-fetch`).

The result: change the contract on the backend and the frontend **stops compiling** until it's
updated — no drift, no guessing, no manually-maintained types.

The backend follows a **layered architecture** — `routes → controllers → services → Prisma` —
with centralised error handling and middleware for auth, rate limiting and validation.

### First-party auth cookies across two domains

Frontend (Vercel) and backend (Render) are different origins, which breaks a naive httpOnly-cookie
setup: a cookie set by the backend lands on the `onrender.com` domain and the frontend's route
protection can't read it back (and browsers increasingly block third-party cookies anyway).

Fix: Next.js **rewrites** `/api/v1/*` to the Render backend server-side (`next.config.ts`). The
browser only ever talks to the Vercel origin, so the `Set-Cookie` response lands **first-party**
on the frontend's own domain — no CORS, no third-party cookie problem.

### AI assistants via MCP (Model Context Protocol)

The diary is exposed to AI clients as an **MCP server** with a small, deliberate set of tools:

| Tool | What it does |
|---|---|
| `get_diary_day` | Entries and macros for one day (eaten vs. planned) |
| `get_diary_summary` | Per-day totals over a date range |
| `get_macro_goals` | The user's calorie / macro targets |
| `search_foods` | Search the curated product & recipe catalogue |
| `get_favorite_foods` | The user's favourite products |
| `preview_diary_entries` | Resolve foods + amounts into a preview with totals — **writes nothing** |
| `save_diary_entries` | Save a previously shown preview (needs the `write` scope) |

Design decisions:

- **Preview → confirm → save.** The model can't write arbitrary data: `save_diary_entries` only
  takes a one-time `previewId` (valid for 30 minutes) and saves exactly the items of that preview,
  all-or-nothing. The model is instructed to save only after the user's explicit "yes". Tools can
  only *add* — never edit or delete.
- **No guessing.** Server instructions tell the model to use only catalogue foods and to ask when
  an amount is unclear, instead of silently substituting or estimating.
- **Same auth path as everyone else.** MCP tools call the REST API with the caller's token (over
  loopback on the server), so they go through exactly the same token and scope checks.

Two ways to connect:

1. **Remote connector (claude.ai / ChatGPT)** — the backend serves stateless Streamable HTTP at
   `/mcp` and acts as its own **OAuth 2.1 authorization server** (dynamic client registration,
   PKCE, `.well-known` discovery, `diary:read` / `diary:write` scopes). The consent screen lives on
   the frontend (`/oauth/consent`), where the user is already logged in. Registration is limited to
   an allow-list of redirect URIs (Claude, ChatGPT connectors, loopback) to block phishing via
   attacker-registered clients.
2. **Local stdio server (`mcp/`)** — for Claude Code, Claude Desktop or MCP Inspector, authenticated
   with a personal API token (`dt_…`) created on the profile page. The token is only ever sent over
   `https://` (plain `http://` is allowed for `localhost` only).

---

## 🧰 Tech stack

| | |
|---|---|
| **Frontend** | Next.js, React, TypeScript, Tailwind CSS, Zustand, React Hook Form + Zod, Recharts, react-zxing (barcode), jsPDF |
| **Backend** | Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, JWT + bcrypt, express-rate-limit, Zod |
| **API contract** | zod-to-openapi, Swagger UI, openapi-typescript, openapi-fetch |
| **AI / MCP** | Model Context Protocol TypeScript SDK (stdio + Streamable HTTP), OAuth 2.1 (PKCE, dynamic client registration) |
| **Testing** | Vitest + Supertest (integration tests for the API) |
| **Tooling** | ESLint, Prettier, Husky, Nodemon, ts-node |

---

## 🚀 Getting started

Want to see it running without any setup? Use the **live version** above instead.
The steps below are for running it locally.

### Prerequisites
- Node.js 18+
- A local PostgreSQL database (production uses Supabase, but development runs against `localhost`)
- (optional) A Supabase project — only needed for product-image upload

### 1. Clone

```bash
git clone https://github.com/DominikLorenc/diet-tracker.git
cd diet-tracker
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env          # then fill in the values
npm run prisma:generate
npm run prisma:devMigrate      # create the database schema
npm run dev                    # starts the API on http://localhost:4000
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local         # then fill in the values
npm run dev                        # starts the app on http://localhost:3000
```

### 4. (optional) Regenerate the typed API client

With the backend running:

```bash
cd frontend
npm run generate:api
```

### 5. (optional) Local MCP server

Create an API token on the profile page (enable *write* if the assistant should be able to save
entries), then:

```bash
cd mcp
npm install
cp .env.example .env               # set DIET_API_TOKEN=dt_...
npm run inspect                    # try the tools in MCP Inspector
```

To use it from Claude Code:

```bash
claude mcp add diet-tracker \
  -e DIET_API_TOKEN=dt_... \
  -- npx tsx /absolute/path/to/diet-tracker/mcp/src/index.ts
```

The remote connector needs no setup — add `<backend-url>/mcp` as a custom connector in
claude.ai or ChatGPT and approve access on the consent screen.

---

## 📚 API documentation

With the backend running, the interactive Swagger UI is available at:

```
http://localhost:4000/api/v1/docs
```

---

## 🧪 Tests

```bash
cd backend
npm test
```

Integration tests (Vitest + Supertest) cover authentication, users, recipes, the food diary, products,
API tokens and the OAuth flow.

---

## 📁 Project structure

```
.
├── backend/
│   └── src/
│       ├── controllers/   # request handlers
│       ├── services/      # business logic
│       ├── routes/        # route definitions
│       ├── middleware/    # auth, rate limiting, error handling
│       ├── schemas/       # Zod schemas (single source of truth)
│       ├── mcp/           # remote MCP server (Streamable HTTP at /mcp)
│       ├── oauth/         # OAuth 2.1 provider for MCP connectors
│       ├── __tests__/     # Vitest + Supertest
│       └── ...
├── mcp/                   # local MCP server (stdio) for Claude Code / Desktop
└── frontend/
    ├── app/               # Next.js app router (pages + colocated components)
    ├── store/             # Zustand stores (user, toasts)
    ├── schemas/           # Zod schemas for React Hook Form
    ├── src/lib/api/       # generated, typed API client (openapi-typescript)
    └── proxy.ts           # route-protection middleware (reads the JWT cookie)
```

---

## ☁️ Deployment

| | |
|---|---|
| **Frontend** | Vercel — Next.js preset, root directory `frontend` |
| **Backend** | Render — free web service, root directory `backend` |
| **Database** | Supabase Postgres (Session pooler) |

The frontend never calls the Render URL directly — it proxies `/api/v1/*` through its own
Next.js rewrite (see "Architecture highlights" above), so the auth cookie stays first-party
and no CORS configuration is needed between the two origins.

---

## 📝 Note

Personal portfolio project, built to explore full-stack architecture and tooling.
Feedback and questions are welcome.
