import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Socket } from "node:net";

import { sanitizeLogDetail } from "../../common/utils/log-sanitizer";
import { PrismaService } from "../../database/prisma.service";

type HealthResult = {
  status: "ok" | "error";
  checkedAt: string;
  latencyMs: number;
  detail?: string;
};

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async overall() {
    const [db, redis] = await Promise.all([this.db(), this.redis()]);
    return {
      status: db.status === "ok" && redis.status === "ok" ? "ok" : "error",
      checkedAt: new Date().toISOString(),
      services: { db, redis },
    };
  }

  async db(): Promise<HealthResult> {
    const startedAt = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return this.result("ok", startedAt);
    } catch (error) {
      return this.result("error", startedAt, this.errorMessage(error));
    }
  }

  async redis(): Promise<HealthResult> {
    const startedAt = Date.now();
    const redisUrl = this.config.get<string>("REDIS_URL");
    if (!redisUrl)
      return this.result("error", startedAt, "REDIS_URL is not set");

    try {
      const url = new URL(redisUrl);
      await this.checkTcpPort(url.hostname, Number(url.port || 6379));
      return this.result("ok", startedAt);
    } catch (error) {
      return this.result("error", startedAt, this.errorMessage(error));
    }
  }

  private checkTcpPort(host: string, port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new Socket();
      socket.setTimeout(1500);
      socket.once("connect", () => {
        socket.destroy();
        resolve();
      });
      socket.once("timeout", () => {
        socket.destroy();
        reject(new Error("Redis health check timed out"));
      });
      socket.once("error", reject);
      socket.connect(port, host);
    });
  }

  private result(
    status: HealthResult["status"],
    startedAt: number,
    detail?: string,
  ): HealthResult {
    return {
      status,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      ...(detail ? { detail } : {}),
    };
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error
      ? sanitizeLogDetail(error)
      : "Unknown health check error";
  }
}
