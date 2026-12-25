import { NextResponse } from "next/server";
import type { ZodType } from "zod";

export async function readJsonBody(request: Request) {
  try {
    return { ok: true as const, value: await request.json() };
  } catch {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }),
    };
  }
}

/** A refusal with a message the user can act on; anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 409) { super(message); }
}

export function errorResponse(error: unknown, fallback: string) {
  if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function parseBody<T>(request: Request, schema: ZodType<T>, message: string): Promise<T> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new AppError(parsed.error.issues.find((issue) => issue.code === "custom")?.message ?? message, 400);
  return parsed.data;
}
