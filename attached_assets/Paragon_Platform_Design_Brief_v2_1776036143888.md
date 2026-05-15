# Paragon Benefits Analysis Platform — Plan Analysis Output
## Design Brief for Replit · Version 2.0

---

## Overview

This brief covers the full design and component specifications for the Plan Analysis output — both the in-app screen UI and the PDF export. Every decision here is final. Do not substitute colors, fonts, or layout patterns. Ask for clarification before deviating.

---

## Design Direction: Navy Anchor

The aesthetic is financial services, not SaaS. Think Goldman Sachs pitch deck, not Gusto. The output should look like it was produced by a serious firm, not exported from a benefits portal. This is intentional and is a brand differentiator — every competing tool uses blue-and-white. We do not.

---

## Color System

```
Navy (primary header, section tabs)  #0b1c2e
Blue accent (badges, links, CTAs)    #016BFF
Blue dark (hover states)             #0132DD

Current column tint                  #f0f6ff
Alt 1 column tint                    #f0fff8
Alt 2 column tint                    #fef9f0
Alt 3 column tint                    #fff0f0

Section header bg                    #eef2f7
Section header text                  #4a5568
Page bg / card surface               #ffffff
Secondary surface                    #f7f8fa

Savings / negative delta             #0a6e3a  (text)
Increase / positive delta            #b91c1c  (text)
Flat / zero delta                    #94a3b8  (text)
Best value accent border             #059669  (2px left border)

Annotation bar bg                    #fffbea
Annotation bar border                #d97706
Annotation bar text                  #92400e

Footer / meta text (dark bg)         #94afc7
Footer / meta text (light bg)        #94a3b8
```

---

## Typography

DM Sans is the only font used in this product. DM Serif Display has been removed entirely — it does not appear anywhere in the PDF or screen UI.

```
Load from Google Fonts:
https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&display=swap
```

**Size scale — PDF and screen:**
```
Page header title          16px, DM Sans 500, #ffffff
Meta line (header)         11px, DM Sans 400, #94afc7
Section badge              10px, DM Sans 500, uppercase, letter-spacing 0.04em
Section divider label      10px, DM Sans 500, uppercase, letter-spacing 0.07em
Table data                 12px, DM Sans 400
Table label column         12px, DM Sans 400, color #4a5568
Sub-labels (enrollment)    10px, DM Sans 400, color #94a3b8
Metric card label          10px, DM Sans 400, uppercase, letter-spacing 0.06em
Metric card value          18px, DM Sans 500
Delta rows                 12px, DM Sans 400
Footer                     10px, DM Sans 400
Annotation label           9px, DM Sans 500, uppercase, letter-spacing 0.06em
Annotation text            11px, DM Sans 400
```

Two weights only: 400 and 500. Never use 600, 700, or bold.

---

## Screen UI — In-App Layout

### Topbar
- Background: `#0b1c2e`
- Left: back arrow + "Cases" in `#94afc7` / separator / page title `[Client] — Ancillary Matrix` in white 16px DM Sans 500 / meta line: `Eff. MM/DD/YYYY · Broker / Brokerage · Prepared by [Analyst Name]` in `#94afc7` 11px
- Right: Export Excel (ghost) · Export PDF (ghost) · Push to Sold (`#059669` bg, white)
- Ghost buttons: transparent bg, `0.5px solid #3a5070` border, `#94afc7` text, 11px

### Upload & Controls Bar
Single row directly below topbar. White bg, `0.5px solid #e2e8f0` border-bottom.

- Left: upload icon + "Upload benefits quote" (12px 500) + subtitle (11px `#94a3b8`) + "Choose file" (`#016BFF` bg, white, 11px)
- Right: alternatives count control (− / N alternatives / +) + ER Contributions toggle
- When ALL columns are empty: show full upload card UI
- When any column has data: collapse to this slim bar only. Do not show the full upload card.

### Annual Premium Hero Block
White bg, `0.5px solid #e2e8f0` border-bottom. Below upload bar, above coverage tabs.

Grid: `140px label + repeat(N, 1fr) data columns`

- Label cell: "Annual premium" 10px uppercase `#94a3b8`
- Each carrier column: carrier name (12px 500) + plan type badge (9px `#f1f5f9` bg) + annual total (20px 500) + delta line (11px colored)
- In-force column: show `$X,XXX / mo` in `#94a3b8` instead of delta
- Best value column: `border-left: 2px solid #059669`, `#f0fff8` bg, green "Best value" badge

### Coverage Line Tabs
White bg, `0.5px solid #e2e8f0` border-bottom. Active: `#016BFF` text + 2px solid bottom border. Inactive: `#64748b`. 12px 500. `+` at end to add a line.

### Column Header Row
Per coverage line: carrier logo (28px max height) + plan type sub-label + column tag. Populated columns show ✎ and ✕ icons. Empty columns show "Upload & Parse" button centered. Never show Upload & Parse on a populated column.

---

## PDF Output Structure

