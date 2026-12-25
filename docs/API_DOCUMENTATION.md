# API documentation

Base path is `/api`. This local build has no authentication. All routes operate on the same workspace.

## Resources

| Method | Path | Body / response |
|---|---|---|
| GET | /health | Service and AI mode |
| GET | /dashboard | Metrics, charts, activity and business profile |
| POST | /summary | Business summary and provider mode |
| GET | /{resource} | Array of records |
| GET | /{resource}/{id} | One record |
| POST | /{resource} | Create a record |
| PUT | /{resource}/{id} | Replace editable fields |
| DELETE | /{resource}/{id} | Delete supported records |
| POST | /invoices/{id}/payments | Record a payment |
| POST | /documents | Multipart form with file, optional projectId and customerId |
| GET | /documents/{id}/file | PDF contents |
| PATCH | /notifications/{id} | Mark a notification read |
| POST | /assistant | Stream assistant events |
| GET | /report/projects | Project and employee report |
| GET | /report/tasks | Task, project and employee report |
| GET | /report/payments | Payment, invoice and customer report |
| GET | /report/customer-status | Customer counts by status |

Resource names are customers, employees, projects, tasks, invoices, interactions, business, documents, payments, notifications, activities and conversations. Create and update are supported for customers, employees, projects, tasks, invoices and interactions. Business supports update. Delete supports customers, projects, tasks, documents and interactions. Other methods are unavailable.

List routes accept `search` and `status` query parameters.

## Example bodies

Customer

```json
{"name":"Northstar Studio","contact":"Maya Chen","email":"maya@example.com","status":"Active"}
```

Project

```json
{"name":"Website launch","description":"New storefront","customerId":"c1","status":"Planning","progress":0,"memberIds":["e1"]}
```

Task

```json
{"name":"Review designs","projectId":"p1","status":"To do","priority":"High","deadline":"2026-12-30","assigneeIds":["e1"]}
```

Invoice

```json
{"number":"INV-1001","customerId":"c1","amount":125000,"issuedDate":"2026-12-24","dueDate":"2027-01-24"}
```

Amounts are integer minor units. IDs above refer to the local seed. Database-mode IDs differ.

## Responses

Create returns HTTP 201 and the created record. Update returns the record. Delete returns 204. Missing records return 404. Validation and operation errors return HTTP 400 with an `error` string.

## Assistant

Send `{"message":"Which invoices are unpaid?","conversationId":"optional-id"}`. The response uses server-sent events with JSON data. Events include `delta`, `tool`, `proposal`, `done` and `error`. The done event contains conversation ID, usage, estimated cost and mode.
