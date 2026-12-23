import { AuthenticationError } from "@/lib/auth";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import {
  getActiveAvatarMeasurementSet,
  getAvatarProfile
} from "@/lib/domain/avatar/service";
import { SignedOutState } from "@/components/garderobe";
import { AvatarStyler } from "@/components/avatar-styler";
import {
  generateAvatarPhotoAction,
  saveAvatarMeasurementsAction,
  saveAvatarLayoutAction,
  uploadAvatarPhotoAction
} from "@/app/wardrobe/avatar-actions";

export default async function ClosetAvatarPage() {
  try {
    const [garments, avatarProfile, avatarMeasurementSet] = await Promise.all([
      listWardrobeGarments(),
      getAvatarProfile(),
      getActiveAvatarMeasurementSet()
    ]);

    return (
      <div className="flex flex-col gap-s20">
        <AvatarStyler
          garments={garments}
          initialAvatarUrl={avatarProfile?.avatar_url ?? null}
          initialLayout={avatarProfile?.layout_json ?? null}
          initialMeasurementSet={avatarMeasurementSet}
          uploadAvatarPhotoAction={uploadAvatarPhotoAction}
          generateAvatarPhotoAction={generateAvatarPhotoAction}
          saveAvatarLayoutAction={saveAvatarLayoutAction}
          saveAvatarMeasurementsAction={saveAvatarMeasurementsAction}
        />
      </div>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return <SignedOutState next="/wardrobe/avatar" />;
    }
    throw error;
  }
}
