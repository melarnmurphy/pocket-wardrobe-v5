"use client";

import { Field, FieldError, HairlineListRow, PillButton, Select } from "@/components/garderobe";
import { FileField } from "@/components/wardrobe/file-field";
import { PanelDisclosure } from "@/components/wardrobe/panel-section";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import { readableLabel } from "@/lib/domain/wardrobe/piece";
import type { GarmentDetail } from "@/lib/domain/wardrobe/service";

const toOptions = (values: string[]) => values.map((value) => ({ value, label: readableLabel(value) }));
const FILE_TYPES = toOptions(["model", "texture", "material", "simulation_preset", "thumbnail"]);
const FILE_SOURCES = toOptions(["manual", "designer_asset", "generated", "partner_import", "scan"]);
const ACCEPT =
  ".glb,.gltf,.obj,.fbx,.png,.jpg,.jpeg,.webp,.json,model/gltf-binary,model/gltf+json,image/*,application/json";

/** The files a try-on needs to draw this piece. Few people have them, so this stays closed. */
export function Garment3dFiles({
  garmentId,
  files,
  action
}: {
  garmentId: string;
  files: GarmentDetail["three_d_assets"];
  action: WardrobeAction;
}) {
  const { dispatch, isPending, error } = useWardrobeAction(action, (result) => {
    if (result.status === "success") toastResult(result, "The file is saved.");
  });

  return (
    <PanelDisclosure title={files.length ? `3D files, ${files.length} saved` : "3D files for try-on"}>
      {files.map((file) => (
        <HairlineListRow
          key={file.id}
          title={readableLabel(file.asset_type)}
          meta={[file.file_format?.toUpperCase(), readableLabel(file.source_type)].filter(Boolean).join(" · ")}
          trailing={<span className="text-body text-slate">{readableLabel(file.status)}</span>}
        />
      ))}
      <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s20 pt-s14">
        <input type="hidden" name="garment_id" value={garmentId} />
        <FileField label="file" name="asset_file" accept={ACCEPT} prompt="choose a model or texture" />
        <div className="grid grid-cols-2 gap-s14">
          <Select label="what it is" name="asset_type" options={FILE_TYPES} defaultValue="model" />
          <Select label="where it is from" name="source_type" options={FILE_SOURCES} defaultValue="manual" />
          <Field label="format" name="file_format" placeholder="glb" optional />
          <Field label="fabric" name="material_name" placeholder="silk satin" optional />
          <Field label="weight" name="fabric_weight" placeholder="light" optional />
          <Field label="stretch" name="stretch" placeholder="low" optional />
          <Field label="drape" name="drape" placeholder="fluid" optional />
          <Field label="notes" name="notes" optional />
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
        <PillButton type="submit" size="compact" variant="secondary" pending={isPending} pendingLabel="saving">
          save this file
        </PillButton>
      </form>
    </PanelDisclosure>
  );
}
