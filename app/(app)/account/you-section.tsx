"use client";

import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";
import type { Profile, PublicProfilePreview } from "@/lib/domain/profile";
import {
  Field,
  FieldError,
  HairlineListRow,
  PillButton,
  Select,
  SheetAction,
  Toggle
} from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { DeletePhotosDialog } from "@/components/garderobe/account/delete-photos-dialog";
import { CloseAccountDialog } from "@/components/garderobe/account/close-account-dialog";
import { ExportRow } from "@/components/garderobe/account/export-row";
import { SuburbPicker } from "@/components/garderobe/account/suburb-picker";
import { showAppToast } from "@/lib/ui/app-toast";
import { searchSuburbsAction } from "./actions";
import {
  updateLocalPrivacyAction,
  updateProfileAction,
  updateSizesAction,
  type ProfileActionState
} from "./profile-actions";
import { deleteAllUserPhotosAction } from "./photos-actions";
import { closeUserAccountAction, getCloseAccountBlockersAction } from "./close-account-actions";
import { requestDataExportAction, checkDataExportReadyAction } from "./export-actions";

const idleState: ProfileActionState = { status: "idle", message: null };
const SIZE_SYSTEMS = ["AU", "UK", "US", "EU"].map((system) => ({ value: system, label: system }));

/** 17a / w3e: how local buyers and sellers know you, your sizes, and what you share. */
export function YouSection({ profile, identityCheck }: { profile: Profile; identityCheck?: ReactNode }) {
  return (
    <>
      <LocalProfileForm profile={profile} identityCheck={identityCheck} />
      <PrivacySection profile={profile} />
      <SizesForm profile={profile} />
    </>
  );
}

function useSavedToast(state: ProfileActionState) {
  useEffect(() => {
    if (state.status === "success" && state.message) showAppToast({ tone: "success", message: state.message });
  }, [state]);
}

function LocalProfileForm({ profile, identityCheck }: { profile: Profile; identityCheck: ReactNode }) {
  const [state, formAction, isPending] = useActionState(updateProfileAction, idleState);
  useSavedToast(state);

  return (
    <PageSection title="buying and selling nearby">
      <form action={formAction} className="flex flex-col gap-s20">
        <div className="grid gap-s20 sm:grid-cols-2">
          <Field
            label="local name"
            name="local_name"
            optional
            defaultValue={profile.local_name ?? ""}
            hint="What people call you on listings and in messages."
          />
          <SuburbPicker
            searchAction={searchSuburbsAction}
            defaultValue={profile.suburb}
            isUnrecognised={Boolean(profile.suburb) && profile.suburb_lat === null}
            hint="Distances are measured from here, never from your address."
          />
        </div>
        {state.status === "error" && state.message ? <FieldError>{state.message}</FieldError> : null}
        <div>
          <PillButton
            type="submit"
            size="compact"
            variant="secondary"
            fullWidth={false}
            pending={isPending}
            pendingLabel="saving"
          >
            save name and suburb
          </PillButton>
        </div>
      </form>
      {identityCheck}
    </PageSection>
  );
}

type Privacy = { show_suburb: boolean; show_wear_count: boolean };

/** Each switch saves as it is pressed. A switch that could not be saved goes back. */
function PrivacySection({ profile }: { profile: Profile }) {
  const saved: Privacy = { show_suburb: profile.show_suburb, show_wear_count: profile.show_wear_count };
  const [privacy, setPrivacy] = useState(saved);
  const [, startTransition] = useTransition();

  function change(key: keyof Privacy, value: boolean) {
    const next = { ...privacy, [key]: value };
    setPrivacy(next);

    const formData = new FormData();
    if (next.show_suburb) formData.set("show_suburb", "on");
    if (next.show_wear_count) formData.set("show_wear_count", "on");

    startTransition(async () => {
      const result = await updateLocalPrivacyAction(idleState, formData);
      if (result.status !== "error") return;
      setPrivacy((current) => ({ ...current, [key]: !value }));
      showAppToast({ tone: "error", message: result.message ?? "We could not save that. Try again." });
    });
  }

  return (
    <PageSection title="what you share">
      <HairlineListRow
        title="show your suburb"
        meta="People see the suburb, never a street or a number."
        trailing={
          <Toggle
            label="show your suburb"
            checked={privacy.show_suburb}
            onChange={(checked) => change("show_suburb", checked)}
          />
        }
      />
      <HairlineListRow
        last
        title="show how often a piece was worn"
        meta="People see the count, never the dates."
        trailing={
          <Toggle
            label="show how often a piece was worn"
            checked={privacy.show_wear_count}
            onChange={(checked) => change("show_wear_count", checked)}
          />
        }
      />
    </PageSection>
  );
}

