
import {jest, test, expect, beforeEach} from '@jest/globals';
import crypto from 'node:crypto';

const mockCreate = jest.fn();
const mockFetchOrder = jest.fn();
const mockFetchPayment = jest.fn();

jest.unstable_mockModule('razorpay', () => ({
  default: jest.fn().mockImplementation(() => ({
    orders: {
      create: mockCreate,
      fetch: mockFetchOrder
    },
    payments: {
      fetch: mockFetchPayment
    }
  }))
}));

const {createRazorpayProvider} =
  await import('../src/payments/razorpay-provider.js');

beforeEach(() => {
  jest.clearAllMocks();
});

test('creates an order using the supplied minor-unit amount', async () => {
  mockCreate.mockResolvedValue({
    id: 'order_test123',
    amount: 125000,
    currency: 'INR'
  });

  const provider = createRazorpayProvider({
    keyId: 'test_key',
    keySecret: 'test_secret'
  });

  const result = await provider.createOrder({
    invoiceId: 'invoice-123',
    amount: 125000,
    currency: 'INR'
  });

  expect(mockCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: 125000,
      currency: 'INR'
    })
  );

  expect(result.id).toBe('order_test123');
  expect(result.keyId).toBe('test_key');
});

test('rejects invalid order amounts', async () => {
  const provider = createRazorpayProvider({
    keyId: 'test_key',
    keySecret: 'test_secret'
  });

  await expect(
    provider.createOrder({
      invoiceId: 'invoice-123',
      amount: 0,
      currency: 'INR'
    })
  ).rejects.toThrow('Invalid checkout details');

  expect(mockCreate).not.toHaveBeenCalled();
});

test('verifies a valid checkout signature', () => {
  const secret = 'test_secret';
  const orderId = 'order_test123';
  const paymentId = 'pay_test123';

  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const provider = createRazorpayProvider({
    keyId: 'test_key',
    keySecret: secret
  });

  expect(provider.verifySignature({
    orderId,
    paymentId,
    signature
  })).toBe(true);
});

test('rejects an invalid checkout signature', () => {
  const provider = createRazorpayProvider({
    keyId: 'test_key',
    keySecret: 'test_secret'
  });

  expect(provider.verifySignature({
    orderId: 'order_test123',
    paymentId: 'pay_test123',
    signature: 'a'.repeat(64)
  })).toBe(false);
});

test('rejects missing credentials', () => {
  expect(() => createRazorpayProvider({
    keyId: '',
    keySecret: ''
  })).toThrow('Razorpay configuration is missing');
});

test('rejects malformed signatures', () => {
  const provider = createRazorpayProvider({
    keyId: 'test_key',
    keySecret: 'test_secret'
  });

  for (const signature of ['', 'invalid', '1234', null]) {
    expect(provider.verifySignature({
      orderId: 'order_test123',
      paymentId: 'pay_test123',
      signature
    })).toBe(false);
  }
});

test('rejects missing order or payment identifiers', () => {
  const provider = createRazorpayProvider({
    keyId: 'test_key',
    keySecret: 'test_secret'
  });

  expect(provider.verifySignature({
    orderId: '',
    paymentId: 'pay_test123',
    signature: 'a'.repeat(64)
  })).toBe(false);

  expect(provider.verifySignature({
    orderId: 'order_test123',
    paymentId: '',
    signature: 'a'.repeat(64)
  })).toBe(false);
});