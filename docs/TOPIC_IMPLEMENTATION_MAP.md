# Topic implementation map

The original numbered optional list contains 36 entries. Razorpay is included as a 37th supplemental item from Phase 4. Statuses describe the specific evidence below. A passing demo or stub test does not verify a live database, provider, or browser integration.

| Topic | Required/Optional | Implementation file | Function/component | Evidence and scope | Test file | Status |
|---|---|---|---|---|---|---|
| LLM API integration | Required | backend/src/ai.js | completion, embed | Provider adapter exercised with mocked responses; no live credentials were configured. | backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| Prompt engineering | Required | backend/src/ai.js | systemPrompt | Prompt is defined; model behavior was not evaluated with a live provider. | — | Implemented, not integration-tested. |
| Structured outputs | Required | backend/src/ai.js | parseProposal, businessSummary | Proposal parsing and mocked provider summary JSON are tested. | backend/tests/concepts.test.js; backend/tests/provider-business.test.js | Implemented and tested. |
| Middleware | Required | backend/src/app.js | validateBusinessBody, asyncRoute, createApp | Business validation, request logging, async forwarding and shared errors are exercised. Authentication middleware is absent. | backend/tests/business.test.js; backend/tests/async-errors.test.js | Partial. |
| Problem modeling | Required | backend/prisma/schema.prisma | Project, Task, Invoice | Schema validated by Prisma; demo business records tested, database relations not exercised. | backend/tests/business.test.js | Implemented, not integration-tested. |
| Server-side error handling | Required | backend/src/app.js | createApp | Business validation errors exercise the shared response handler. | backend/tests/business.test.js | Implemented and tested. |
| Environment variables and secrets management | Required | backend/src/runtime-settings.js; backend/src/config.js; .env.example | parseRuntimeSettings, dotenv.config | Runtime settings and endpoint presence are tested. Full secrets-management requirements remain incomplete. | backend/tests/operations.test.js | Partial. |
| Git workflow | Required | docs/GIT_WORKFLOW.md | Branch strategy, pull requests, review checklist, merge strategy | Documents the proposed main/develop workflow. No branches or pull requests were created or verified. | — | Implemented, not integration-tested. |
| Async data fetching | Required | frontend/src/api.js | api | Axios client is used in the built frontend; browser interaction was not tested. | — | Implemented, not integration-tested. |
| Client-side routing | Required | frontend/src/App.jsx | App | Router is included in the successful frontend build; browser navigation was not tested. | — | Implemented, not integration-tested. |
| JavaScript async/await | Required | backend/src/business.js | businessData | Asynchronous business reads are exercised by dashboard API tests. | backend/tests/business.test.js | Implemented and tested. |
| JavaScript closures | Required | backend/src/utils/javascript-concepts/index.js | debounce, runningTotal | Closure state and debounce are tested in concepts.test.js. | backend/tests/concepts.test.js | Implemented and tested. |
| JavaScript event loop | Required | backend/src/utils/javascript-concepts/index.js | eventLoopOrder | Microtask and timer ordering is tested in concepts.test.js. | backend/tests/concepts.test.js | Implemented and tested. |
| JavaScript hoisting | Required | backend/src/utils/javascript-concepts/index.js | invoiceLabel, scopedCount | Function declaration behavior is tested in concepts.test.js. | backend/tests/concepts.test.js | Implemented and tested. |
| Promises vs callbacks | Required | backend/src/utils/javascript-concepts/index.js | callbackTotal, totalPromise | Callback and Promise totals are tested in concepts.test.js. | backend/tests/concepts.test.js | Implemented and tested. |
| React component composition | Required | frontend/src/components.jsx | Card, Modal, State | Reusable components compile in the frontend build; no browser test was run. | — | Implemented, not integration-tested. |
| MongoDB CRUD | Required | backend/src/app.js | createApp | CRUD routes were tested with the demo store, not a live MongoDB instance. | backend/tests/business.test.js | Implemented, not integration-tested. |
| MongoDB schema modeling | Required | backend/src/models.js | customer, interaction | Mongoose schemas exist; live persistence was not exercised. | — | Implemented, not integration-tested. |
| Relational schema design | Required | backend/prisma/schema.prisma | ProjectMember, TaskAssignment | Prisma validation and generation passed; no PostgreSQL migration was run. | — | Implemented, not integration-tested. |
| SQL JOINs | Required | backend/src/store.js | projectReport, taskReport, paymentReport | Report routes were tested with demo data; raw SQL was not executed against PostgreSQL. | — | Implemented, not integration-tested. |
| Function calling | Optional | backend/src/ai.js | runTool | Business tool orchestration was exercised with a mocked provider. | backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| LLM evaluation sets | Optional | backend/tests/ai-evaluation.json | Evaluation cases | Dataset exists for manual evaluation; no evaluation runner or live evaluation was executed. | — | Partial. |
| Multi-step agent | Optional | backend/src/ai.js | assistant | Business lookup and subsequent response were exercised with a mocked provider. | backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| Prompt injection awareness and defenses | Optional | backend/src/ai.js | systemPrompt | Prompt identifies business data; dedicated defenses remain missing. | — | Partial. |
| RAG | Optional | backend/src/ai.js | embed, runTool | Cosine ranking and mocked document retrieval were exercised; live embeddings remain unverified. | backend/tests/concepts.test.js; backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| Streaming responses | Optional | backend/src/ai.js | assistant | Demo and mocked provider streams were exercised; no live provider was used. | backend/tests/business.test.js; backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| Token and cost monitoring | Optional | backend/src/ai.js | assistant | Mocked usage totals and estimated cost were tested; provider reporting remains unverified. | backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| Input sanitization and injection awareness | Optional | backend/src/validation.js | parseEntity | Business field parsing exists; dedicated sanitization and injection handling remain missing. | — | Partial. |
| JWT issuance and verification | Optional | — | — | Not implemented. | — | Missing. |
| OAuth / third-party login | Optional | — | — | Not implemented. | — | Missing. |
| Password hashing | Optional | — | — | Not implemented. | — | Missing. |
| Rate limiting | Optional | — | — | Not implemented. | — | Missing. |
| Role-based authorization | Optional | — | — | Not implemented. | — | Missing. |
| Backend deployment configuration | Optional | backend/Dockerfile | Dockerfile | Compose configuration parses; image build and startup were not verified. | — | Implemented, not integration-tested. |
| File upload handling | Optional | backend/src/app.js | upload route | PDF processing exists; production upload requirements remain incomplete. | — | Partial. |
| Request body validation | Optional | backend/src/validation.js | parseEntity | Business request parsing and error responses are exercised by API tests. | backend/tests/business.test.js | Implemented and tested. |
| API integration tests | Optional | backend/tests/business.test.js | Supertest tests | Supertest exercises demo business routes in business.test.js and operations.test.js. | — | Implemented and tested. |
| Containerization | Optional | docker-compose.yml | services | Compose config parsed; Docker daemon unavailable for startup. | — | Implemented, not integration-tested. |
| Unit tests | Optional | backend/tests/concepts.test.js | Jest tests | Jest ran four suites containing 24 passing tests. | backend/tests/concepts.test.js; backend/tests/operations.test.js; backend/tests/provider-business.test.js | Implemented and tested. |
| Controlled form inputs | Optional | frontend/src/ModulePage.jsx | ModulePage | Controlled forms compile; browser behavior was not tested. | — | Implemented, not integration-tested. |
| Form validation | Optional | frontend/src/ModulePage.jsx | field | Frontend constraints compile; business schema errors were tested on the API only. | — | Implemented, not integration-tested. |
| Loading and error UI | Optional | frontend/src/components.jsx | State | State components compile; UI states were not exercised in a browser. | — | Implemented, not integration-tested. |
| Responsive layout | Optional | frontend/src/style.css | Media queries | Responsive CSS compiles; viewport behavior was not verified. | — | Implemented, not integration-tested. |
| MongoDB aggregation | Optional | backend/src/store.js | customerCounts | Aggregation exists in the MongoDB adapter; live aggregation was not run. | — | Implemented, not integration-tested. |
| Embedding versus referencing | Optional | backend/src/models.js | document, interaction | Mongoose schemas express embedded chunks and references; live persistence was not run. | — | Implemented, not integration-tested. |
| MongoDB indexing | Optional | backend/src/models.js | customer, interaction | Indexes are declared in schemas; database index creation was not verified. | — | Implemented, not integration-tested. |
| Filtering, ordering and grouping | Optional | backend/src/app.js; backend/src/store.js | resource listing, report routes, customerCounts | Demo list filtering and grouped reports run through API tests; live database grouping remains unverified. | backend/tests/business.test.js | Implemented and tested. |
| SQL indexing | Optional | backend/prisma/schema.prisma | Project, Task, Invoice | Indexes are in the validated Prisma schema; database creation was not verified. | — | Implemented, not integration-tested. |
| Normalization | Optional | backend/prisma/schema.prisma | ProjectMember, TaskAssignment | Join models validate in Prisma; relational persistence was not exercised. | — | Implemented, not integration-tested. |
| ORM usage | Optional | backend/src/store.js | createStore | Prisma generation succeeded; live ORM operations were not exercised. | — | Implemented, not integration-tested. |
| Transactions | Optional | backend/src/store.js | recordPayment | Payment behavior was tested in demo mode; Prisma transaction was not exercised. | — | Implemented, not integration-tested. |
| Third-party API integration | Optional | backend/src/ai.js | completion, embed | Provider requests were exercised with mocked responses only. | backend/tests/provider-business.test.js | Implemented, not integration-tested. |
| Redis caching | Optional | backend/src/app.js | dashboard route | Cache hit and invalidation passed with a Redis stub; live Redis was unavailable. | backend/tests/operations.test.js | Implemented, not integration-tested. |
| Scheduled jobs | Optional | backend/src/jobs/reminders.js; backend/src/server.js | runDailyReminders, cron.schedule | Reminder selection and disabled preferences were tested with a stub store; cron timing was not exercised. | backend/tests/operations.test.js | Implemented and tested. |
| Server-side rendering | Optional | — | — | Frontend is a client-rendered Vite SPA. | — | Missing. |
| WebSocket / real-time communication | Optional | backend/src/server.js | Socket.IO server | Notification emission was tested with a stub; a live socket connection was not exercised. | backend/tests/operations.test.js | Implemented, not integration-tested. |
| Razorpay test-mode integration (supplemental) | Optional | — | — | Manual payment records exist; Razorpay integration is not implemented. | — | Missing. |

## Verification scope

Business functionality, mocked provider flows and ordinary runtime checks were exercised. Live provider credentials were absent. The service-control query was unavailable due to host permissions, and Docker was not running. Security-specific implementation and testing were not performed. No user authentication, permission isolation, verified gateway payments, or dedicated prompt-injection defenses are available.

See IMPLEMENTATION_REPORT.md for command results and deployment limitations.
