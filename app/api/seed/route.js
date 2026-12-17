import { NextResponse } from "next/server";
import { seedTransactions } from "@/actions/seed";

export async function POST() {
  const result = await seedTransactions();
  if (!result.success) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}

export async function GET() {
  return NextResponse.json(
    { error: "Use POST /api/seed while authenticated to load demo data." },
    { status: 405 }
  );
}
