import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = {
    status: "ok",
    service: "cashwise-ai",
    timestamp: new Date().toISOString(),
    database: "unconfigured",
  };

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(payload, { status: 200 });
  }

  try {
    await db.$queryRaw`SELECT 1`;
    payload.database = "connected";
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      {
        ...payload,
        status: "degraded",
        database: "error",
        error: error?.message || "Database ping failed",
      },
      { status: 503 }
    );
  }
}
