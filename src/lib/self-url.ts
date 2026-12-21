/** This server's own address. The Studio runs on 3080; next sets PORT to the real one. */
export const selfUrl = (path: string) => `http://127.0.0.1:${process.env.PORT ?? 3000}${path}`;
