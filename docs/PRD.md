# Product requirements

## Overview and vision

BizFlow AI brings customer relationships, project delivery and billing into one workspace for small businesses. The assistant summarizes records and can propose a project for the user to create.

## Problem

Small teams often maintain customer, delivery and billing records in separate tools. This makes it difficult to understand current work and identify outstanding payments.

## Goals

- Provide a shared view of revenue, customers and delivery.
- Keep customer interactions alongside customer records.
- Track tasks, deadlines, invoices and payments.
- Make business data accessible through an assistant when a provider is configured.

## Target users and personas

- **Owner:** Reviews revenue and outstanding invoices, and maintains workspace settings.
- **Manager:** Creates projects, assigns team members and tracks deadlines.
- **Employee:** Reviews assigned work and updates task status.
- **Administrator:** Maintains team records and workspace details.

These personas describe intended usage. The current local build does not enforce separate identities or roles.

## Functional requirements and acceptance criteria

| Feature | User story | Acceptance criteria |
|---|---|---|
| Overview | As an owner, I want a current business overview. | Metrics and charts reflect stored records and update after edits. |
| CRM | As a manager, I want customer profiles and interaction history. | Customers can be created, viewed, edited, searched and deleted; notes appear in the profile. |
| Projects | As a manager, I want to track delivery. | Projects support status, progress, dates and employee assignments. |
| Tasks | As a team member, I want to track work. | Tasks reference projects and support assignees, priority and status changes. |
| Billing | As an owner, I want to track receivables. | Invoices have customer references and payment records update their status. |
| Documents | As a manager, I want to find business PDFs. | Uploaded PDFs can be viewed and deleted; configured embeddings support retrieval. |
| Assistant | As an owner, I want answers grounded in workspace data. | The configured provider can call business tools and propose projects for confirmation. |
| Notifications | As a manager, I want timely reminders. | New tasks and recorded payments generate notifications; due-today tasks are checked daily. |
| Settings | As an owner, I want consistent reporting currency. | Workspace name and currency can be edited. |

## Use cases

1. Create a customer, create a project for that customer, then assign a task to a team member.
2. Create an invoice and record a payment; review the updated invoice and dashboard.
3. Upload a PDF, configure an embedding provider and ask a document-related question.
4. Ask the assistant to propose a project, review the proposal and confirm creation.

## Nonfunctional requirements

The interface should adapt to desktop and mobile screens, use consistent controls and show loading, empty and error states. Business amounts are stored in minor currency units. The local demo should run without external API credentials.

## Constraints and assumptions

The current build assumes one trusted workspace. It lacks production identity and authorization features. The database deployment requires Docker or separately provisioned services. The AI provider must support the OpenAI-compatible endpoints used by the application.

## Success metrics

For an assessment run, measure successful completion of the four use cases, passing automated tests and accuracy of dashboard totals against stored records. In a future production pilot, track time to prepare a business summary and the proportion of tasks with an assigned owner.

## Future enhancements

Add identity and permissions, verified payment gateway integration, production operational controls, richer document management and tenant isolation.

## Assessment audit

Business acceptance checks cover demo customer CRUD, project and task assignment, invoice recording, reporting, and dashboard calculations. The assistant's business lookup, document retrieval and streaming paths were exercised with a mocked provider. Live provider and database acceptance remain outstanding.

The intended owner, manager and employee personas are not enforced identities. The current workspace is for trusted local evaluation only. The assessment is incomplete.

## Latest completion status

Git workflow guidance now covers the proposed main and develop branches, review and merges. Identity, permissions and production configuration remain incomplete.
