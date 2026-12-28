export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const notFound = (what) => new HttpError(404, `${what} not found.`);

export function parseId(value, what) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 4294967295) throw notFound(what);
  return id;
}
