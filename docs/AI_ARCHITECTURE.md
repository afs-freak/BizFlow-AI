# AI architecture

## Provider

Set `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` and `EMBEDDING_MODEL` in the root environment file. The service calls OpenAI-compatible chat-completions and embeddings endpoints. Without a key, the assistant returns an explicitly labeled deterministic workspace summary.

## Prompts and structured outputs

`systemPrompt` in `backend/src/ai.js` defines the assistant's role and business-data tools. Project proposals are validated by `parseProposal`. The dashboard summary requests JSON and validates its summary string.

## Tools and agent

The agent offers customer, project, task, invoice, analytics and document lookup tools, plus a project proposal tool. It executes at most four tool-call rounds. The frontend presents a proposal for confirmation and submits the project only after the user confirms. The application has no user identity or tool-level permission enforcement.

## Retrieval

PDF uploads are parsed into 1,200-character chunks. With a provider key, each chunk receives an embedding. Query embeddings are compared with stored vectors using cosine similarity, and the five highest-scoring chunks are returned. This is an in-process retrieval implementation suited to small collections.

## Streaming

The server sends server-sent events for tool activity, text deltas, proposals and completion metadata. After tool selection, the final answer uses the provider's streaming endpoint with usage reporting. The browser reads the event stream incrementally.

## Usage and cost

Prompt and completion tokens reported by the provider are accumulated for the turn. Estimated cost uses the configured per-million rates. Rates must be kept current by the operator. Demo mode has zero provider usage.

## Trust and limitations

Retrieved documents and user input can contain instructions. The system prompt describes retrieved content as business data, but dedicated prompt-injection defenses and permission enforcement are not implemented. Do not use this build with untrusted content or sensitive data.

## Evaluation

`backend/src/evaluation/cases.json` contains synthetic inputs, expected behavior
and criteria. `runEvaluationSet` evaluates deterministic mock JSON responses
and reports individual results and totals. Run `npm run eval:llm -w backend`
or use the Settings panel. The mock suite does not measure live model quality.
Live provider evaluation remains unverified.