function SizesForm({ profile }: { profile: Profile }) {
  const [state, formAction, isPending] = useActionState(updateSizesAction, idleState);
  useSavedToast(state);

  return (
    <PageSection title="your sizes">
      <form action={formAction} className="flex flex-col gap-s20">
        <div className="grid gap-s20 sm:grid-cols-3">
          <SizeRow label="tops" name="tops_size" size={profile.tops_size} system={profile.tops_size_system} />
          <SizeRow label="bottoms" name="bottoms_size" size={profile.bottoms_size} system={profile.bottoms_size_system} />
          <SizeRow label="shoes" name="shoes_size" size={profile.shoes_size} system={profile.shoes_size_system} />
        </div>
        <Field
          label="height, cm"
          name="height_cm"
          type="number"
          inputMode="numeric"
          min="1"
          max="299"
          optional
          defaultValue={profile.height_cm ?? ""}
          className="sm:max-w-[calc((100%-40px)/3)]"
        />
        <label className="flex min-h-11 items-center gap-s14 text-body text-ink">
          <input
            type="checkbox"
            name="one_size_either_way"
            defaultChecked={profile.one_size_either_way}
            className="size-5 shrink-0 accent-oxblood"
          />
          include one size either way when browsing nearby
        </label>
        {state.status === "error" && state.message ? <FieldError>{state.message}</FieldError> : null}
        <div>
          <PillButton
            type="submit"
            size="compact"
            variant="secondary"
            fullWidth={false}
            pending={isPending}
            pendingLabel="saving"
          >
            save sizes
          </PillButton>
        </div>
      </form>
    </PageSection>
  );
}

function SizeRow({ label, name, size, system }: { label: string; name: string; size: string | null; system: string }) {
  return (
    <div className="grid grid-cols-2 gap-s8">
      <Field label={label} name={name} defaultValue={size ?? ""} />
      <Select label="system" name={`${name}_system`} defaultValue={system} options={SIZE_SYSTEMS} aria-label={`${label} size system`} />
    </div>
  );
}

/** The self-preview. It leaves out handovers and listings until the real counts are available here. */
export function PublicPreview({ preview }: { preview: PublicProfilePreview }) {
  return (
    <PageSection title="what other people see">
      <p className="text-statement text-ink">{preview.localName || "no local name set"}</p>
      <p className="pt-s4 text-body text-slate">
        {preview.suburb || "suburb hidden"}, joined{" "}
        {preview.joinedAt
          ? new Date(preview.joinedAt).toLocaleDateString("en-AU", { month: "long", year: "numeric" }).toLowerCase()
          : "recently"}
      </p>
      <p className="pt-s14 text-meta text-ink-meta">
        Not shown: your surname, email, prices, wear dates and the rest of your wardrobe.
      </p>
    </PageSection>
  );
}

/** Export, delete the photos, or close the account. */
export function AccountDataSection({ garmentCount }: { garmentCount: number }) {
  const [openDialog, setOpenDialog] = useState<"photos" | "close" | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [blockers, setBlockers] = useState<{ liveListingCount: number; openThreadCount: number } | null>(null);

  async function startClosing() {
    if (isChecking) return;
    setIsChecking(true);
    try {
      setBlockers(await getCloseAccountBlockersAction());
      setOpenDialog("close");
    } catch {
      showAppToast({ tone: "error", message: "We could not check your listings and messages. Try again shortly." });
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <PageSection title="your data">
      <ExportRow requestAction={requestDataExportAction} checkAction={checkDataExportReadyAction} />
      <SheetAction destructive onClick={() => setOpenDialog("photos")}>
        delete my photos, keep the records
      </SheetAction>
      <SheetAction destructive last onClick={startClosing}>
        {isChecking ? "checking your listings and messages" : "close the account"}
      </SheetAction>

      <DeletePhotosDialog
        open={openDialog === "photos"}
        onClose={() => setOpenDialog(null)}
        garmentCount={garmentCount}
        action={deleteAllUserPhotosAction}
      />
      {blockers ? (
        <CloseAccountDialog
          open={openDialog === "close"}
          onClose={() => setOpenDialog(null)}
          liveListingCount={blockers.liveListingCount}
          openThreadCount={blockers.openThreadCount}
          action={closeUserAccountAction}
        />
      ) : null}
    </PageSection>
  );
}
