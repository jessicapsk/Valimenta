export abstract class DomainError extends Error {
  public readonly code: string;

  protected constructor(message: string, code: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class BusinessRuleError extends DomainError {
  constructor(message: string, code = 'BUSINESS_RULE_VIOLATION') {
    super(message, code);
  }
}

export class ValidationDomainError extends DomainError {
  constructor(message: string, code = 'VALIDATION_ERROR') {
    super(message, code);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Não autenticado.', code = 'UNAUTHORIZED') {
    super(message, code);
  }
}

export class ResourceNotFoundError extends DomainError {
  constructor(message = 'Recurso não encontrado.', code = 'RESOURCE_NOT_FOUND') {
    super(message, code);
  }
}

export class MethodNotAllowedError extends DomainError {
  constructor(
    message = 'O histórico de movimentações é imutável e somente para leitura.',
    code = 'METHOD_NOT_ALLOWED',
  ) {
    super(message, code);
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, code = 'RESOURCE_CONFLICT') {
    super(message, code);
  }
}

export class ServiceUnavailableError extends DomainError {
  constructor(message = 'Serviço indisponível.', code = 'SERVICE_UNAVAILABLE') {
    super(message, code);
  }
}
