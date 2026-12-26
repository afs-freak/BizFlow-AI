import {test,expect} from '@jest/globals';
import {createMockGatewayProvider} from '../src/payments/mock-gateway-provider.js';

test('creates a mock gateway order',async()=>{
  const provider=createMockGatewayProvider();

  const order=await provider.createOrder({
    invoiceId:'invoice-1',
    amount:125000,
    currency:'INR'
  });

  expect(order.id).toMatch(/^mock_order_/);
  expect(order.amount).toBe(125000);
  expect(order.currency).toBe('INR');
});

test('rejects invalid order amounts',async()=>{
  const provider=createMockGatewayProvider();

  await expect(provider.createOrder({
    invoiceId:'invoice-1',
    amount:0,
    currency:'INR'
  })).rejects.toThrow('Invalid checkout details');
});

test('verifies a valid mock payment signature',async()=>{
  const provider=createMockGatewayProvider();

  const order=await provider.createOrder({
    invoiceId:'invoice-1',
    amount:125000,
    currency:'INR'
  });

  const paymentId='mock_pay_123';
  const signature=provider.createTestSignature(order.id,paymentId);

  expect(provider.verifyPayment({
    orderId:order.id,
    paymentId,
    signature
  })).toBe(true);
});

test('rejects an invalid mock payment signature',async()=>{
  const provider=createMockGatewayProvider();

  const order=await provider.createOrder({
    invoiceId:'invoice-1',
    amount:125000,
    currency:'INR'
  });

  expect(provider.verifyPayment({
    orderId:order.id,
    paymentId:'mock_pay_123',
    signature:'invalid'
  })).toBe(false);
});

test('rejects unknown mock orders',()=>{
  const provider=createMockGatewayProvider();

  expect(provider.verifyPayment({
    orderId:'unknown',
    paymentId:'mock_pay_123',
    signature:'a'.repeat(64)
  })).toBe(false);
});