import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthenticationError } from "@/lib/auth";
import { getRequiredMobileUser } from "@/lib/auth-mobile";
import {
  ACCEPTABLE_DRAFT_COLUMNS,
  buildDraftAcceptance,
  type AcceptableDraft
} from "@/lib/domain/wardrobe/draft-acceptance";
import {
  acceptGarmentDraftTransaction,
  DraftAlreadyReviewedError
} from "@/lib/domain/wardrobe/service";

export const dynamic = "force-dynamic";

const acceptDraftSchema = z.object({
  draft_id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100),
  colour: z.string().trim().max(100).optional(),
  brand: z.string().trim().max(120).optional(),
  material: z.string().trim().max(120).optional(),
  style: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional()
});

/**
 * Turns a draft into a garment for the native app's photo capture flow. The web review page saves
 * through the same transaction. The app sends no price, currency or shop, so those come from the
 * draft.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const { user, supabase } = await getRequiredMobileUser(request);
    const ctx = { supabase, userId: user.id };

    const rawInput = await request.json();
    const parsed = acceptDraftSchema.safeParse(rawInput);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.message }, { status: 400 });
    }
    const values = parsed.data;

    const { data, error: draftError } = await supabase
      .from("garment_drafts")
      .select(ACCEPTABLE_DRAFT_COLUMNS)
      .eq("id", values.draft_id)
      .eq("user_id", user.id)
      .single();

    if (draftError || !data) {
      return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    }
    const draft = data as unknown as AcceptableDraft;
    if (draft.status !== "pending") throw new DraftAlreadyReviewedError();

    const garmentId = await acceptGarmentDraftTransaction(
      buildDraftAcceptance(user.id, draft, values),
      ctx
    );

    return NextResponse.json({ garment_id: garmentId });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof DraftAlreadyReviewedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save garment" },
      { status: 500 }
    );
  }
}
