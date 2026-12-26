import {assertPaymentProvider, CheckoutError} from './provider.js';

const currencies = new Set(['USD', 'EUR', 'GBP', 'INR']);

// Coordinates local checkout sessions with the invoice store. Providers own
// session state; the checkout service owns invoice balance and recording.
export function createPaymentCheckout({store, provider}) {
  assertPaymentProvider(provider);
  const invoiceQueues = new Map();

  async function outstanding(invoiceId) {
    const invoice = await store.get('invoices', invoiceId);
    if (!invoice) throw new CheckoutError(404, 'Invoice not found');
    if (!Number.isSafeInteger(invoice.amount) || invoice.amount <= 0) {
      throw new CheckoutError(409, 'Invoice has an invalid balance');
    }
    const payments = await store.list('payments');
    let paid = 0;
    for (const payment of payments.filter(row => row.invoiceId === invoice.id)) {
      if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0 ||
          !Number.isSafeInteger(paid + payment.amount)) {
        throw new CheckoutError(409, 'Invoice has an invalid balance');
      }
      paid += payment.amount;
    }
    return {invoice, remaining: invoice.amount - paid};
  }

  // Serialize confirmations for the same invoice within this API process.
  async function withInvoiceQueue(invoiceId, operation) {
    const previous = invoiceQueues.get(invoiceId) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    invoiceQueues.set(invoiceId, current);
    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (invoiceQueues.get(invoiceId) === current) invoiceQueues.delete(invoiceId);
    }
  }

  return {
    async create(invoiceId) {
      const {invoice, remaining} = await outstanding(invoiceId);
      if (remaining <= 0) throw new CheckoutError(409, 'Invoice has no remaining balance');
      const currency = (await store.list('business'))[0]?.currency || 'USD';
      if (!currencies.has(currency)) throw new CheckoutError(409, 'Unsupported invoice currency');
      return provider.create(invoice.id, remaining, currency);
    },
    async confirm(sessionId) {
      // Claim before the first await, including when another request is active.
      const session = provider.begin(sessionId);
      let recorded = false;
      try {
        return await withInvoiceQueue(session.invoiceId, async () => {
          const {invoice, remaining} = await outstanding(session.invoiceId);
          if (!Number.isSafeInteger(session.amount) || session.amount <= 0 ||
              session.amount > remaining) {
            throw new CheckoutError(409, 'Invoice balance changed; create a new checkout session');
          }
          if (typeof store.recordPayment !== 'function') {
            throw new Error('Payment recording is not supported by this store');
          }
          const payment = await store.recordPayment(
            invoice.id, session.amount, new Date().toISOString().slice(0, 10),
            provider.referencePrefix + '-' + session.id
          );
          recorded = true;
          provider.finish(session.id, 'completed');
          return {session, invoice, payment};
        });
      } catch (error) {
        // A failure to finalize the session cannot undo a recorded payment.
        if (!recorded) {
          try {
            provider.finish(session.id, 'failed');
          } catch (finishError) {
            throw new AggregateError([error, finishError], 'Checkout and session finalization failed');
          }
        }
        throw error;
      }
    },
    cancel(sessionId) { return provider.cancel(sessionId); },
    ...(provider.isSimulation ? {
      simulateFailure(sessionId) { return provider.simulateFailure(sessionId); }
    } : {})
  };
}
