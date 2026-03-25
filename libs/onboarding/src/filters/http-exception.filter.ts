import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BadRequestError } from '../exceptions/bad-request.error';
import { ForbiddenError } from '../exceptions/forbidden.error';
import { NotFoundError } from '../exceptions/not-found.error';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private logger = new Logger(AllExceptionsFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const contextType = host.getType();

    // Skip Socket.IO requests — let Socket.IO handle them
    if (contextType === 'http') {
      const ctx = host.switchToHttp();
      const request = ctx.getRequest();
      const path = request.url || request.path;

      if (path && path.startsWith('/socket.io')) {
        this.logger.debug(`Skipping exception filter for Socket.IO request: ${path}`);
        return;
      }
    }

    this.logger.error(exception);

    if (contextType === 'http') {
      this.handleHttpException(exception, host);
    }
  }

  private handleHttpException(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let error: string = 'Something went wrong';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      error = JSON.stringify(exception.getResponse());
    } else if (exception instanceof Error) {
      const result = this.errorMapper(exception);
      status = result.status;
      error = result.error;
    }

    response.status(status).json({
      statusCode: status,
      path: ctx.getRequest().url,
      timestamp: new Date().toISOString(),
      error,
    });
  }

  private errorMapper(error: Error): { status: number; error: string } {
    if (error instanceof BadRequestError) {
      return { status: HttpStatus.BAD_REQUEST, error: error.message };
    } else if (error instanceof NotFoundError) {
      return { status: HttpStatus.NOT_FOUND, error: error.message };
    } else if (error instanceof ForbiddenError) {
      return { status: HttpStatus.FORBIDDEN, error: error.message };
    } else {
      return { status: HttpStatus.INTERNAL_SERVER_ERROR, error: 'Something went wrong' };
    }
  }
}
