import "reflect-metadata";

import { Logger, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";

import { AppModule } from "./app.module";
import { ApiExceptionFilter } from "./common/filters/api-exception.filter";

type RequestWithId = Request & { requestId?: string };

export async function bootstrap(): Promise<void> {
  const logger = new Logger("HttpRequest");
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const webOrigin = config.get<string>("WEB_ORIGIN", "http://localhost:3000");
  const port = config.get<number>("PORT", 4000);

  app.setGlobalPrefix("api/v1");
  app.use((request: RequestWithId, response: Response, next: NextFunction) => {
    const startedAt = Date.now();
    const incomingRequestId = request.header("x-request-id");
    const requestId = incomingRequestId || randomUUID();
    request.requestId = requestId;
    response.setHeader("x-request-id", requestId);
    response.on("finish", () => {
      const matchId =
        request.params?.matchId ?? request.params?.matchCode ?? null;
      logger.log(
        JSON.stringify({
          requestId,
          method: request.method,
          path: request.originalUrl ?? request.url,
          matchId,
          status: response.statusCode,
          latencyMs: Date.now() - startedAt,
        }),
      );
    });
    next();
  });
  app.use(helmet());
  app.enableCors({
    origin: webOrigin
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(port);
}

if (require.main === module) {
  void bootstrap();
}