Every page: Header → Body → Footer

### Header (all pages)
- Background: `#0b1c2e`
- Left: `[Client Name] — Ancillary Benefits Analysis` (16px DM Sans 500, white) / meta: `Effective MM/DD/YYYY · Broker / Brokerage · Prepared by [Analyst Name]` (11px `#94afc7`)
- Right: section badge — `#016BFF` bg, white, 4px radius, 10px DM Sans 500 uppercase
- Padding: 14px 20px
- Required: `print-color-adjust: exact` and `-webkit-print-color-adjust: exact`

### Footer (all pages)
- Border-top: `0.5px solid #e2e8f0`
- Left: `Paragon Partners · 8501 N Scottsdale Rd, Suite 200, Scottsdale AZ · paragonpartners.cc`
- Right: `Page X of Y · Confidential`
- 10px DM Sans 400, `#94a3b8`, padding 10px 20px

---

## Page 1: Financial Summary

### Metric Cards Row
4-column grid below header, above summary table. Row bg `#f7f8fa`, border-bottom `0.5px solid #e2e8f0`, padding 16px 20px.

Each card: white bg, `0.5px solid #d1dae6` border, 6px radius, padding 10px 12px.

| Position | Label | Source | Color |
|---|---|---|---|
| 1 | Current annual | Sum of in-force | Default |
| 2 | Best alternative | Lowest proposed + carrier name + % | `#0a6e3a` |
| 3 | Potential savings | Current minus best alt | `#0a6e3a` |
| 4 | Renewal vs. current | Delta or `$0 / No change` | Gray if zero |

Card label: 10px uppercase `#94a3b8`. Value: 18px 500. Subline: 10px same color.

### Summary Table
Section tab: `#0b1c2e` bg, white text, 11px uppercase: `ANNUAL PREMIUM BY COVERAGE LINE`

Column header row: 180px empty label cell + N tinted data columns with colored labels. Best-value column gets inline "Best value" badge.

Data rows: one per coverage line. Current tinted `#f7faff`. Age banded: `#94a3b8` 11px. Savings: `#0a6e3a` 500. Increases: `#b91c1c` 500.

Totals row: `border-top: 1.5px solid #0b1c2e`, 14px values, delta % second line 10px. Best-value: `border-left: 2px solid #059669`, bg `#f0fff8`.

### AI Annotation Bar
```
background:    #fffbea
border-left:   3px solid #d97706
border-radius: 0 4px 4px 0
padding:       8px 14px
margin:        10px 20px
```
Label: `AI INSIGHT` — 9px DM Sans 500 uppercase `#b45309`
Body: 11px DM Sans 400 `#92400e`

Required on every render. Never blank. Auto-generated from data. This is a platform differentiator — do not make optional.

---

## Pages 2–N: Line-Level Detail Pages

One page per coverage line.

### Carrier Header Row
180px label column + N carrier columns. Each contains: logo (28px max height container) + plan type badge + column designation. Column tints applied as bg throughout entire page — top to bottom, every row.

### Section Dividers
```
background:     #eef2f7
padding:        5px 20px
font-size:      10px
font-weight:    500
text-transform: uppercase
letter-spacing: 0.07em
color:          #4a5568
border-top:     0.5px solid #d1dae6
border-bottom:  0.5px solid #d1dae6
```
Four sections per page: CARRIER INFO · PLAN DESIGN · ENROLLMENT & RATES · PREMIUM SUMMARY

### Data Rows (Carrier Info and Plan Design)
- Border-bottom: `0.5px solid #f0f0f0`
- Label cell: 180px, 12px, `#4a5568`, `0.5px solid #eaecf0` right border
- Value cells: 12px, centered
- Current column: `#f7faff` bg
- Positive differentiators (Yes, included): `#0a6e3a` 500
- Missing / N/A: `—` in `#c0c0c0`
- Provider search: `↗ Directory` in `#016BFF` 11px
- Coinsurance: always percentage format (60%, 100%) — never decimal (0.60, 1.00)

---

## Enrollment & Rates Section — Critical Structure

This section has a specific layout that must be followed exactly. Do not split tiers into multiple rows.

### Column Grid

The current/in-force column is wider because it holds three sub-columns of data.

```
grid-template-columns: 180px 2fr 1fr 1fr 1fr
```
Adjust the number of 1fr columns to match the number of alternatives. The 2fr is always the current carrier column.

### Sub-Column Header Row

Render immediately below the ENROLLMENT & RATES section divider:

```
[blank 180px] | Enrollment  Curr Rate  Ren Rate | Rate | Rate | Rate
```

- Sub-labels: 9px DM Sans 400 uppercase `#94a3b8`
- Current carrier: three sub-columns (Enrollment · Current Rate · Renewal Rate)
- Each alternative: one sub-column (Rate)
- Row bg: `#f7f8fa`

### Tier Data Rows

One row per tier. No exceptions. Never separate Lives, Current Rate, and Renewal Rate into individual rows.

