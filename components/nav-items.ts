import type { SidebarCounts } from "@/lib/domain/sidebar/service";

export type NavItem = { label: string; href: string; countKey?: keyof SidebarCounts };

export const TODAY: NavItem = { label: "today", href: "/today" };
export const WARDROBE: NavItem = { label: "wardrobe", href: "/wardrobe", countKey: "wardrobe" };
export const LOOKS: NavItem = { label: "looks", href: "/outfits", countKey: "looks" };
export const RESALE: NavItem = { label: "resale", href: "/local/nearby" };
export const HANDOVERS: NavItem = { label: "handovers", href: "/local/threads", countKey: "handovers" };

/** The places that have no tab of their own on a phone. */
export const MORE_ITEMS: NavItem[] = [
  { label: "calendar", href: "/calendar" },
  { label: "trends", href: "/trends" },
  { label: "wishlist", href: "/wishlist", countKey: "wishlist" },
  { label: "let go", href: "/wardrobe/let-go", countKey: "letGo" }
];

const within = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function isActiveItem(pathname: string, { href }: NavItem): boolean {
  if (href === WARDROBE.href) return within(pathname, href) && !within(pathname, "/wardrobe/let-go");
  if (href === LOOKS.href) return within(pathname, href) || within(pathname, "/lookbook");
  if (href === RESALE.href) return within(pathname, "/local") && !within(pathname, HANDOVERS.href);
  return within(pathname, href);
}

/**
 * The pages a phone moves between with the tab bar. A page opened from one of
 * them has its own way back, and usually its own buttons at the foot of the screen.
 */
const TAB_BAR_PAGES = new Set([
  "/today",
  "/wardrobe",
  "/wardrobe/outfits",
  "/wardrobe/avatar",
  "/wardrobe/archived",
  "/wardrobe/let-go",
  "/outfits",
  "/lookbook",
  "/calendar",
  "/trends",
  "/trends/search",
  "/wishlist",
  "/local/nearby",
  "/local/threads",
  "/local/mine",
  "/style-rules",
  "/account",
  "/admin/entitlements",
  "/admin/reports"
]);

export const showsTabBar = (pathname: string) => TAB_BAR_PAGES.has(pathname);
