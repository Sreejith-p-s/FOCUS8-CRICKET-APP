import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";

export type LiveScoreEvent =
  | "match:score-updated"
  | "match:wicket"
  | "match:innings-ended"
  | "match:completed"
  | "match:correction-made"
  | "match:error";

@WebSocketGateway({
  cors: {
    origin: process.env.WEB_ORIGIN?.split(",") ?? ["http://localhost:3000"],
    credentials: true,
  },
})
export class LiveScoreGateway {
  @WebSocketServer()
  private server!: Server;

  @SubscribeMessage("match:subscribe")
  async subscribe(
    @MessageBody() body: { matchCode?: string },
    @ConnectedSocket() client: Socket,
  ): Promise<{ joined: string } | { error: string }> {
    if (!body.matchCode) {
      return { error: "matchCode is required" };
    }

    const room = this.room(body.matchCode);
    await client.join(room);
    return { joined: room };
  }

  @SubscribeMessage("match:unsubscribe")
  async unsubscribe(
    @MessageBody() body: { matchCode?: string },
    @ConnectedSocket() client: Socket,
  ): Promise<{ left: string } | { error: string }> {
    if (!body.matchCode) {
      return { error: "matchCode is required" };
    }

    const room = this.room(body.matchCode);
    await client.leave(room);
    return { left: room };
  }

  emitToMatch(
    matchCode: string,
    event: LiveScoreEvent,
    payload: unknown,
  ): void {
    this.server.to(this.room(matchCode)).emit(event, payload);
  }

  private room(matchCode: string): string {
    return `match:${matchCode}`;
  }
}