```
Tier              | Lives  Curr $   Ren $  | Alt 1 $ | Alt 2 $ | Alt 3 $
Single            |  110   $32.00  $32.00  |   $44   |   $40   |   $46
EE + Spouse       |    3   $65.00  $65.00  |   $89   |   $80   |   $93
EE + Child(ren)   |    2   $76.00  $76.00  |  $101   |  $112   |  $109
Family            |   16  $117.00 $117.00  |  $156   |  $150   |  $169
```

- Tier label: 12px `#4a5568`
- Lives count: 12px `#94a3b8` (muted)
- Current Rate and Renewal Rate: 12px default text
- Alternative rates: 12px centered
- If renewal = current: still show it, do not suppress
- If no renewal rate for an alternative: `—` in `#c0c0c0`

---

## Premium Summary Block — Exact Row Order

Dark bar: `#0b1c2e` bg, `#94afc7` text, 10px uppercase: `PREMIUM SUMMARY`

Rows in this exact order:

```
Row                      Current col    Alt cols
Current Monthly Premium  $X,XXX.XX      —
Renewal Monthly Premium  $X,XXX.XX      —
Proposed Monthly Premium —              $X,XXX.XX each
Current Annual Premium   $XX,XXX        —
Renewal Annual Premium   $XX,XXX        —
Proposed Annual Premium  —              $XX,XXX each
```

Delta rows below (border-top: `1.5px solid #0b1c2e`):

```
% Difference to Current   —      -10.7%    -3.4%    0.0%
$ Difference to Current   —     -$3,539  -$1,118     $0
% Difference to Renewal   —      -15.0%    -8.0%   -4.8%
$ Difference to Renewal   —     -$5,193  -$2,772  -$1,653
```

Delta color rules:
- Savings vs. current: `#0a6e3a`
- Increase vs. current: `#b91c1c`
- Zero / flat (under 0.5%): `#94a3b8` — display as `$0 / No change`
- Never show `+$0` or `+0.0%`

Best-value column throughout: `border-left: 2px solid #059669`, bg `#f0fff8`.

---

## Column Layout Rules

```
Label column:            180px fixed
Current carrier column:  2fr
Each alternative:        1fr

4 alternatives:  grid-template-columns: 180px 2fr 1fr 1fr 1fr
3 alternatives:  grid-template-columns: 180px 2fr 1fr 1fr
2 alternatives:  grid-template-columns: 180px 2fr 1fr
```

All table cells must use:
```css
table-layout: fixed;
word-wrap: break-word;
overflow-wrap: break-word;
white-space: normal;
```

Nothing expands beyond its defined column width. Content wraps within the cell.

Empty column suppression: if an alternative has no data, do not render that column. Grid collapses.

---

## Carrier Logo Handling

- `<img>` tag, transparent PNG, max height 28px, auto width, vertically centered in 28px container
- Never stretch or distort
- Fallback text: 13px DM Sans 500, brand color below

```
Unum              #0b1c2e
Guardian          #007a5e
BCBS Arizona      #005eb8
Principal         #c8102e
Equitable         #003366
Mutual of Omaha   #005a8b
Lincoln Financial #c8102e
MetLife           #0b1c2e
Pacific Life      #005eb8
Standard          #cc0000
VSP               #005eb8
```

---

## PDF Export Requirements

- `print-color-adjust: exact` + `-webkit-print-color-adjust: exact` on all elements
- Page break between each coverage line
- No orphaned section dividers — a divider cannot be the last element on a page
- Footer on every page
- Metric card row: Page 1 only
- `table-layout: fixed` on all tables — no auto column expansion
- Test PDF export before marking complete — verify column widths hold and no content bleeds past page margin

---

## Behavior Rules

1. Best-value column auto-detected — lowest total proposed annual cost. Never require manual flagging.
2. AI annotation always generated — never blank. Required on every page.
3. Age banded cells — `#94a3b8` 11px styled text. Do not sum into totals.
4. Percentage formatting — always show sign: `+12.2%` / `-33.9%`. Never bare numbers.
5. Zero delta — display as `$0 / No change`. Never `+$0` or `+0.0%`.
6. Coinsurance values — always percentage (60%, 100%). Never decimal (0.60, 1.00).
7. Analyst name — pulled from logged-in user. Format: `Prepared by [First Last]`. Never hardcode.
8. Paragon attribution — footer only, every page. Not optional, not toggleable.
9. Upload & Parse — only on empty columns. Never on populated columns.
10. Enrollment rows — one row per tier. Never split Lives, Current Rate, and Renewal Rate into separate rows.

---

## What This Is Not

Do not use Inter, Roboto, system-ui, or DM Serif Display. Do not use card shadows, gradient backgrounds, or purple. Do not render enrollment data as separate rows per data point. Do not show Upload & Parse on populated columns. The output should look like a document produced by a serious financial firm, not a software product.

---

*Brief version 2.0 — Paragon Partners internal use*
