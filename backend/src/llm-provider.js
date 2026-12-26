
import {setTimeout as sleep} from 'node:timers/promises';

export class ProviderError extends Error {
  constructor(code, message, diagnostic = {}) {
    super(message);
    this.code = code;
    this.diagnostic = diagnostic;
  }
}

const timeoutError = () =>
  new ProviderError('timeout', 'The AI provider took too long to respond. Please try again.');

const cancelledError = () =>
  new ProviderError('cancelled', 'The request was cancelled.');

const failure = () =>
  new ProviderError('provider', 'The AI provider could not complete the request. Please try again.');

const providerStatuses = new Set([
  'INVALID_ARGUMENT', 'UNAUTHENTICATED', 'PERMISSION_DENIED',
  'NOT_FOUND', 'RESOURCE_EXHAUSTED', 'INTERNAL', 'UNAVAILABLE',
  'DEADLINE_EXCEEDED', 'FAILED_PRECONDITION', 'OUT_OF_RANGE',
  'UNKNOWN', 'UNIMPLEMENTED'
]);

const networkCodes = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET', 'ECONNREFUSED',
  'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET'
]);

function httpError(status, providerStatus) {
  let code = 'http';
  let message = 'The AI provider returned HTTP ' + status + '. Please try again.';

  if (status === 401 || status === 403) {
    code = 'authentication';
    message = 'The AI provider rejected the request (HTTP ' + status + '). Check the provider account configuration.';
  } else if (status === 400 || status === 404) {
    code = 'invalid_request';
    message = 'The AI provider rejected the model or request (HTTP ' + status + '). Check the model and endpoint configuration.';
  } else if (status === 429) {
    code = 'rate_limit';
    message = 'The AI provider rate limit was reached (HTTP 429). Please try again later.';
  } else if (status >= 500) {
    code = 'server';
    message = 'The AI provider is temporarily unavailable (HTTP ' + status + '). Please try again later.';
  }

  return new ProviderError(code, message, {
    httpStatus: status,
    providerResponse: {
      code: status,
      ...(providerStatus ? { status: providerStatus } : {}),
      message
    }
  });
}

async function errorStatus(response, signal) {
  if (!response.body?.getReader) return undefined;

  const reader = response.body.getReader();
  const short = new AbortController();
  const timer = setTimeout(() => short.abort(), 250);

  try {
    const combined = AbortSignal.any([signal, short.signal]);
    const decoder = new TextDecoder();
    let text = '';
    let bytes = 0;

    while (bytes < 8192) {
      const part = await raceSignal(reader.read(), combined);
      if (part.done) break;

      bytes += part.value.byteLength;
      if (bytes > 8192) return undefined;

      text += decoder.decode(part.value, { stream: true });
    }

    const status = JSON.parse(text + decoder.decode())?.error?.status;
    return providerStatuses.has(status) ? status : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

function diagnose(error, operation) {
  const e = error instanceof ProviderError ? error : failure();
  const { httpStatus, providerResponse, networkCode } = e.diagnostic;

  console.warn('[llm-provider]', JSON.stringify({
    event: 'request_failed',
    operation,
    category: e.code,
    ...(httpStatus ? { httpStatus, providerResponse } : {}),
    ...(networkCode ? { networkCode } : {})
  }));
}

function duration(name, fallback) {
  const value = Number(process.env[name]);

  return Number.isSafeInteger(value) && value > 0 && value <= 600000
    ? value
    : fallback;
}

function raceSignal(promise, signal) {
  if (signal.aborted) return Promise.reject(signal.reason);

  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);

    signal.addEventListener('abort', abort, { once: true });

    Promise.resolve(promise)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort));
  });
}

