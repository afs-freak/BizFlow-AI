
import crypto from 'node:crypto';
import Razorpay from 'razorpay';

export function createRazorpayProvider({
  keyId = process.env.RAZORPAY_KEY_ID,
  keySecret = process.env.RAZORPAY_KEY_SECRET
} = {}) {
  if (!keyId || !keySecret) {
    throw new Error('Razorpay configuration is missing');
  }

  const razorpay = new Razorpay({
    key_id: keyId,
    key_secret: keySecret
  });

  async function createOrder({ invoiceId, amount, currency }) {
    if (
      !invoiceId ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !/^[A-Z]{3}$/.test(currency)
    ) {
      throw new Error('Invalid checkout details');
    }

    const order = await razorpay.orders.create({
      amount,
      currency,
      receipt: `inv_${invoiceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30)}`,
      notes: { invoiceId }
    });

    return {
      id: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId
    };
  }

  function verifySignature({ orderId, paymentId, signature }) {
    if (
      typeof orderId !== 'string' ||
      typeof paymentId !== 'string' ||
      typeof signature !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      return false;
    }

    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest();

    const received = Buffer.from(signature, 'hex');

    return received.length === expected.length &&
      crypto.timingSafeEqual(expected, received);
  }

  return {
    name: 'razorpay',
    keyId,
    createOrder,
    verifySignature,
    fetchOrder: id => razorpay.orders.fetch(id),
    fetchPayment: id => razorpay.payments.fetch(id)
  };
}
