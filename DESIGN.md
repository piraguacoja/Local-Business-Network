# LocalNFC — Design System: "Stamp Card"

> This document replaces the previous Apple-derived direction (Action Blue `#0066cc`,
> SF Pro, 56px heroes, alternating full-bleed dark/light marketing tiles). That
> direction is now the **anti-reference**: it dressed a working tool as a product
> launch page. Nothing in it should be reintroduced.

---

## 1. What this product is

A person standing at a counter, phone in one hand, coffee in the other, taps a card
and wants one thing confirmed: *the stamp landed*. A shop owner opens the admin panel
between customers to publish an offer before the lunch rush.

This is **Operate mode**. The interface is a tool in use, not a page being read.
That single decision drives everything below:

- Content is **left-aligned and contained** (`max-w-[1120px]`), never centred prose in a full-bleed band.
- Density over drama: `28–34px` page titles, not `56px` heroes.
- One primary action per surface, always reachable.
- Chrome recedes. The **stamp card is the only thing allowed to be loud.**

## 2. The anchor object

The product replaces a **paper loyalty card that takes one ink stamp per visit**.
So the interface draws that card literally: a header, a perforation, a grid of wells,
and amber ink filling them one visit at a time.

`components/app/stamp-card.tsx` is the signature component. It is the hero on the
home page, the company page, the NFC landing, and the profile. It replaced an
abstract SVG progress ring that said nothing about what the product does.

## 3. Colour

All colour lives in `src/index.css` as HSL triplets consumed through
`hsl(var(--token))` inside `@theme inline` — the contract shadcn/ui components rely on.
**There are zero hex literals in application code.** Re-skinning the whole app is a
token swap.

| Role | Light | Note |
|---|---|---|
| `--background` | `#F4F3EE` | Warm paper, not white. The counter-top. |
| `--surface` | `#FFFFFF` | Card stock. |
| `--surface-2` | `#FAF9F5` | Recessed wells, form grounds. |
| `--foreground` | `#14231C` | A green-black ink, not pure black. |
| `--muted-foreground` | `#5C6E65` | **4.88:1** on paper, **5.42:1** on white. |
| `--primary` | `#0F5132` | Bottle green — enamel high-street signage. **9.36:1** with white. |
| `--accent` | `#9A5609` | Amber text weight. **5.66:1** on white. |
| `--accent-fill` | `#E9A13B` | **The stamp ink.** |

### The one rule that matters

**Amber (`--accent-fill`) means earned value and nothing else.** Stamps, stamp
counts, reward-ready states. It is never used for chrome, urgency, focus, links, or
decoration — an expiring-offer chip is deliberately neutral. When amber appears, the
person has gained something.

Green carries navigation, primary actions, and focus. Everything else is paper and ink.

Dark mode inverts the ground and lightens green to `#58B183`, flipping button text to
ink for **7.05:1**. Every pair above was computed before use, not eyeballed.

## 4. Type

| | Face | Use |
|---|---|---|
| Display | **Bricolage Grotesque** (variable optical size) | `h1`–`h3`, stat figures, the wordmark |
| Text | **Instrument Sans** | Everything else |

Scale: `34/28` page title · `19` section · `16/15` card title · `15` body ·
`13` meta · `11` uppercase eyebrow at `0.12em`.

`h1–h3` get `text-wrap: balance`; paragraphs get `text-wrap: pretty`; numeric
sequences get `.tnum`. Measure is capped at `52–60ch`.

## 5. Geometry

- Radius **10px** (`--radius`), 6px small, 14px large. The old system pilled
  everything at 18px, which read as consumer-marketing.
- Shadows are structural, not atmospheric: `--shadow-card` for resting surfaces,
  `--shadow-raised` for modals.
- Rules (`--rule`) separate; whitespace groups. No decorative dividers.

## 6. Navigation

- **Desktop**: 56px sticky bar — wordmark, Home / Explore / My cards, admin, identity.
  Active state is a soft green pill, plus `aria-current="page"`.
- **Phone**: the same bar keeps brand and identity, and a **bottom tab bar** puts the
  three destinations in thumb reach. This app is used standing up.
- A **skip link** precedes the bar and targets `<main id="main">`.

## 7. Interaction contract

- Minimum target **44×44** for icon-only controls; nothing below 24×24 anywhere.
- One focus treatment app-wide: `2px solid hsl(var(--ring))` at `2px` offset. Never
  `outline: none` with a border tint standing in for it.
- `--elevate-1` / `--elevate-2` are **defined** — hover and press are visible again.
- Every animation runs under `<MotionConfig reducedMotion="user">`.
- **Destructive actions confirm.** Reset & seed and offer deletion both open an
  `AlertDialog` naming exactly what is lost.
- **The interface never navigates away silently.** The NFC page auto-advances only on
  success, shows the countdown, and offers "stay here instead". Guest and not-found
  states wait for the person.
- **Errors surface.** A rejected admin secret returns to the prompt with a stated
  reason, not an empty list.
- Every form control has a `<label htmlFor>`. Every icon-only control has an
  accessible name.

## 8. Where things live

```
src/components/app/kit.tsx           Button/buttonClass, Panel, PageHeader,
                                     SectionHeading, EmptyState, Chip, BizMark,
                                     Field, TextField, inputClass
src/components/app/stamp-card.tsx    StampCard, StampStrip, tierFor  ← the signature
src/components/app/business-card.tsx BusinessCard, OfferCard
src/components/layout/               navbar, tab-bar, footer
src/components/ui/                   vendored shadcn primitives (unmodified)
src/index.css                        the entire token layer
```

New surfaces compose from `kit.tsx`. If a page needs a colour, it needs a token.
