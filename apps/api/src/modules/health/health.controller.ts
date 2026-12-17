import { Controller, Get } from "@nestjs/common";

import { PublicRoute } from "../../common/decorators/public-route.decorator";
import { HealthService } from "./health.service";

@PublicRoute()
@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  overall() {
    return this.healthService.overall();
  }

  @Get("db")
  db() {
    return this.healthService.db();
  }

  @Get("redis")
  redis() {
    return this.healthService.redis();
  }
}
