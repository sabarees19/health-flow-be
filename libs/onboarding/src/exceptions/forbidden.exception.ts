import { HttpException, HttpStatus } from '@nestjs/common';

export class ForbiddenException extends HttpException {
  constructor(message: string, details?: Record<string, unknown>) {
    super(
      {
        statusCode: HttpStatus.FORBIDDEN,
        error: 'Forbidden',
        message,
        ...(details && { details }),
      },
      HttpStatus.FORBIDDEN,
    );
  }
}
