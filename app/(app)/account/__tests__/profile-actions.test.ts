import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateProfileAction, updateSuburbAction } from "@/app/account/profile-actions";
import { setMySuburb } from "@/lib/backend";
import { BackendError } from "@/lib/backend/errors";
import { clearSuburb, getOrCreateProfile, updateLocalName } from "@/lib/domain/profile/service";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/backend", async () => ({
  isBackendError: (await import("@/lib/backend/errors")).isBackendError,
  setMySuburb: vi.fn()
}));
vi.mock("@/lib/domain/profile/service", () => ({
  clearSuburb: vi.fn(),
  completeOnboarding: vi.fn(),
  getOrCreateProfile: vi.fn(),
  updateLocalName: vi.fn(),
  updateLocalPrivacy: vi.fn(),
  updateSizes: vi.fn()
}));

const GLENELG = { suburb: "glenelg", suburb_lat: -34.98, suburb_lng: 138.52 };
const UNLISTED = new BackendError("invalid", "Local selling does not reach that suburb yet.");

function save(suburb: string) {
  const formData = new FormData();
  formData.set("local_name", "esther");
  formData.set("suburb", suburb);
  return updateProfileAction({ status: "idle", message: null }, formData);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getOrCreateProfile).mockResolvedValue(GLENELG as never);
});

describe("saving a name and suburb", () => {
  it("leaves the suburb to the Python API", async () => {
    expect(await save(" norwood, SA ")).toEqual({ status: "success", message: "Saved." });
    expect(setMySuburb).toHaveBeenCalledWith("norwood, SA");
    expect(updateLocalName).toHaveBeenCalledWith("esther");
  });

  it("keeps the name and gives the API's reason when the suburb is refused", async () => {
    vi.mocked(setMySuburb).mockRejectedValue(UNLISTED);
    expect(await save("narnia")).toEqual({
      status: "error",
      message: "Your name is saved, but not the suburb. Local selling does not reach that suburb yet."
    });
    expect(updateLocalName).toHaveBeenCalledWith("esther");
  });

  it("does not need the API for a suburb that is already placed", async () => {
    expect((await save("Glenelg")).status).toBe("success");
    expect(setMySuburb).not.toHaveBeenCalled();
  });

  it("places an old suburb that was saved without a centre", async () => {
    vi.mocked(getOrCreateProfile).mockResolvedValue({ suburb: "glenelg", suburb_lat: null, suburb_lng: null } as never);
    expect((await save("glenelg")).status).toBe("success");
    expect(setMySuburb).toHaveBeenCalledWith("glenelg");
  });

  it("clears the suburb when the field is empty", async () => {
    expect((await save(" ")).status).toBe("success");
    expect(clearSuburb).toHaveBeenCalledTimes(1);
    expect(setMySuburb).not.toHaveBeenCalled();
  });
});

describe("the suburb in onboarding", () => {
  it("never touches the name", async () => {
    expect((await updateSuburbAction("norwood")).status).toBe("success");
    vi.mocked(setMySuburb).mockRejectedValue(UNLISTED);
    expect(await updateSuburbAction("narnia")).toEqual({ status: "error", message: UNLISTED.message });
    expect(updateLocalName).not.toHaveBeenCalled();
  });
});
