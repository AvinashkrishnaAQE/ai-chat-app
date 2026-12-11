# MaDMinD — AI Chat App

Full-stack AI chat workspace built with **Next.js (App Router)**, **Tailwind CSS**, and **Motion** on the frontend, paired with a **FastAPI**, **`asyncpg` (direct PostgreSQL)**, and **LiteLLM / OpenRouter** backend featuring JWT authentication, rotating `HttpOnly` refresh cookies, structured logging, and Server-Sent Events (SSE) streaming.

---

## Tech Stack

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Motion, Zustand, Lucide icons, React Markdown
- **Backend:** FastAPI, Uvicorn, PostgreSQL (`asyncpg`), Pydantic v2 / `pydantic-settings`, LiteLLM (OpenRouter), `python-jose`, `passlib` (`bcrypt`), `structlog`
- **Testing:** Python `unittest` + FastAPI `TestClient` (in-memory SQLite + mocked LLM streams)

---

## Repository Structure

```text
ai-chat-app/
├── backend/
│   ├── main.py                      # Server entrypoint (adds src/ to sys.path, launches uvicorn)
│   ├── pyproject.toml               # Python project metadata and test/pythonpath config
│   ├── requirements.txt             # Python dependencies
│   ├── .env.local                   # Local backend environment variables (gitignored)
│   ├── src/
│   │   └── app/
│   │       ├── main.py              # FastAPI create_app(), lifespan, CORS, middleware, routers
│   │       ├── config/              # Typed Settings and .env.local loading
│   │       │   ├── __init__.py
│   │       │   └── settings.py
│   │       ├── logger/              # Structlog setup, Pino-style console formatter, access middleware
│   │       │   ├── __init__.py
│   │       │   ├── formatter.py
│   │       │   ├── middleware.py
│   │       │   └── setup.py
│   │       ├── routes/              # HTTP & WebSocket API route handlers
│   │       │   ├── __init__.py      # Exposes api_router (/api) and health_router
│   │       │   ├── health.py        # GET /health
│   │       │   └── v1/
│   │       │       ├── __init__.py  # Aggregates v1 router (/api/v1)
│   │       │       ├── auth.py      # /api/v1/auth/*
│   │       │       ├── chats.py     # /api/v1/chats/* (CRUD + SSE streaming)
│   │       │       └── ws_chat.py   # /api/v1/ws/chats/*
│   │       ├── dependencies/        # FastAPI Depends() providers
│   │       │   ├── __init__.py
│   │       │   └── auth.py          # bearer_scheme and get_current_user
│   │       ├── services/            # Business & domain logic
│   │       │   ├── auth_service.py  # Registration, login, token rotation, reuse detection
│   │       │   ├── chat_service.py  # Conversations, message history, soft deletion
│   │       │   └── llm_service.py   # Model catalog, system prompt, LiteLLM streaming
│   │       ├── schemas/             # Pydantic request/response schemas
│   │       │   ├── auth.py
│   │       │   └── chat.py
│   │       ├── models/              # Typed domain dataclasses & enums
│   │       │   ├── __init__.py
│   │       │   ├── conversation.py
│   │       │   ├── message.py
│   │       │   ├── refresh_token.py
│   │       │   └── user.py
│   │       ├── db/                  # asyncpg connection pool and canonical Postgres schema
│   │       │   ├── __init__.py
│   │       │   ├── pool.py
│   │       │   └── schema.sql
│   │       └── utils/               # Cross-cutting pure utilities
│   │           ├── security.py      # bcrypt hashing, JWT access tokens, refresh token hashes
│   │           └── sse.py           # format_sse_event() serializer
│   └── tests/                       # Unit and API route tests
│       ├── db_helpers.py
│       ├── test_auth_service.py
│       ├── test_chat_service.py
│       ├── test_config.py
│       ├── test_db.py
│       ├── test_llm_service.py
│       ├── test_logger.py
│       ├── test_routes.py
│       ├── test_schemas.py
│       ├── test_security.py
│       └── test_sse.py
└── frontend/
    ├── package.json
    └── src/
        ├── app/
        │   ├── page.tsx             # Landing page
        │   ├── login/page.tsx       # Login page
        │   ├── signup/page.tsx      # Signup page
        │   └── (chat)/              # Authenticated chat workspace (/chat, /q/[chatId])
        ├── components/
        │   ├── auth/                # AuthProvider, AuthShell, RouteGuard, GuestRoute, ProtectedRoute
        │   ├── chat/                # ChatWindow, ChatSessionView, Composer, MessageList, MessageBubble, ModelPicker
        │   ├── common/              # ThemeToggle
        │   ├── sidebar/             # Sidebar, SidebarContext
        │   └── ui/                  # Syntra landing/theme primitives & message thread UI
        ├── lib/                     # API client, auth/chat helpers, env validation
        └── store/                   # Zustand stores (auth, chat, theme)
```

