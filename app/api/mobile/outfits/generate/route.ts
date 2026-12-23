import { NextRequest, NextResponse } from "next/server";
import { AuthenticationError } from "@/lib/auth";
import { getRequiredMobileUser } from "@/lib/auth-mobile";
import { generateOutfitInputSchema } from "@/lib/domain/outfits";
import { describeOutfitProblem } from "@/lib/domain/outfits/composition";
import { generateOutfitForUser } from "@/lib/domain/outfits/service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await getRequiredMobileUser(request);
    const rawInput = await request.json();
    const parsed = generateOutfitInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.message }, { status: 400 });
    }

    // isPro is false for this iteration, matching app/outfits/actions.ts.
    const outfit = await generateOutfitForUser(parsed.data, false, { supabase, userId: user.id });
    const problem = describeOutfitProblem(outfit);
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 422 });
    }

    return NextResponse.json({ outfit });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Generation failed" },
      { status: 500 }
    );
  }
}
