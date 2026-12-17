declare module "supertest" {
  interface SuperTestResponse {
    status: number;
    body: Record<string, unknown>;
    text: string;
    headers: Record<string, string | string[] | undefined>;
  }

  interface SuperTestRequest extends PromiseLike<SuperTestResponse> {
    set(field: string, value: string): SuperTestRequest;
    send(payload: string | Record<string, unknown>): SuperTestRequest;
    expect(statusCode: number): SuperTestRequest;
  }

  interface SuperTestAgent {
    get(url: string): SuperTestRequest;
    post(url: string): SuperTestRequest;
    patch(url: string): SuperTestRequest;
    delete(url: string): SuperTestRequest;
  }

  export default function request(app: unknown): SuperTestAgent;
}
