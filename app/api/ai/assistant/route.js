import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { askFinancialCopilot } from "@/lib/ai/gemini";
import { assistantQuestionSchema } from "@/app/lib/schema";
import { getFriendlyErrorMessage } from "@/lib/errors";

export async function POST(req) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    await enforceRateLimit(req, clerkUserId, 1);

    const body = await req.json();
    const parsedBody = assistantQuestionSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues?.[0]?.message || "Invalid question." },
        { status: 400 }
      );
    }

    const { question } = parsedBody.data;
    const result = await askFinancialCopilot({
      question,
      userId: user.id,
    });

    return NextResponse.json({
      success: true,
      reply: result.reply,
      source: result.source,
      modelUsed: result.modelUsed,
      toolsInvoked: result.toolsInvoked || [],
      refused: Boolean(result.refused),
    });
  } catch (error) {
    console.error("[AI Assistant API] Error:", error?.message);
    const status = /unauthorized/i.test(error?.message || "")
      ? 401
      : /too many requests/i.test(error?.message || "")
        ? 429
        : 500;
    return NextResponse.json(
      { error: getFriendlyErrorMessage(error, "Failed to generate AI response") },
      { status }
    );
  }
}
