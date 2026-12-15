export class ApiError extends Error {
  constructor(message, { status = 400, field = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
  }
}
