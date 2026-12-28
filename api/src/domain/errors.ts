type ErrorCode =
  | 'db_unavailable'
  | 'email_taken'
  | 'file_too_large'
  | 'forbidden'
  | 'invalid_credentials'
  | 'invalid_transition'
  | 'not_found'
  | 'unauthorized'
  | 'unsupported_type'
  | 'validation_error'

// Não conhece HTTP: quem traduz o código em status é http/errors.ts.
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message)
  }
}
