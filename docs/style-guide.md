# Garderobe style guide

Garderobe reads like a well-kept atelier ledger: Karla on cream, hairlines instead of boxes, and garments as the only pictures. This guide says which part to use and why. The living catalogue at `/garderobe-primitives` shows every part in every state, with its props.

This set is the only visual language for signed-in screens. A screen is a template with primitives in its slots, so a screen that needs a new style is a sign that the set needs a new part.

## Where things live

| what | where |
| --- | --- |
| tokens | the `@theme` block in `app/globals.css` |
| primitives | `@/components/garderobe` |
| page templates | `@/components/garderobe/templates` |
| catalogue | `app/(marketing)/garderobe-primitives` |

The older `pw-*` and `gw-*` classes still work for screens that have not moved yet. New work does not use them.

## How to build a new screen

1. **Name the screen's one job.** The primary button says that job, and a screen has only one primary button.
2. **Choose the template** from the table below. The template sets the width, the gutters and the phone layout.
3. **Fill its slots with primitives.** Start with `PageHeader`, then the content, then the actions.
4. **Write the other states.** A list needs an `EmptyState`. Anything fetched needs an `ErrorState`. A private page needs a `SignedOutState`.
5. **Add the route's `loading.tsx`** with `PageSkeleton`, choosing the variant that matches the template. One quiet skeleton replaces the whole page, so no section has its own spinner.
6. **Check the screen** at 360px, 390px and 1440px, then use it with only the keyboard.

```tsx
import { EmptyState, FilterBar, Chip, ListingCard, PageHeader, PillLink } from "@/components/garderobe";
import { CardGrid, ListPage } from "@/components/garderobe/templates";

export default async function MyListingsPage() {
  const listings = await getMyListings();

  return (
    <ListPage
      header={
        <PageHeader
          title="my listings"
          summary={`${listings.length} live now.`}
          actions={<PillLink href="/wardrobe" size="compact">list a piece</PillLink>}
        />
      }
      filters={
        <FilterBar label="filter listings" result={`showing ${listings.length}`}>
          <Chip href="?status=live" pressed>live</Chip>
          <Chip href="?status=sold">sold</Chip>
        </FilterBar>
      }
    >
      {listings.length === 0 ? (
        <EmptyState title="nothing listed yet" description="Choose a piece you no longer wear." />
      ) : (
        <CardGrid>
          {listings.map((listing) => (
            <ListingCard key={listing.id} {...listing} />
          ))}
        </CardGrid>
      )}
    </ListPage>
  );
}
```

## Page templates

| template | use it for | slots |
| --- | --- | --- |
| `ListPage` | a collection to look through | `header`, `filters`, `notice`, `children`, `footer` |
| `DetailPage` | one piece, look or listing | `back`, `media`, `summary`, `actions`, `children` |
| `SplitView` | a list with the open item beside it, such as threads | `listHeader`, `list`, `detailHeader`, `detail`, `composer` |
| `MapListPage` | pieces near a place | `header`, `filters`, `map`, `mapNote`, `children` |
| `FormPage` | one task with fields | `header`, `children`, `actions`, `error`, `aside` |
| `AuthPage` | signing in, starting a wardrobe, resetting a password | `title`, `description`, `cover`, `children`, `alternate`, `legal` |

- Every template renders `main`. Pass `as="div"` only when a layout already supplies one.
- `SplitView` shows one side at a time on a phone. Set `active` from the route, so that the back button works.
- `MapListPage` takes any map as a slot. On a phone it starts with the list, and it hands `filters` a list or map switch to place beside the result count. The list always holds everything the map shows, because a map cannot be the only way to reach a listing.
- `PageFrame`, `PageSection` and `CardGrid` are the pieces templates are made from. Use them inside a slot.
- A page has one content width, which its headings, copy and blocks all share. Copy is never capped narrower than the heading above it.

## Phone layout

A phone is any width under 768px, which is Tailwind's `md:`.

- `MobileTabBar` holds five places: today, wardrobe, looks, resale and me. `showsTabBar` in `components/nav-items.ts` lists the pages that have it. A page opened from one of those has a `BackLink` instead.
- A bar pinned to the foot of the screen uses the `dock` class, which keeps it above the tab bar and the phone's own home indicator.
- `FilterBar` keeps its chips on one line that scrolls. The `scroll-row` class does the same for any other row of chips.
- A chip that opens a list opens it in a `BottomSheet`, because a menu under a scrolling row would be cut off.
- Everything a finger presses is at least 44px high, and a form field's text is at least 16px so that an iPhone does not zoom in.

