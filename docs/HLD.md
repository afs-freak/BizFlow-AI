# High-level design

## System overview

The React SPA calls an Express REST API. The API uses a store interface with a persistent demo implementation or Prisma and Mongoose implementations. Redis caches dashboard results in database mode. Socket.IO publishes notifications. A configurable LLM service handles tool calling and embeddings.

```mermaid
flowchart LR
  UI[React SPA] --> API[Express API]
  API --> Store[Business store]
  Store --> PG[(PostgreSQL)]
  Store --> Mongo[(MongoDB)]
  API --> Redis[(Redis)]
  API --> AI[Assistant service]
  AI --> Provider[LLM provider]
  AI --> Store
  API --> Socket[Socket.IO]
  Socket --> UI
  Cron[Daily reminder job] --> Store
  Cron --> Socket
```

## Components

- **Frontend:** React Router pages, reusable modal and state components, Axios requests and Recharts visualizations.
- **API:** Resource routes validate business inputs, coordinate store operations and log changes.
- **Store:** Normalizes Prisma records and Mongoose documents into the API representation. Demo mode persists equivalent records to a local JSON file.
- **Assistant:** Uses bounded tool-call iterations, validated project proposals, streaming output and document similarity retrieval.
- **Jobs:** Daily cron checks for tasks due that day and publishes notifications.

## Component diagram

```mermaid
flowchart TD
  Layout --> Pages
  Pages --> Axios
  Pages --> Charts
  Pages --> ChatStream
  Axios --> Routes
  ChatStream --> Assistant
  Routes --> BusinessServices
  BusinessServices --> Store
  Assistant --> Store
```

## Data flow

A page loads records through Axios. A write is validated, related records are checked, the store persists the change, and an activity entry is written. Dashboard cache entries are invalidated after changes. Notifications are emitted for supported events.

## Authentication and security architecture

Authentication and authorization are not implemented. There is no login flow or tenant boundary. The app must remain a local trusted development environment. OAuth, verified payment processing and production security architecture remain outstanding.

## Deployment

Compose runs PostgreSQL, MongoDB, Redis, the API and a static frontend behind an HTTP reverse proxy. The frontend port is bound to the local host. Migrations and seed operations run before the API starts.

## Technology choices

React and Vite support an interactive SPA. Express provides route middleware. Prisma models relational delivery and billing records. Mongoose models CRM and document data. Redis reduces repeated dashboard reads. Socket.IO delivers workspace events. The provider interface uses HTTP requests to an OpenAI-compatible LLM API.

## Verification boundary

The frontend builds and the demo API passes automated business tests. The provider adapter has been exercised with mocked HTTP responses. PostgreSQL, MongoDB and Redis are represented by implemented adapters, but their live services and the Compose deployment were not exercised in this audit. Docker Desktop was unavailable.

The architecture currently has no user identity or permission boundary. Do not treat the business tool interface as an authorization boundary.

## Error propagation

The dashboard route uses the shared async wrapper in `backend/src/app.js` to forward rejected operations to the central error handler. Authentication and authorization remain absent.
