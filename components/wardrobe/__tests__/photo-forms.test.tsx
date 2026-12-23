// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScanForm } from "@/app/wardrobe/scan/scan-form";
import { AvatarStyler } from "@/components/avatar-styler";
import { RecutSheet } from "@/components/garderobe/wardrobe/recut-sheet";
import { GarmentImageUpload } from "@/components/garment-image-upload";
import { LookbookEntryForm } from "@/components/lookbook-entry-form";
import { AddPiecePanel } from "@/components/wardrobe/add-piece-panel";
import { Garment3dFiles } from "@/components/wardrobe/garment-3d-files";
import { ReceiptForm } from "@/components/wardrobe/receipt-form";
import type { AddPiece } from "@/components/wardrobe/use-add-piece";
import type { PreparedPhoto } from "@/lib/ui/photo";
import { answering } from "./helpers";

const preparePhoto = vi.hoisted(() => vi.fn());
const scanGarmentAction = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ui/photo", async (original) => ({ ...(await original<object>()), preparePhoto }));
vi.mock("@/app/wardrobe/scan/actions", () => ({ scanGarmentAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const MB = 1024 * 1024;
const file = (name: string, type: string, size = 8 * MB) => new File([new Uint8Array(size)], name, { type });
const phonePhoto = file("IMG_1.jpeg", "image/jpeg");
const small = file("IMG_1.jpg", "image/jpeg", 10);
const ready: PreparedPhoto = { status: "ready", file: small, width: 2400, height: 1800 };

beforeEach(() => {
  vi.clearAllMocks();
  preparePhoto.mockResolvedValue(ready);
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  // jsdom has no DataTransfer, which is how a file is put into an input.
  vi.stubGlobal(
    "DataTransfer",
    class {
      files: File[] = [];
      items = { add: (added: File) => this.files.push(added) };
    }
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const fileInput = (index = 0) => document.querySelectorAll<HTMLInputElement>('input[type="file"]')[index];
const choose = (chosen: File | File[], index = 0) =>
  act(async () => fireEvent.change(fileInput(index), { target: { files: [chosen].flat() } }));

const attempt = { state: { status: "idle", message: null }, dispatch: vi.fn(), run: vi.fn(), isPending: false, error: null };
const adding = {
  manual: attempt,
  photo: attempt,
  productLink: attempt,
  receipt: attempt,
  isLinkDead: false,
  dismissDeadLink: vi.fn()
} as unknown as AddPiece;
const addPanel = (source: "photo" | "receipt" | "manual") => (
  <AddPiecePanel open onClose={vi.fn()} source={source} onSourceChange={vi.fn()} adding={adding} canReadPhotos />
);

const forms: Array<[string, string, ReactNode]> = [
  ["another photo of a piece", "piece", <GarmentImageUpload key="f" garmentId="g1" action={answering({})} />],
  ["a replacement photo", "piece", <RecutSheet key="f" open garmentId="g1" onClose={vi.fn()} addImageAction={answering({})} />],
  ["a direct or outfit photo", "piece", addPanel("photo")],
  ["a piece added by hand", "piece", addPanel("manual")],
  ["a receipt in the add panel", "receipt", addPanel("receipt")],
  ["a receipt on its own page", "receipt", <ReceiptForm key="f" action={answering({})} />],
  ["a lookbook reference", "lookbook", <LookbookEntryForm key="f" open onClose={vi.fn()} action={vi.fn()} />]
];

describe("a form that sends a photo", () => {
  it.each(forms)("puts the smaller file in the form for %s", async (_name, use, form) => {
    render(form);
    await choose(phonePhoto);
    expect(preparePhoto).toHaveBeenCalledWith(phonePhoto, use);
    expect(fileInput().files?.[0]).toBe(small);
    expect(screen.getByAltText("the photo you chose")).toBeInTheDocument();
  });

  it.each(forms)("says what to do, and sends nothing, when the photo cannot be opened for %s", async (_name, _use, form) => {
    preparePhoto.mockResolvedValue({ status: "failed", message: "Save it as a JPEG." });
    render(form);
    await choose(phonePhoto);
    expect(screen.getByText("Save it as a JPEG.")).toBeInTheDocument();
    expect(screen.queryByAltText("the photo you chose")).not.toBeInTheDocument();
    expect(fileInput().value).toBe("");
  });
});

describe("a photo that is still being made smaller", () => {
  it("holds the form, then sends it once with the new size", async () => {
    let finish = (_: PreparedPhoto) => {};
    preparePhoto.mockReturnValue(new Promise<PreparedPhoto>((resolve) => (finish = resolve)));
    const action = answering({});
    render(<ReceiptForm action={action} />);
    const form = document.querySelector("form")!;
    // The browser's own check of the input cannot see the test's file.
    form.noValidate = true;
    await choose(phonePhoto);
    expect(screen.getByText("getting your photo ready")).toBeInTheDocument();
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(action).not.toHaveBeenCalled();

    await act(async () => finish(ready));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect((action.mock.calls[0][1] as FormData).get("source_width")).toBe("2400");
  });

  it("is dropped when another photo is chosen", async () => {
    const finish: Array<(photo: PreparedPhoto) => void> = [];
    preparePhoto.mockImplementation(() => new Promise<PreparedPhoto>((resolve) => finish.push(resolve)));
    render(<ReceiptForm action={answering({})} />);
    await choose(phonePhoto);
    await choose(file("second.jpg", "image/jpeg"));
    const second = file("second.jpg", "image/jpeg", 20);
    await act(async () => finish[1]({ ...ready, file: second }));
    await act(async () => finish[0](ready));
    expect(fileInput().files?.[0]).toBe(second);
  });
});

describe("a file that is not a photo", () => {
  it("sends a PDF receipt as it is", async () => {
    render(<ReceiptForm action={answering({})} />);
    const pdf = file("receipt.pdf", "application/pdf", 3 * MB);
    await choose(pdf);
    expect(preparePhoto).not.toHaveBeenCalled();
    expect(fileInput().files?.[0]).toBe(pdf);
  });

  it("refuses a PDF over 4MB", async () => {
    render(<ReceiptForm action={answering({})} />);
    await choose(file("receipt.pdf", "application/pdf", 5 * MB));
    expect(screen.getByText("That file is larger than 4MB. Choose a smaller one.")).toBeInTheDocument();
  });

  it("never redraws a 3D texture", async () => {
    render(<Garment3dFiles garmentId="g1" files={[]} action={answering({})} />);
    await choose(file("weave.png", "image/png", 1 * MB));
    expect(preparePhoto).not.toHaveBeenCalled();
  });
});

describe("the scan", () => {
  it("sends the smaller photo", async () => {
    scanGarmentAction.mockResolvedValue({ status: "error", message: "nothing found" });
    render(<ScanForm />);
    await choose(phonePhoto);
    expect(preparePhoto).toHaveBeenCalledWith(phonePhoto, "scan");
    expect(((scanGarmentAction.mock.calls[0][0] as FormData).get("photo") as File).size).toBe(10);
  });

  it("explains a photo it cannot open", async () => {
    preparePhoto.mockResolvedValue({ status: "failed", message: "Save it as a JPEG." });
    render(<ScanForm />);
    await choose(phonePhoto);
    expect(screen.getByText("Save it as a JPEG.")).toBeInTheDocument();
    expect(scanGarmentAction).not.toHaveBeenCalled();
  });
});

describe("the avatar", () => {
  const upload = vi.fn();
  const generate = vi.fn();
  const styler = () => (
    <AvatarStyler
      garments={[]}
      initialAvatarUrl={null}
      initialLayout={null}
      initialMeasurementSet={null}
      uploadAvatarPhotoAction={upload}
      generateAvatarPhotoAction={generate}
      saveAvatarLayoutAction={vi.fn()}
      saveAvatarMeasurementsAction={vi.fn()}
    />
  );
  beforeEach(() => {
    upload.mockResolvedValue({ status: "error", message: "not today" });
    generate.mockResolvedValue({ status: "error", message: "not today" });
  });

  it("sends the smaller photo", async () => {
    render(styler());
    await choose(phonePhoto);
    expect(preparePhoto).toHaveBeenCalledWith(phonePhoto, "avatar");
    expect(((upload.mock.calls[0][0] as FormData).get("avatar") as File).size).toBe(10);
  });

  it("shares the room in one form between the reference photos", async () => {
    render(styler());
    await choose([phonePhoto, phonePhoto, phonePhoto, phonePhoto], 1);
    expect(preparePhoto).toHaveBeenCalledWith(phonePhoto, "avatar", 1 * MB);
    expect((generate.mock.calls[0][0] as FormData).getAll("references")).toHaveLength(4);
  });

  it("explains a photo it cannot open", async () => {
    preparePhoto.mockResolvedValue({ status: "failed", message: "Save it as a JPEG." });
    render(styler());
    await choose(phonePhoto);
    expect(screen.getByText("Save it as a JPEG.")).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });
});
