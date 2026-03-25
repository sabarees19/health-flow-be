import { HttpException, HttpStatus } from '@nestjs/common';

export class NotFoundException extends HttpException {
  constructor(message: string, details?: Record<string, unknown>) {
    super(
      {
        statusCode: HttpStatus.NOT_FOUND,
        error: 'Not Found',
        message,
        ...(details && { details }),
      },
      HttpStatus.NOT_FOUND,
    );
  }
}
