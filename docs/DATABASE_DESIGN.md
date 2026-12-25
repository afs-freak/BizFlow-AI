# Database design

## PostgreSQL

The Prisma schema is in `backend/prisma/schema.prisma` and the initial migration is in `backend/prisma/migrations`.

| Model | Key and relationships | Purpose |
|---|---|---|
| Business | UUID string primary key | Workspace name and currency |
| Employee | Primary key, business foreign key, unique email | Team directory |
| Project | Primary key, business foreign key | Delivery plan and customer reference |
| ProjectMember | Project and employee composite primary key | Many-to-many assignment |
| Task | Primary key, project foreign key | Work item |
| TaskAssignment | Task and employee composite primary key | Task ownership |
| Invoice | Primary key, business foreign key, unique number | Billing in minor units |
| Payment | Primary key, invoice foreign key | Recorded payment |
| Notification | Primary key | Read state and message |

Project and invoice business/status indexes and task project/status indexes support common lookups. Join tables avoid duplicating employee data. Customer identifiers reference MongoDB records across database boundaries, so PostgreSQL does not enforce those references.

## MongoDB

Mongoose schemas define customers, interactions, documents, conversations and activities. Customer name and email and interaction customer ID are indexed. Interactions reference customers independently. Document chunks and their vectors are embedded in each document.

## Reports

`store.js` contains SQL JOIN queries for projects and members, tasks and assignees, and payments and invoices. The payment report resolves customer names from MongoDB in application code. Customer status counts use a MongoDB aggregation with grouping and sorting.

## Transactions

Database-mode payment recording uses a Prisma transaction to create a payment and update its invoice. Project membership and task assignment changes use nested Prisma writes. There is no distributed transaction across PostgreSQL and MongoDB.

## Demo mode

The demo store uses `backend/data/demo.json`. It serializes file writes and returns copies of records. It is intended for a single local process.