## Primitives

### Actions

| part | use it when | use something else when |
| --- | --- | --- |
| `PillButton` | a press does something | the press goes to a page: `PillLink` |
| `TextLink` | the quiet third choice, such as skipping | it is the main action |
| `Chip` | a filter or small choice can be pressed | it cannot be pressed: `Tag` |
| `SegmentedChips` | one answer from two to five short words | each answer needs a sentence: `RadioCard` |
| `Toggle` | a setting takes effect at once | the form has a save button |

- `primary` is oxblood, once per screen. `secondary` is outlined. `neutral` is ink, for a strong action that is not the main one. `on-blush` sits on a highlight.
- Buttons are 52px high. `size="compact"` is 44px, for modals, cards and page headers.
- A button that is working takes `pending` and `pendingLabel`. It keeps its width and focus, and it ignores further presses. Do not use `disabled` for this, because a disabled button drops the keyboard focus.

### Forms

`Field`, `TextArea`, `Select` and `MoneyField` share `label`, `hint`, `error` and `optional`. The label is always visible, because a placeholder disappears as soon as someone types.

- Mark the optional fields, not the required ones.
- `MoneyField` works in whole cents. An empty field means no price, which is never the same as A$0.
- `RadioCardGroup` holds two to four `RadioCard`s that each need a line of explanation.
- `FormPage` shows an error about the whole form. An error about one field belongs to that field.

### Modals

| part | use it for |
| --- | --- |
| `Dialog` | one question with at most two answers |
| `BottomSheet` | a few actions on one object, using `SheetAction` |
| `SidePanel` | a form or detail while the page stays in view, which becomes a sheet on a phone |
| `PillToast` | the result of an action, with one undo at most |

All of them share `ModalBase`, which traps focus, closes on Escape, returns focus and stops the page scrolling. The scrim is ink at .55, which replaces the .45 in `docs/design/design_handoff_garderobe/MODALS.md`.

- Never open a dialog to report success. Call `showAppToast` instead.
- In a destructive dialog, the button names the act: "take it down", not "OK".
- `dismissible={false}` is only for a decision that must be answered.
- A page that someone might link to or return to is a route, not a modal.

### Content

- **`CutoutTile`** shows a garment on paper. Use `lifted` for one featured piece per page. Without a photo it shows a striped ground.
- **`HairlineListRow`** is the standard list, with `leading`, `title`, `meta` and `trailing`.
- **`StatBlock`** sets a number large, because numerals carry the page. `StatGroup` holds two to four of them.
- **`Tag`** states a fact. The `question` tone has a dashed edge and marks a guess that the owner should check.
- **`PageHeader`** opens every page, and its summary gives facts rather than a slogan.
- **`FilterBar`** holds chips and the number of results.

### Resale

- **`ListingCard`** is one link. Distance is measured between suburbs, so it always says "about".
- **`PriceGuide`** says how many prices the range rests on. It also says whether they are sales or asking prices. With too few, it shows no range.
- **`PriceGuide audience="buyer"`** hides what the seller paid. Treat that as a second safeguard: the server must not send the figure to a buyer.
- **`OfferCard`** and **`HandoverCard`** show a button only for the handlers you pass. They display a decision, while the server makes it. Pass `alreadyReserved` to `HandoverCard` when the piece is already held for this buyer, and `onChangeTime` to offer another time. A change to an agreed plan is a second card with `suggestedChange`, placed under the plan that stands, which takes `quiet` while the change needs an answer.
- **`MessageBubble`** covers sent, sending and failed messages. A failed message always offers another try.

Garderobe never takes payment. Copy beside a price says that people pay each other in person.

### States

- **`EmptyState`** names the next step.
- **`ErrorState`** says what is safe and what to do. It never shows a raw error, and `reference` carries the code for support.
- **`SignedOutState`** takes `next`, so that signing in returns to the page someone asked for.

## Tokens

### Colour

