import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { sanitizeLogDetail } from "../utils/log-sanitizer";

type RequestWithId = Request & { requestId?: string };

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<RequestWithId>();
    const response = ctx.getResponse<Response>();
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const errorResponse = isHttpException ? exception.getResponse() : null;
    const code = this.code(status, errorResponse, isHttpException);
    const message = this.message(errorResponse, isHttpException);

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(
        JSON.stringify({
          requestId: request.requestId ?? null,
          method: request.method,
          path: request.url,
          status,
          code,
          detail: sanitizeLogDetail(exception),
        }),
      );
    }

    response.status(status).json({
      requestId: request.requestId,
      code,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private message(
    errorResponse: unknown,
    isHttpException: boolean,
  ): string | string[] {
    if (!isHttpException) {
      return "Internal server error";
    }
    if (
      typeof errorResponse === "object" &&
      errorResponse !== null &&
      "message" in errorResponse
    ) {
      const message = errorResponse.message;
      if (typeof message === "string" || Array.isArray(message)) return message;
    }
    if (typeof errorResponse === "string") return errorResponse;
    return "Request failed";
  }

  private code(
    status: number,
    errorResponse: unknown,
    isHttpException: boolean,
  ): string {
    if (!isHttpException) {
      return "INTERNAL_SERVER_ERROR";
    }
    if (
      typeof errorResponse === "object" &&
      errorResponse !== null &&
      "error" in errorResponse &&
      typeof errorResponse.error === "string"
    ) {
      return errorResponse.error.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
    }
    return `HTTP_${status}`;
  }
}
