declare module "pg" {
  export class Pool {
    constructor(config?: { connectionString?: string; connectionTimeoutMillis?: number; statement_timeout?: number });
    query(
      text: string,
      params?: readonly unknown[],
    ): Promise<{ rows: unknown[] }>;
  }
}
