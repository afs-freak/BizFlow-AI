# Low-level design

## Modules

| Module | Responsibility |
|---|---|
| `backend/src/app.js` | HTTP routes, request timing middleware and error responses |
| `backend/src/store.js` | Demo persistence, Prisma and Mongoose operations, SQL reports and payment transaction |
| `backend/src/models.js` | MongoDB collection schemas |
| `backend/src/validation.js` | Zod business input schemas |
| `backend/src/business.js` | Analytics, activity and notification services |
| `backend/src/ai.js` | Provider calls, tool orchestration, embeddings, streaming and summaries |
| `backend/src/server.js` | Process startup, Redis, sockets and scheduled reminders |
| `frontend/src/ModulePage.jsx` | Composed resource tables, forms and details |
| `frontend/src/Dashboard.jsx` | Metrics, charts and summary |
| `frontend/src/Assistant.jsx` | Conversation history, streamed chat and proposal confirmation |

## Data models

Prisma defines Business, Employee, Project, ProjectMember, Task, TaskAssignment, Invoice, Payment and Notification. Composite keys represent memberships. MongoDB collections hold customers, interactions, documents, conversations and activities. See [database design](DATABASE_DESIGN.md).

```mermaid
erDiagram
  Business ||--o{ Employee : employs
  Business ||--o{ Project : owns
  Business ||--o{ Invoice : issues
  Project ||--o{ ProjectMember : has
  Employee ||--o{ ProjectMember : joins
  Project ||--o{ Task : contains
  Task ||--o{ TaskAssignment : has
  Employee ||--o{ TaskAssignment : receives
  Invoice ||--o{ Payment : receives
  Customer ||--o{ CustomerInteraction : records
```

Customer references across MongoDB and PostgreSQL are application-level identifiers.

## API contracts

Resource routes return JSON records. For example, creating a task accepts `{"name":"Review copy","projectId":"p1","status":"To do","priority":"High","assigneeIds":["e1"]}` and returns the created record with an ID. IDs in this example refer to demo data. Detailed endpoints are in [API documentation](API_DOCUMENTATION.md).

## Project workflow

```mermaid
sequenceDiagram
  participant U as User
  participant A as API
  participant S as Store
  U->>A: POST project
  A->>A: Parse business fields and references
  A->>S: Create project and memberships
  S-->>A: Project
  A->>S: Record activity
  A-->>U: Created record
```

## Payment workflow

The API parses the amount in minor units. Database mode creates the payment and updates invoice status in a Prisma transaction. Demo mode performs the corresponding changes in the local store. Payments are recorded manually.

## AI workflow

```mermaid
sequenceDiagram
  participant U as User
  participant A as Assistant API
  participant L as LLM
  participant S as Store
  U->>A: Send message
  A->>L: History and tool definitions
  L-->>A: Tool call
  A->>S: Read business data
  S-->>A: Records
  A->>L: Tool result
  L-->>A: Response stream
  A-->>U: Server-sent events
```

Project creation is shown as a proposal and requires a confirmation click before the frontend submits the project.

## RAG pipeline

PDF text is split into chunks during upload. Configured providers generate embeddings. A document-search tool embeds the query and ranks chunks by cosine similarity. Demo uploads retain text without vectors.

## Validation and errors

Zod parses business entities and AI proposals. Route handlers forward errors to a shared response handler. Errors use `{"error":"message"}`. Authentication and authorization are absent in this build.

## JavaScript examples

The functions in `backend/src/utils/javascript-concepts/index.js` demonstrate closure state, function declaration hoisting, microtask ordering and callback-to-Promise conversion. Jest tests exercise each behavior.

## Verification details

- `backend/src/app.js` applies `validateBusinessBody` to business mutations and uses a shared error handler. Demo API tests exercise these paths.
- `backend/src/runtime-settings.js` parses the port and data mode and checks service endpoint presence in database mode. `backend/tests/operations.test.js` exercises these settings.
- `backend/src/jobs/reminders.js` exports `runDailyReminders`. Tests cover due-task selection and disabled reminders with a stub store.
- `backend/tests/provider-business.test.js` exercises business tool calls, retrieval, streaming, usage totals, summary parsing and embeddings with mocked provider responses.
- `backend/src/store.js` contains the Prisma and Mongoose adapters. Prisma schema validation and generation passed, but live database operations and SQL joins were not executed.
- Redis cache hits and invalidation were tested with a stub. Live Redis and socket transport were not verified.

See [the topic map](TOPIC_IMPLEMENTATION_MAP.md) for the evidence and status of each topic.

## Async error verification

`asyncRoute` in `backend/src/app.js` forwards rejected promises to Express error handling. `backend/tests/async-errors.test.js` exercises a failing dashboard store read. The current handler returns HTTP 400 for that failure. The Git workflow is a proposal in `docs/GIT_WORKFLOW.md`; no branches or PRs were created.
