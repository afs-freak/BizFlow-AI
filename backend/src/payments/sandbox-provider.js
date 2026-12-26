import {randomUUID} from 'node:crypto';
import {CheckoutError} from './provider.js';
export {CheckoutError} from './provider.js';

// Local simulation only. Sessions disappear when the API process restarts.
export function createSandboxPaymentProvider({now = Date.now, lifetimeMs = 600000} = {}) {
  const sessions = new Map();
  function pending(id) {
    const session = sessions.get(id);
    if (!session) throw new CheckoutError(404, 'Sandbox checkout session not found');
    if (session.status !== 'pending') {
      throw new CheckoutError(409, 'Checkout session has already been used');
    }
    if (now() >= session.expiresAt) {
      session.status = 'expired';
      throw new CheckoutError(410, 'Sandbox checkout session expired');
    }
    return session;
  }
  return {
    name: 'sandbox',
    isSimulation: true,
    referencePrefix: 'SANDBOX',
    create(invoiceId, amount, currency) {
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new CheckoutError(409, 'Invoice has no remaining balance');
      }
      for (const [id, session] of sessions) {
        // An in-flight recording must still be able to finish its session.
        if (session.status !== 'processing' && now() >= session.expiresAt + lifetimeMs) {
          sessions.delete(id);
        }
      }
      const session = {id: randomUUID(), invoiceId, amount, currency,
        status: 'pending', expiresAt: now() + lifetimeMs};
      sessions.set(session.id, session);
      return {...session};
    },
    begin(id) {
      const session = pending(id);
      session.status = 'processing';
      return {...session};
    },
    finish(id, status) {
      const session = sessions.get(id);
      if (!session || session.status !== 'processing' ||
          !['completed', 'failed'].includes(status)) {
        throw new CheckoutError(409, 'Checkout session cannot be completed');
      }
      session.status = status;
    },
    cancel(id) {
      const session = pending(id);
      session.status = 'cancelled';
    },
    simulateFailure(id) {
      const session = pending(id);
      session.status = 'failed';
    }
  };
}
