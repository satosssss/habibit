---
name: Habibit
description: "A calm, tactile habit tracker: flat white cards on a lavender canvas, and pink pill buttons that press down."
colors:
  canvas-lavender: "#F7F4FC"
  surface-white: "#FFFFFF"
  plum-ink: "#2E224A"
  slate-muted: "#6E6585"
  lavender-tint: "#EDE7FB"
  periwinkle-line: "#E0D7F5"
  bubblegum-pink: "#FF6B9E"
  orchid-purple: "#7C5CFA"
  deep-purple-ink: "#532C9E"
  blush: "#FFE4EE"
  cream: "#FFF3D9"
  amber-flame: "#FFA94D"
  brick-red: "#C4161C"
typography:
  page-title:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.56
    letterSpacing: "-0.02em"
  card-title:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 800
    lineHeight: 1.5
    letterSpacing: "-0.01em"
  big-number:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1.11
    fontFeature: "\"tnum\""
  body:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-small:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "0.1em"
  nav-label:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.bubblegum-pink}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    padding: "0.7rem 1.5rem"
  button-secondary:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    padding: "0.7rem 1.5rem"
  chip:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.bubblegum-pink}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  card:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  input:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    padding: "0.7rem 1.25rem"
  nav-pill:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    height: "64px"
  nav-tab-active:
    backgroundColor: "{colors.bubblegum-pink}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.pill}"
    height: "48px"
---

# Design System: Habibit

## Overview
**Creative North Star: "The Friendly Sticker Sheet"**

A pale lavender sheet with flat white cards laid on it, and pink pill buttons you can really press: they sink into their own shadow. It is friendly and a little playful, but the mood is calm. Nothing blinks, nothing scolds, and a missed day looks the same as any other day.

The person using it may well be tired or irritated, especially on the cycle side. So every screen asks for as little as possible: one clear action, large targets, plain words, and an Undo for every slip.

Owner direction, not yet applied: the design should be soft. Today the outlines are crisp (2px plum) and the button shadow is hard (4px, no blur). Softening those edges is the next design step; this file records the system as it is now.

**Key Characteristics:**
- Flat white cards on a pale lavender canvas, with a soft low shadow.
- Pill-shaped buttons and chips with a 2px outline; primary buttons sink when pressed.
- One action colour (pink) with plum text, so contrast always holds.
- Purple is for focus and brand, never for body text on small sizes.
- A shape or word always travels with a colour, so state is never colour alone.
- Calm, warm, plain language; reversible actions use Undo instead of confirmation dialogs.

## Colors
A lavender and plum base with one bright pink action colour. Purple marks focus and brand. Blush and cream are soft fills, and amber is decoration only.