---

## Configuration

### Backend (`backend/.env.local`)

Settings are loaded from environment variables and `backend/.env.local` via `app.config.Settings`:

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `SECRET_KEY` | Yes | — | Signing secret for JWT access tokens |
| `FRONTEND_ORIGIN` | Yes | — | Allowed CORS origin (e.g. `http://localhost:3000`) |
| `OPENROUTER_API_KEY` | Yes | — | OpenRouter API key used by LiteLLM |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `15` | Access token lifetime in minutes |
| `REFRESH_TOKEN_EXPIRE_DAYS` | No | `7` | Refresh token cookie lifetime in days |
| `ENVIRONMENT` | No | `development` | `development` enables reload and pretty console logs |
| `LOG_LEVEL` | No | `INFO` | Root log level (`DEBUG`, `INFO`, `WARNING`, `ERROR`, etc.) |
| `LOG_FORMAT` | No | `auto` | `auto`, `console`, or `json` |
| `HOST` | No | `127.0.0.1` | Bind host for `backend/main.py` |
| `PORT` | No | `8000` | Bind port for `backend/main.py` |
| `SYSTEM_PROMPT` | No | Built-in default | System prompt prepended to LLM completions |

### Frontend (`frontend/.env.local`)

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Yes | Backend API base URL (e.g. `http://localhost:8000/api/v1`) |

---

## Running Locally

### 1. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Apply database schema on a fresh PostgreSQL database if needed:
# psql "$DATABASE_URL" -f src/app/db/schema.sql

# Configure backend/.env.local, then start the server:
python main.py
```

Alternatively, launch directly with Uvicorn:

```bash
cd backend
venv/bin/uvicorn app.main:app --app-dir src --reload
```

Interactive API docs are available at `http://127.0.0.1:8000/docs` and `http://127.0.0.1:8000/redoc`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:3000` by default.

---

## Running Tests & Checks

### Backend Tests

```bash
cd backend
venv/bin/python -m unittest discover -v
```

### Frontend Checks

```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## API Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | No | Service health check (`{"status": "ok"}`) |
| `POST` | `/api/v1/auth/register` | No | Register a user, return access token, set `refresh_token` cookie |
| `POST` | `/api/v1/auth/login` | No | Authenticate user, return access token, set `refresh_token` cookie |
| `POST` | `/api/v1/auth/refresh` | Cookie | Rotate refresh token cookie and issue a fresh access token |
| `POST` | `/api/v1/auth/logout` | Cookie | Revoke active refresh token and clear cookie |
| `GET` | `/api/v1/auth/me` | Bearer | Return the currently authenticated user |
| `GET` | `/api/v1/chats/models` | No | List supported models from `MODEL_CATALOG` |
| `GET` | `/api/v1/chats` | Bearer | List user's non-deleted conversations |
| `POST` | `/api/v1/chats` | Bearer | Create a new conversation |
| `GET` | `/api/v1/chats/{conversation_id}` | Bearer | Get conversation details and message history |
| `POST` | `/api/v1/chats/{conversation_id}/messages` | Bearer | Persist user prompt and stream assistant reply via SSE |
| `DELETE` | `/api/v1/chats/{conversation_id}` | Bearer | Soft-delete an owned conversation |
