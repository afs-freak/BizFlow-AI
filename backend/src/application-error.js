// Expected application failures with a client-facing HTTP status.
export class ApplicationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
