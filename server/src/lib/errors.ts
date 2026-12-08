/** Eroare de aplicație, transformată de errorHandler în răspunsul JSON standard. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Autentificare necesară') =>
  new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Nu ai dreptul să faci această acțiune') =>
  new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Resursa nu a fost găsită') =>
  new AppError(404, 'NOT_FOUND', message);
export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);
