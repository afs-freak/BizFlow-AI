import {test, expect, jest} from '@jest/globals';
import {createPaymentCheckout} from '../src/payments/checkout.js';
import {assertPaymentProvider} from '../src/payments/provider.js';
import {createSandboxPaymentProvider} from '../src/payments/sandbox-provider.js';

function fixture() {
  const invoice = {id: 'invoice-1', amount: 1000};
  const payments = [];
  const store = {
    invoice,
    async get(_key, id) { return this.invoice?.id === id ? {...this.invoice} : null; },
    async list(key) {
      return key === 'business' ? [{currency: 'USD'}] : payments.map(p => ({...p}));
    },
    async recordPayment(invoiceId, amount, date, reference) {
      await Promise.resolve();
      const payment = {invoiceId, amount, date, reference};
      payments.push(payment);
      return payment;
    }
  };
  const provider = createSandboxPaymentProvider();
  return {store, payments, provider, checkout: createPaymentCheckout({store, provider})};
}

test('the checkout requires a complete provider interface', () => {
  expect(() => assertPaymentProvider({name: 'sandbox'})).toThrow('Invalid payment provider');
  const provider = createSandboxPaymentProvider();
  expect(assertPaymentProvider(provider)).toBe(provider);
});

test('missing and invalid invoices cannot start checkout', async () => {
  const {store, checkout} = fixture();
  await expect(checkout.create('missing')).rejects.toMatchObject({status: 404});
  for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, null]) {
    store.invoice.amount = amount;
    await expect(checkout.create('invoice-1')).rejects.toMatchObject({status: 409});
  }
});

test('an invoice removed after checkout fails the session', async () => {
  const {store, checkout} = fixture();
  const session = await checkout.create('invoice-1');
  store.invoice = null;
  await expect(checkout.confirm(session.id)).rejects.toMatchObject({status: 404});
  await expect(checkout.confirm(session.id)).rejects.toMatchObject({status: 409});
});

test('a failed write closes the session and releases the invoice queue', async () => {
  const {store, checkout} = fixture();
  const first = await checkout.create('invoice-1');
  const second = await checkout.create('invoice-1');
  const record = store.recordPayment;
  store.recordPayment = async () => { throw new Error('Write failed'); };
  await expect(checkout.confirm(first.id)).rejects.toThrow('Write failed');
  await expect(checkout.confirm(first.id)).rejects.toMatchObject({status: 409});
  store.recordPayment = record;
  await expect(checkout.confirm(second.id)).resolves.toMatchObject({payment: {amount: 1000}});
});

test('concurrent sessions cannot both collect the same outstanding balance', async () => {
  const {checkout, payments} = fixture();
  const first = await checkout.create('invoice-1');
  const second = await checkout.create('invoice-1');
  const results = await Promise.allSettled([
    checkout.confirm(first.id), checkout.confirm(second.id), checkout.confirm(first.id)
  ]);
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
  expect(results.filter(result => result.status === 'rejected')).toHaveLength(2);
  expect(payments).toHaveLength(1);
});

test('non-simulation providers do not expose simulation actions', () => {
  const {simulateFailure, ...provider} = createSandboxPaymentProvider();
  provider.isSimulation = false;
  const checkout = createPaymentCheckout({store: {}, provider});
  expect(checkout.simulateFailure).toBeUndefined();
});

test('cleanup retains a processing session until it can finish', () => {
  let time = 0;
  const provider = createSandboxPaymentProvider({now: () => time, lifetimeMs: 10});
  const session = provider.create('invoice-1', 100, 'USD');
  provider.begin(session.id);
  time = 100;
  provider.create('invoice-2', 100, 'USD');
  expect(() => provider.finish(session.id, 'completed')).not.toThrow();
});

test('a finalization error does not mark a recorded payment as failed', async () => {
  const {store, payments, provider} = fixture();
  const finish = jest.fn(() => { throw new Error('Finalization failed'); });
  const checkout = createPaymentCheckout({store, provider: {...provider, finish}});
  const session = await checkout.create('invoice-1');
  await expect(checkout.confirm(session.id)).rejects.toThrow('Finalization failed');
  expect(payments).toHaveLength(1);
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish).toHaveBeenCalledWith(session.id, 'completed');
  await expect(checkout.confirm(session.id)).rejects.toMatchObject({status: 409});
});

test('a failed session cleanup preserves the original recording error', async () => {
  const {store, provider} = fixture();
  const writeError = new Error('Write failed');
  const finishError = new Error('Cleanup failed');
  store.recordPayment = async () => { throw writeError; };
  const checkout = createPaymentCheckout({
    store, provider: {...provider, finish() { throw finishError; }}
  });
  const session = await checkout.create('invoice-1');
  await expect(checkout.confirm(session.id)).rejects.toMatchObject({
    message: 'Checkout and session finalization failed',
    errors: [writeError, finishError]
  });
});
