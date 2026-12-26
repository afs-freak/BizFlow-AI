// Expected checkout failures can be returned without exposing internal errors.
export class CheckoutError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Session operations are synchronous so a confirmation claims a session
// before any asynchronous store work begins.
export function assertPaymentProvider(provider) {
  const methods = ['create', 'begin', 'finish', 'cancel'];
  if (!provider || typeof provider.name !== 'string' ||
      !/^[a-z][a-z0-9_-]*$/.test(provider.name) ||
      typeof provider.isSimulation !== 'boolean' ||
      typeof provider.referencePrefix !== 'string' ||
      !methods.every(method => typeof provider[method] === 'function') ||
      (provider.isSimulation && typeof provider.simulateFailure !== 'function')) {
    throw new TypeError('Invalid payment provider');
  }
  return provider;
}
