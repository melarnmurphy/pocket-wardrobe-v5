import { listBlocks } from "@/lib/backend";
import { BlockedPeopleList } from "./blocked-people-list";

/** The people this account has blocked. When they cannot be loaded, the rest of the page is unaffected. */
export async function BlockedPeople() {
  // The backend client has already logged the reason.
  const people = await listBlocks().catch(() => null);
  return <BlockedPeopleList people={people} />;
}