function session(caller) {
  const deadline = new AbortController();

  const timer = setTimeout(
    () => deadline.abort(timeoutError()),
    duration('LLM_TIMEOUT_MS', 120000)
  );

  const signal = caller
    ? AbortSignal.any([caller, deadline.signal])
    : deadline.signal;

  const classify = e => {
    if (deadline.signal.aborted) return timeoutError();
    if (caller?.aborted) return cancelledError();
    if (e instanceof ProviderError) return e;

    const networkCode = e?.cause?.code || e?.code;

    if (
      networkCode === 'ETIMEDOUT' ||
      networkCode === 'UND_ERR_CONNECT_TIMEOUT' ||
      networkCode === 'UND_ERR_HEADERS_TIMEOUT' ||
      e?.name === 'TimeoutError'
    ) {
      return timeoutError();
    }

    if (networkCodes.has(networkCode) || e instanceof TypeError) {
      return new ProviderError(
        'network',
        'The AI provider could not be reached. Please try again.',
        networkCodes.has(networkCode) ? { networkCode } : {}
      );
    }

    return failure();
  };

  return {
    signal,
    classify,
    close: () => clearTimeout(timer)
  };
}

async function open(path, payload, signal) {
  const base = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1')
    .replace(/\/+$/, '');

  const response = await raceSignal(fetch(base + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.LLM_API_KEY
    },
    body: JSON.stringify(payload),
    signal
  }), signal);

  if (!response.ok) {
    const status = await errorStatus(response, signal);
    throw httpError(response.status, status);
  }

  return response;
}

export async function providerJson(path, payload, { signal } = {}) {
  const s = session(signal);

  try {
    const response = await open(path, payload, s.signal);
    return await raceSignal(response.json(), s.signal);
  } catch (e) {
    const error = s.classify(e);
    diagnose(error, path === '/embeddings' ? 'embeddings' : 'chat');
    throw error;
  } finally {
    s.close();
  }
}


export async function providerGeminiEmbedding(
  text,
  { signal, model = 'gemini-embedding-001', taskType = 'RETRIEVAL_QUERY' } = {}
) {
  const s = session(signal);

  try {
    const configuredBase = (
      process.env.LLM_BASE_URL ||
      'https://generativelanguage.googleapis.com/v1beta/openai'
    ).replace(/\/+$/, '');

    const nativeBase = configuredBase.replace(/\/openai$/, '');
    const url = `${nativeBase}/models/${encodeURIComponent(model)}:embedContent`;

    const response = await raceSignal(fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.LLM_API_KEY
      },
      body: JSON.stringify({
        model: `models/${model}`,
        content: {
          parts: [{ text }]
        },
        taskType
      }),
      signal: s.signal
    }), s.signal);

    if (!response.ok) {
      const status = await errorStatus(response, s.signal);
      throw httpError(response.status, status);
    }

    const result = await raceSignal(response.json(), s.signal);

    if (!Array.isArray(result?.embedding?.values) ||
        !result.embedding.values.length ||
        !result.embedding.values.every(Number.isFinite) ||
        !result.embedding.values.some(value => value !== 0)) {
      throw new ProviderError(
        'provider',
        'The embedding provider returned an invalid response.'
      );
    }

    return result.embedding.values;
  } catch (e) {
    const error = s.classify(e);
    diagnose(error, 'embeddings');
    throw error;
  } finally {
    s.close();
  }
}


