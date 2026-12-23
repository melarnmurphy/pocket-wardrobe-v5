import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { isAuthorisedCronRequest } from "@/lib/security/cron-auth";
import { generateTrendStories } from "@/lib/domain/trends/stories";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const env = getServerEnv();

    if (!isAuthorisedCronRequest(request, env.CRON_SECRET)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const parsed = parseInt(url.searchParams.get("lookback_hours") ?? "24", 10);
    const lookbackHours = Number.isNaN(parsed) ? 24 : parsed;

    const result = await generateTrendStories({ lookbackHours });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[cron/story-generation]", err);
    return NextResponse.json(
      { ok: false, error: String(err) },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
