import crypto from 'node:crypto';

export function createMockGatewayProvider({
  secret = 'local-mock-secret'
} = {}) {
  const orders = new Map();

  function sign(orderId, paymentId) {
    return crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
  }

  return {
    async createOrder({invoiceId, amount, currency}) {
      if (!invoiceId || !Number.isSafeInteger(amount) ||
          amount <= 0 || !/^[A-Z]{3}$/.test(currency)) {
        throw new Error('Invalid checkout details');
      }

      const id = `mock_order_${crypto.randomUUID()}`;

      const order = {
        id,
        invoiceId,
        amount,
        currency
      };

      orders.set(id, order);

      return {...order, keyId: 'mock_public_key'};
    },

    verifyPayment({orderId, paymentId, signature}) {
      const order = orders.get(orderId);

      if (!order || typeof paymentId !== 'string' ||
          !paymentId.startsWith('mock_pay_') ||
          typeof signature !== 'string') {
        return false;
      }

      const expected = Buffer.from(sign(orderId, paymentId), 'hex');

      let received;
      try {
        received = Buffer.from(signature, 'hex');
      } catch {
        return false;
      }

      return received.length === expected.length &&
        crypto.timingSafeEqual(expected, received);
    },

    createTestSignature(orderId, paymentId) {
      if (!orders.has(orderId)) {
        throw new Error('Unknown mock order');
      }

      return sign(orderId, paymentId);
    },

    getOrder(orderId) {
      const order = orders.get(orderId);
      return order ? {...order} : null;
    }
  };
}