| class name | hex | use |
| --- | --- | --- |
| `cream` | `#faf7f2` | the page |
| `paper` | `#f2ece3` | behind a cut-out |
| `paper-warm` | `#f3eee6` | a bar that stays in view |
| `ink` | `#1e1a17` | headings and primary text |
| `slate` | `#6b6459` | body copy |
| `ink-meta` | `#71685f` | small text |
| `oxblood` | `#6d2a24` | the main action, links and danger |
| `oxblood-dark` | `#43170f` | hover on oxblood |
| `blush` | `#f2d6cb` | one highlight per screen |
| `blush-ink`, `blush-mid` | `#4a1f16`, `#6d3a2c` | text on blush |
| `sage` | `#4f6350` | a good result only |
| `stone` | `#8b8177` | decoration, never text |
| `line`, `line-section` | ink at .11 and .14 | rules inside lists and between sections |
| `line-control` | ink at .55 | the edge of anything pressed or typed in |

`text-meta` is a size and `text-ink-meta` is a colour. Tailwind reads both from `text-*`, so the colour carries the longer name.

There are no gradients. Violet, electric purple and neon colours are retired.

### Type

Karla carries everything, and the app has no serif. IBM Plex Mono is only for URLs and specification values.

| class | size and line | use |
| --- | --- | --- |
| `text-display` | 46/48, light | a page title on a desktop |
| `text-title` | 34/36, light | a page title on a phone |
| `text-section` | 26/29, light | a section |
| `text-statement` | 21/26, light | a dialog title |
| `text-item` | 15/19 | the name of a piece |
| `text-body` | 14/21 | copy |
| `text-meta` | 12/17 | supporting facts, and the smallest reading size |
| `label-caps` | 10.5/12, semi-bold | button labels only |
| `text-numeral-sm`, `-md`, `-lg` | 26, 40, 64 | prices, counts and times |

Uppercase belongs to buttons. A small uppercase line above a heading is not part of this language.

### Space, shape and motion

- Space: `s4`, `s8`, `s14`, `s20`, `s32`, `s46` and `s64`, as in `p-s14` or `gap-s20`.
- Radius: `rounded-tile` 3px, `rounded-control` 5px, `rounded-modal` 14px, `rounded-sheet` 20px and `rounded-pill`.
- Width: `max-w-reading` 44rem and `max-w-wide` 75rem.
- Shadow: `drop-shadow-lifted` under a featured cut-out, and `shadow-panel-edge` beside a side panel. Nothing else has a shadow.
- Motion: `press`, `slide-panel`, `animate-pop`, `animate-grow`, `animate-dot` and `animate-spin-ring`. The ring is for photos being processed, never for a page loading. All motion stops when the device asks for less.

When a section needs separating, try space first, then a hairline, then a heading. A box is the last choice.

## Copy

- Titles, names and labels are lowercase. Body copy is in sentences, with capitals and full stops.
- Use Australian English and the words a person would say: piece, worn, handover, suburb.
- A button says what happens: "list it locally", not "submit". Its toast uses the same words.
- An error says what is wrong and how to fix it, without blame.
- Say how sure you are. "About 3 km" and "based on 8 asking prices, not sales" are honest, while a bare figure is not.
- Never mention databases, tokens or services to a customer.
- Prices read as A$95, or A$95.50 when there are cents. Use `formatAud`. Meeting times come from `formatMeetingTime`, in the time zone of the meeting place.
- Do not join clauses with a dash.

## Accessibility

- Text has a contrast of at least 4.5 to 1. Control edges have at least 3 to 1. `ink-meta` passes on cream and paper but not on blush, where `blush-mid` takes its place.
- Everything interactive shows the 2px oxblood focus ring. Never remove an outline without putting a visible one back. On ink, set `--focus-ring` to blush.
- Targets are 44px where there is room, and never below 24px. Chips grow to 44px on a touch screen.
- Every control has a visible label. An icon button has a spoken one.
- Colour never carries a meaning alone. A sold piece says "sold".
- A page has one `h1`, and headings do not skip a level. Set `as` on a card or state to fit.
- A cut-out's `alt` describes the piece. When its name is printed beside it, `alt=""` avoids saying it twice.
- Everything works from the keyboard, including the results on a map.

## The public cover

The signed-out `/` route is a print cover, not the ledger, so it is the only place with other type. It uses Bodoni Moda and Abril Fatface with its own tokens: `--cover-blue`, `--cover-sage`, `--green-head`, `--green-body` and `--orange`. Those tokens never appear on a signed-in screen.

## Changing the set

1. Change the token or primitive, never a copy of it on one page.
2. Show the new state in the catalogue, with content that is clearly an example.
3. Test the behaviour in `components/garderobe/__tests__`.
4. Update this guide in the same change.

The original handoff in `docs/design/design_handoff_garderobe` explains where the language came from. Where the two differ, this guide and the catalogue are current.
