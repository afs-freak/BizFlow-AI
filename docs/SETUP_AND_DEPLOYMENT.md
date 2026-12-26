# Setup and deployment

## Prerequisites

Node.js 22, npm and Git are needed for local development. Docker with Compose is needed for the container deployment. Database mode uses PostgreSQL 16, MongoDB 7 and Redis 7.

## Local demo

```sh
npm install
npm run generate -w backend
npm run dev
```

Open http://127.0.0.1:5173. The API is on port 4000. No external credentials are needed. The demo persists changes to `backend/data/demo.json`. Stop the process and remove that file to restore the seed.

## Environment

Copy `.env.example` to `.env` in the repository root. The server and Prisma command wrapper load this file.

| Variable | Purpose |
|---|---|
| PORT | API port, default 4000 |
| FRONTEND_URL | Frontend origin for Socket.IO |
| DATA_MODE | demo or database |
| DATABASE_URL | PostgreSQL connection URL |
| MONGODB_URI | MongoDB connection URL |
| REDIS_URL | Redis connection URL |
| LLM_BASE_URL | OpenAI-compatible API base URL |
| LLM_API_KEY | Provider credential |
| LLM_MODEL | Chat model identifier |
| EMBEDDING_MODEL | Embedding model identifier |
| LLM_INPUT_COST_PER_MILLION | Estimated input price per million tokens |
| LLM_OUTPUT_COST_PER_MILLION | Estimated output price per million tokens |

The current PDF store uses the application database. The storage configuration placeholder is reserved for a future storage adapter.

## Database deployment

```sh
docker compose up --build
```

Open http://localhost:8080. Compose starts the database services, runs Prisma migrations and seeds an empty workspace. The frontend proxies API and Socket.IO requests to the backend. Persistent volumes retain database records.

For separately provisioned local services, set DATA_MODE=database and the three connection URLs in `.env`, then run

```sh
npm run generate -w backend
npm run migrate -w backend
npm run seed -w backend
npm run dev
```

## Tests and builds

```sh
npm test
npm run build
docker compose config --quiet
```

The frontend build is in `frontend/dist`. Tests use the demo store and do not require external services.

## Deployment limitations

This application lacks user identity, role authorization, verified payment integration and production security controls. Restrict its use to a trusted local environment. A public production deployment requires the missing capabilities and independent review. The included container configuration is for local evaluation.

## Compatibility

The project uses React 18, Vite 6, Express 4, Prisma 6 and Mongoose 8. The lockfile records resolved package versions. The frontend supports client rendering and an SSR build through `npm run build:ssr -w frontend`. Browser hydration remains unverified.

## AI response deadlines

Set LLM_TIMEOUT_MS for the total duration of each provider request (default 120000) and LLM_STREAM_IDLE_TIMEOUT_MS for the maximum wait between stream reads (default 30000). The browser stops waiting after VITE_CHAT_TIMEOUT_MS (default 150000). Set the browser value before starting or building Vite. The chat also offers a Stop button while a response is pending.

## Local sandbox and evaluation sets

Invoice checkout simulates confirmation, cancellation and failure locally.
Confirmation updates the invoice through the existing store. No external
payment gateway is required. The previous gateway preview has been removed.
The sandbox is the default provider; no payment credentials are needed.
The checkout service coordinates invoice balances with the provider's session
state. Sessions and the confirmation queue are held in the API process and
are lost on restart. The queue does not coordinate multiple API processes.
If its migration was applied to an existing database, retain the database
and migration history and review deployment migration compatibility before
running migrations. This change does not delete existing database or demo data.

Run `npm run eval:llm -w backend` for the deterministic evaluation report,
or open Settings and run the LLM evaluation set. The mock responses use
synthetic data and require no provider credentials. They do not measure live
model quality.
