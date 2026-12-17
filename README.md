# To-Do Demo (React + Node/Express)

A simple full-stack To-Do list demo project built with **React (Vite)** and **Node.js (Express)**, including Login, Sign Up with SMS phone verification, and Forgot Password flows (`SPEC-2`).

## Project Structure

```text
.
├── client/                     # React + Vite frontend (port 5173, proxies /api -> :4000)
│   ├── src/
│   │   ├── components/
│   │   │   └── AuthView.jsx    # Login, Sign Up (SMS verification), Forgot Password UI
│   │   ├── api.js              # Fetch wrapper for /api/auth & /api/todos
│   │   ├── App.jsx             # Authenticated To-Do workspace
│   │   ├── App.css             # Styles
│   │   └── main.jsx
│   └── vite.config.js
├── server/                     # Node + Express REST API (port 4000)
│   ├── src/
│   │   ├── app.js              # Express routes & auth middleware
│   │   ├── authStore.js        # JSON store for users, sessions, SMS & reset codes
│   │   ├── index.js            # Server entrypoint
│   │   ├── store.js            # Per-user JSON file persistence (server/data/todos.json)
│   │   └── validation.js       # Shared username, phone, and todo validation helpers
│   └── test/
│       ├── auth.test.js        # SPEC-2 auth, SMS, username format, and reset tests
│       └── todos.test.js       # Todo CRUD API tests (node --test)
└── package.json                # Root scripts to install, run, build, and test
```

## Prerequisites

- Node.js 20+ and npm

## Getting Started

1. Install dependencies for the root, server, and client:

   ```bash
   npm install && npm run install:all
   ```

2. Start both the Express API (`http://localhost:4000`) and the React dev server (`http://localhost:5173`):

   ```bash
   npm run dev
   ```

3. Open http://localhost:5173 in your browser.

## Available Scripts

- `npm run dev` — Run both Express (with `--watch`) and Vite concurrently
- `npm run dev:server` — Run only the Express backend
- `npm run dev:client` — Run only the React frontend
- `npm run build` — Build the React app for production (`client/dist`)
- `npm test` — Run the Express API integration tests

## API Endpoints

### Auth (`SPEC-2`)
- `GET` / `POST /api/auth/check-username` — Validate username format and availability (`TC-2-1`)
- `POST /api/auth/sms/send` — Send 6-digit SMS verification code (`TC-2-2`)
- `POST /api/auth/sms/verify` — Verify SMS code and issue verification token (`TC-2-2`)
- `POST /api/auth/signup` — Create user account after phone verification
- `POST /api/auth/login` — Authenticate and issue Bearer token
- `GET /api/auth/me` — Fetch current authenticated user
- `POST /api/auth/logout` — Revoke current session token
- `POST /api/auth/forgot-password` — Request password reset code (`AC-1`)
- `POST /api/auth/reset-password` — Update password with reset code (`AC-1`)

### Todos (Authenticated)
- `GET /api/health` — Health check
- `GET /api/todos` — List authenticated user's todos
- `POST /api/todos` — Create a todo (`{ "title": "..." }`)
- `PATCH /api/todos/:id` — Update `title` and/or `completed`
- `DELETE /api/todos/:id` — Delete a todo
- `DELETE /api/todos/completed` — Remove all completed todos