### Primary
- **Bubblegum Pink** (#FF6B9E): The one action colour: primary buttons, selected chips, the active tab, the add button, period days.

### Secondary
- **Orchid Purple** (#7C5CFA): Focus ring, progress arcs and brand marks.
- **Deep Purple Ink** (#532C9E): Purple text and links on light surfaces, and the dashed expected-period outline.

### Tertiary
- **Blush** (#FFE4EE): Gentle highlight fills: the coach card, predicted periods, completed days.
- **Cream** (#FFF3D9): Soft fill for lower-fertility days.
- **Amber Flame** (#FFA94D): Streak flames and trophies. Decoration only, never text.

### Neutral
- **Canvas Lavender** (#F7F4FC): The page background. A very pale lavender, never pure white.
- **Surface White** (#FFFFFF): Cards, sheets, inputs and the navigation pill.
- **Plum Ink** (#2E224A): All primary text, control outlines and the hard button shadow.
- **Slate Muted** (#6E6585): Secondary text, labels and chip outlines.
- **Lavender Tint** (#EDE7FB): Quiet fills: hover states, skeletons, fertile-window days.
- **Periwinkle Line** (#E0D7F5): Hairline borders on cards. Decorative only.
- **Brick Red** (#C4161C): Errors and destructive actions only. Never used for a missed day or a late period.

### Dark theme
A derived dark palette keeps the same pink action colour: canvas #17111F, text #F4F0FF, cards #221830, purple lifted to #9B82FF. It is pending the owner's confirmation.

### Named Rules
**The One Action Colour Rule.** Pink (#FF6B9E) means "do this" or "this is on": the primary button, the selected chip, the active tab, the add button. It is never decoration, and it always carries plum text, never white (white on pink is 2.7:1).

**The Muted Is Surface Rule.** Lavender tint, periwinkle and the blush and cream fills are surfaces and borders. They are never text colours, and a periwinkle border alone is never the only edge of a control (1.38:1).

## Typography
**Display Font:** Outfit (variable, self-hosted), for headings: rounded and friendly, with tight tracking (-0.02em on page titles, -0.01em on card titles).
**Body Font:** DM Sans (variable, self-hosted), for everything else: a warm, readable sans that holds up at 11px to 16px.

### Hierarchy
- **Page title** (Outfit 800, 18px, line-height 1.56, -0.02em): the one title at the top of a screen.
- **Card title** (Outfit 800, 16px, line-height 1.5, -0.01em): headings inside a card or sheet.
- **Big number** (DM Sans 800, 36px, line-height 1.11, tabular numerals): the amount in the value sheet and the number of days in the period form.
- **Body** (DM Sans 400, 16px, line-height 1.5): reading text. Never below 14px for reading.
- **Body small** (DM Sans 400, 14px, line-height 1.43): supporting lines under a title, helper text, messages.
- **Label** (DM Sans 700, 12px, 0.1em, uppercase): section labels and form group names.
- **Nav label** (DM Sans 600, 11px): the words under the tab icons.

**The Quiet Label Rule.** Every small section label ("Theme", "Period", "Flow") is the same 12px bold uppercase slate label with 0.1em spacing, never restyled per screen.

## Layout
Mobile first. A page gutter of 16px, a single column up to 768px (most screens cap at 768px, the weekly grid at 1024px), cards 12px apart. The spacing scale is 4, 8, 12, 16, 24, 32px.
Navigation changes with width: on a phone, a floating pill of five labelled tabs 12px from the bottom and sides (above the device safe area); from 768px an icon rail 72px wide; from 1280px a labelled sidebar 240px wide. On Home a 56px round add button floats above the pill at the right.
Breakpoints are Tailwind's defaults (640, 768, 1024, 1280px). Layouts are checked down to 320px wide and at 200% text zoom.

## Elevation & Depth
Surfaces are flat and opaque; depth comes from a soft low shadow and a few outlines, not from blur. (The CSS tokens are still named "glass" from an earlier look, but the surfaces are flat white now.)

**Shadow Vocabulary**
- **Card** (`0 4px 16px rgba(46,34,74,.08)`): resting cards and rows. On hover they rise 2px and the shadow deepens to `0 8px 24px rgba(46,34,74,.12)`.
- **Button** (`0 4px 0 #2E224A`): the hard offset shadow under pill buttons. It deepens to 5px on hover and collapses to 1px when pressed.
- **Dark theme** (`0 4px 16px rgba(0,0,0,.35)`): the same shapes with a heavier shadow.

Sheets sit on a 50% black scrim with an 8px blur and take a 2px plum outline. Behind everything, three large blurred blobs (lavender, blush, cream) at 35% opacity drift slowly; they stop under reduced motion.

**The Press Rule.** A primary or secondary button rests on a 4px hard shadow and sinks 3px, shadow collapsing to 1px, when pressed. Icon buttons keep their own height so they stay round.

**The Pill Rule.** Anything you tap is a pill or a circle. Cards and sheets are the only rounded rectangles: 20px for cards, 24px for sheets.

## Shapes
Anything you tap is a pill (999px) or a circle: buttons, chips, inputs, the nav pill, the cycle calendar days (44px circles). Cards and rows are gently rounded rectangles (20px); sheets round their top corners at 24px; small tiles use 12px or 16px. Control outlines are 2px plum; card borders are a 1px periwinkle hairline.

## Components
**Buttons** are friendly stickers you can press. Primary is a pink pill with plum text, a 2px plum outline and a 4px hard shadow (padding 0.7rem 1.5rem, weight 700). Secondary is the same pill in white with weight 600. Hover lifts 1px, press sinks 3px, disabled drops to 50% with no shadow. There is one primary per screen or card.
**Chips** are 44px choice pills with a 2px slate outline. Selected is driven by `aria-pressed`: pink fill, plum text, plum outline. Hand-written selected styles are never added.
**Cards** are white, 20px rounded, with a 1px periwinkle border and the soft card shadow, padded 16 to 20px.
**Inputs** are white pills with a 2px plum outline; on focus the border turns orchid purple with a soft 3px halo.
**Navigation** is the floating five-tab pill: 48px tabs with 11px labels; the active tab is a pink pill.
**Habit row** (signature): a rounded card with a progress ring around the habit icon, the name on up to two lines, the streak under it, and exactly one action on the right (a check, a +1, or Play). Nothing overlays a control.
**Undo pill** (signature): an inverse (plum) pill at the bottom with a pink Undo button, announced politely and lasting six seconds.
**Cycle day** (signature): a 44px circle. Period days are solid pink with a droplet; a dashed deep-purple circle means a period is predicted or was expected there; fertile and lower-fertility days use lavender and cream fills with their own shape.

## Do's and Don'ts
### Do:
- **Do** keep text plum (#2E224A) on white or lavender: 14.5:1 and 13.4:1.
- **Do** keep every tap target at least 44px tall and wide, with 8px between neighbours.
- **Do** pair every colour state with a shape or a word: a completed habit gets a check, a period day gets a droplet, an estimate says "estimate".
- **Do** give every control a visible 3px orchid-purple focus ring with a 2px offset, in light and dark.
- **Do** use the CSS variables in `globals.css`; never write a raw hex in a component.
- **Do** respect reduced motion: collapse durations to near zero and stop the drifting background blobs.
- **Do** use Undo after reversible changes, and a confirmation only for deleting or erasing.
- **Do** keep one primary button on a screen or card.

### Don't:
- **Don't** put white text on pink, or small white text on purple (4.4:1 fails).
- **Don't** use amber (#FFA94D) as text or as the only signal (1.9:1 on white).
- **Don't** use red for a missed day, a late period or a low mood; red is for errors and destructive actions only.
- **Don't** call any day "safe"; fertile and lower-fertility days are always labelled estimates.
- **Don't** add a second stepper or a badge over a habit row control, or a third control without a design change first.
- **Don't** set a `min-height` on `.btn-primary` or `.btn-glass`; icon buttons sized `h-10 w-10` must stay round.
- **Don't** copy colours, fonts or features from Grit or Habitz; they were references for ideas only.