export async function providerChatStream(payload, { signal, onDelta = () => {}, allowRetry = true } = {}) {
  const s = session(signal);
  const idle = new AbortController();
  const combined = AbortSignal.any([s.signal, idle.signal]);

  let reader;
  let complete = false;

  try {
    let response;
    for (let attempt = 0; ; attempt++) {
      try {
        response = await open('/chat/completions', {...payload, stream: true}, combined);
        break;
      } catch (error) {
        // Only retry an HTTP 503 before a successful stream has opened.
        if (!allowRetry || attempt >= 2 || !(error instanceof ProviderError) ||
            error.diagnostic.httpStatus !== 503) throw error;
        await sleep(250 * 2 ** attempt + Math.floor(Math.random() * 100), undefined, {signal: combined});
      }
    }

    if (!response.body) {
      throw new ProviderError('stream', 'The AI provider returned an empty stream. Please try again.');
    }

    reader = response.body.getReader();

    const decoder = new TextDecoder();

    let buffer = '';
    let content = '';
    let finished = false;
    let doneMarker = false;

    const usage = { input: 0, output: 0 };
    const calls = new Map();
    let fallbackIndex = 0;
    let lastIndex;

    function consume(line) {
      if (!line.startsWith('data:')) return;

      const raw = line.slice(5).trim();

      if (raw === '[DONE]') {
        finished = true;
        doneMarker = true;
        return;
      }

      if (!raw) return;

      let chunk;

      try {
        chunk = JSON.parse(raw);
      } catch {
        throw new ProviderError(
          'stream',
          'The AI response stream was incomplete. Please try again.'
        );
      }

      if (chunk.error) throw failure();

      if (chunk.usage) {
        usage.input = chunk.usage.prompt_tokens || 0;
        usage.output = chunk.usage.completion_tokens || 0;
      }

      for (const choice of chunk.choices || []) {
        if (choice.finish_reason != null) finished = true;

        const delta = choice.delta || {};

        if (typeof delta.content === 'string' && delta.content) {
          content += delta.content;
          onDelta(delta.content);
        }

        for (const part of delta.tool_calls || []) {
          let index = part.index;

          // Gemini may omit the OpenAI-compatible index.
          // Identify calls using their IDs or names where possible.
          if (!Number.isInteger(index)) {
            if (part.id) {
              index = [...calls.entries()].find(([, call]) =>
                call.id === part.id
              )?.[0];
            }

            if (!Number.isInteger(index) && !part.id && part.function?.name) {
              index = [...calls.entries()].find(([, call]) =>
                call.function.name === part.function.name && !call.function.arguments
              )?.[0];
            }

            if (!Number.isInteger(index)) {
              if (!part.id && !part.function?.name && lastIndex !== undefined) {
                index = lastIndex;
              } else {
                while (calls.has(fallbackIndex)) fallbackIndex++;
                index = fallbackIndex++;
              }
            }
          }
          lastIndex = index;

          let call = calls.get(index);
          if (!call) {
            call = { id: part.id || '', type: 'function', function: { name: '', arguments: '' } };
          } else if (part.id && !call.id) {
            call.id = part.id;
          }

          if (part.extra_content) {
            call.extra_content = {
              ...call.extra_content,
              ...part.extra_content,
              ...(part.extra_content.google && {
                google: { ...call.extra_content?.google, ...part.extra_content.google }
              })
            };
          }

          if (part.function?.name && part.function.name !== call.function.name) {
            call.function.name += part.function.name;
          }
          if (part.function?.arguments !== undefined) {
            call.function.arguments += typeof part.function.arguments === 'string'
              ? part.function.arguments
              : JSON.stringify(part.function.arguments);
          }
          calls.set(index, call);
        }
      }
    }

    while (true) {
      const timer = setTimeout(
        () => idle.abort(timeoutError()),
        duration('LLM_STREAM_IDLE_TIMEOUT_MS', 30000)
      );

      let part;

      try {
        part = await raceSignal(reader.read(), combined);
      } finally {
        clearTimeout(timer);
      }

      if (part.done) break;

      buffer += decoder.decode(part.value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        consume(line.replace(/\r$/, ''));
      }

      if (doneMarker) {
        void reader.cancel().catch(() => {});
        break;
      }
    }

    buffer += decoder.decode();

    if (buffer.trim()) {
      consume(buffer.replace(/\r$/, ''));
    }

    if (!finished) {
      throw new ProviderError(
        'stream',
        'The AI response stream ended unexpectedly. Please try again.'
      );
    }

    const toolCalls = [...calls.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, call]) => call);

    for (const call of toolCalls) {
      if (!call.function.name || !call.function.arguments) {
        throw new ProviderError(
          'tool_calls',
          'The AI provider returned incomplete tool-call data. Please try again.'
        );
      }

      try {
        JSON.parse(call.function.arguments);
      } catch {
        throw new ProviderError(
          'tool_calls',
          'The AI provider returned invalid tool arguments. Please try again.'
        );
      }
    }

    complete = true;

    return {
      content,
      toolCalls,
      usage
    };
  } catch (e) {
    const error = idle.signal.aborted
      ? timeoutError()
      : s.classify(e);

    diagnose(error, 'chat_stream');
    throw error;
  } finally {
    if (reader && !complete) {
      void reader.cancel().catch(() => {});
    }

    s.close();
  }
}

export function publicProviderMessage(error) {
  return error instanceof ProviderError
    ? error.message
    : 'The assistant could not complete the request. Please try again.';
}
