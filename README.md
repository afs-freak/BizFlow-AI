# BizFlow AI

A business workspace for customers, projects, tasks, invoices, documents and an AI assistant. The application includes a persistent local demo and a PostgreSQL, MongoDB and Redis deployment path.

**Important:** This implementation is for a single trusted local workspace. User authentication, role authorization, OAuth, payment gateway verification and security controls are incomplete. Do not expose it to the internet or use it with sensitive business data.

## Run locally

Use Node.js 22 or newer and npm.

```sh
npm install
npm run generate -w backend
npm run dev
```

Open http://127.0.0.1:5173. The API listens on port 4000. Demo data is created on first change in `backend/data/demo.json`. Delete that file while the app is stopped to reset the demo.

## Run with databases

```sh
docker compose up --build
```

Open http://127.0.0.1:8081 (the Compose port binding). Compose runs migrations and seeds an empty workspace. Docker volumes retain the data across restarts.

## Verify

```sh
npm test
npm run eval:llm -w backend
npm run build
```

Copy `.env.example` to `.env` to configure the LLM or database mode. See [setup](docs/SETUP_AND_DEPLOYMENT.md), [API](docs/API_DOCUMENTATION.md) and the [implementation report](docs/IMPLEMENTATION_REPORT.md).

The evaluation command uses deterministic mock responses. Local invoice checkout
remains a simulation and requires no payment provider.

## Documentation

- [Product requirements](docs/PRD.md)
- [High-level design](docs/HLD.md)
- [Low-level design](docs/LLD.md)
- [Assessment map](docs/TOPIC_IMPLEMENTATION_MAP.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [AI architecture](docs/AI_ARCHITECTURE.md)
- [Git workflow](docs/GIT_WORKFLOW.md)
