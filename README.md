# ApiLatency

A lightweight, local-first API response-time monitoring tool built with **Node.js**, **Express.js**, **EJS**, **Bootstrap 5**, **Vanilla JavaScript**, **Chart.js**, and browser `localStorage`.

ApiLatency lets developers register applications, configure authentication (Bearer JWT, API Key, or None), manage API endpoints, execute live requests directly from the browser, and monitor latency trends and request history—without any database setup.

---

## Quick Start

```bash
npm install
npm start
```

Open **http://localhost:3000** in your browser.

For development with automatic server restarts:

```bash
npm run dev
```

You can optionally copy `.env.example` to `.env` to change the port (default `3000`).

---

## Features

- **Dashboard**: Real-time KPI summary (applications, endpoints, total requests, average response time, fastest/slowest API, successes, failures), latency bar chart, slowest APIs list, and recently tested APIs with one-click re-test.
- **Applications CRUD**: Create, edit, delete, and inspect multiple applications (`Local`, `Development`, `Staging`, `Production`) with base URLs and descriptions.
- **Application-Level Authentication**: Supports **Bearer Token (JWT)**, **API Key** (header or query parameter), and **No Authentication**, with show/hide secret toggles.
- **API Endpoints CRUD**: Register endpoints (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) with automatic full URL generation, query parameters, custom headers, request bodies (with JSON formatting), and per-endpoint latency metrics.
- **Live Browser Request Runner**: Executes requests using the native Fetch API, measures high-resolution latency with `performance.now()`, enforces a configurable timeout (default `10s`), handles 401/403/4xx/5xx/network/CORS errors clearly, and warns before state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Performance Analysis**: Four interactive Chart.js charts (response-time comparison, per-API history line chart, success vs failure doughnut, latency distribution histogram) with application, endpoint, method, and date-range filters.
- **Request History**: Full execution audit log with search, API filter, success/failure filter, single-record delete, clear-all action, and quick re-test.
- **Settings**: Configurable latency thresholds (default `<300ms` green, `300–1000ms` orange, `>1000ms` red), request timeout, max history limit, mutating-request warning toggle, and `localStorage` usage inspector.

---

## Project Structure

```text
ApiLatency/
├── config/
│   └── app.config.js
├── controllers/
│   └── page.controller.js
├── routes/
│   └── page.routes.js
├── views/
│   ├── partials/
│   │   ├── head.ejs
│   │   ├── sidebar.ejs
│   │   ├── topbar.ejs
│   │   ├── footer.ejs
│   │   ├── app-modals.ejs
│   │   └── api-modal.ejs
│   ├── dashboard.ejs
│   ├── applications.ejs
│   ├── application-details.ejs
│   ├── api-endpoints.ejs
│   ├── api-details.ejs
│   ├── analytics.ejs
│   ├── history.ejs
│   ├── settings.ejs
│   └── not-found.ejs
├── public/
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── storage.js        # Centralized localStorage wrapper
│       ├── ui.js             # Shared UI helpers, modals, badges, toasts
│       ├── api-runner.js     # Browser Fetch runner & performance.now() timer
│       ├── dashboard.js
│       ├── applications.js
│       ├── api-endpoints.js
│       ├── api-details.js
│       ├── analytics.js
│       ├── history.js
│       └── settings.js
├── server.js
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

---

## Architecture & `localStorage` Keys

The Node.js/Express server only renders EJS page shells and serves static assets (including locally vendored Bootstrap, Bootstrap Icons, and Chart.js). It **cannot** read browser `localStorage` and does **not** proxy API requests.

All client-side persistence goes through `public/js/storage.js` using these five keys:

- `apilatency_applications`
- `apilatency_api_endpoints`
- `apilatency_auth_config`
- `apilatency_monitoring_history`
- `apilatency_settings`

---

## Security & CORS Notes

1. **`localStorage` is NOT encrypted**: Do not store real production credentials, customer secrets, or long-lived tokens in ApiLatency. Use temporary development tokens only, and never commit real tokens to Git.
2. **No credential logging or body storage**: JWT tokens and `Authorization` headers are never logged to the console. Full API response bodies are discarded after reading transfer timing and are never saved in monitoring history.
3. **CORS Requirements**: Because requests run directly in the browser, target APIs must allow CORS from your ApiLatency origin (e.g., `http://localhost:3000`). ApiLatency intentionally does not use a server-side proxy to bypass browser security.
4. **Quick Self-Test**: To verify the full workflow immediately without external CORS setup, register an application with Base URL `http://localhost:3000` and add `GET /health`.

---

## License

MIT — see [LICENSE](LICENSE).
