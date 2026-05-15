# Paragon Benefits Analysis Platform — Plan Analysis Output
## Design Brief for Replit Implementation

---

## Overview

This brief covers the visual design and component specifications for the **Plan Analysis PDF/export output** — specifically the Ancillary Matrix view. Every decision here is final. Do not substitute colors, fonts, or layout patterns. Ask for clarification before deviating.

---

## Design Direction: Navy Anchor

The aesthetic is **financial services, not SaaS**. Think Goldman Sachs pitch deck, not Gusto. The output should look like it was produced by a serious firm, not exported from a benefits portal. This is intentional and is a brand differentiator — every competing tool uses blue-and-white. We do not.

---

## Color System

```
Navy (primary header, section tabs)  #0b1c2e
Blue accent (badges, links, CTAs)    #016BFF
Blue dark (hover states)             #0132DD

Current column tint                  #f0f6ff
Alt 1 column tint (green)            #f0fff8
Alt 2 column tint (amber)            #fef9f0
Alt 3 column tint (red/best value)   #fff0f0

Section header bg                    #eef2f7
Section header text                  #4a5568
Page bg / card surface               #ffffff
Secondary surface                    #f7f8fa

Savings / positive delta             #0a6e3a  (text)
Increase / negative delta            #b91c1c  (text)
Best value accent border             #059669  (2px left border on best-value column total)

Annotation bar bg                    #fffbea
Annotation bar border                #d97706
Annotation bar text                  #92400e

Footer / meta text                   #94afc7  (on dark bg)  |  #94a3b8  (on light bg)
```

---

## Typography

```
Display / header titles    DM Serif Display, 400 weight
All other text             DM Sans, 400 and 500 weight only — never 600 or 700
```

Load from Google Fonts:
```
https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&family=DM+Serif+Display&display=swap
```

**Size scale:**
```
Page header title          16px, DM Serif Display, #ffffff
Section badge              10px, DM Sans 500, uppercase, letter-spacing 0.04em
Section tab label          11px, DM Sans 500, uppercase, letter-spacing 0.06em
Section divider label      10px, DM Sans 500, uppercase, letter-spacing 0.07em
Table data                 12px, DM Sans 400
Table label column         12px, DM Sans 400, color #4a5568
Metric card label          10px, DM Sans 400, uppercase, letter-spacing 0.06em
Metric card value          18px, DM Sans 500
Footer                     10px, DM Sans 400
Annotation text            11px, DM Sans 400
```

---

## Page Structure

Every output page has three zones: **Header**, **Body**, **Footer**.

### Header (all pages)
- Background: `#0b1c2e`
- Left: page title in DM Serif Display (`Arizona Baptist — Ancillary Benefits Analysis`), meta line below in `#94afc7` (`Effective MM/DD/YYYY · Broker Name / Brokerage · Prepared by [Analyst Name]`)
- Right: section badge in `#016BFF` background, white text, 4px border-radius (`FINANCIAL SUMMARY`, `DENTAL`, `VISION`, etc.)
- Padding: 14px 20px

### Footer (all pages)
- Border-top: `0.5px solid #e2e8f0`
- Left: `Paragon Partners · 8501 N Scottsdale Rd, Suite 200, Scottsdale AZ · paragonpartners.cc`
- Right: `Page X of Y · Confidential`
- Font: 10px, color `#94a3b8`
- Padding: 10px 20px

---

## Page 1: Financial Summary

### Metric Cards Row
Rendered as a 4-column grid immediately below the header, above the summary table.

- Background of row: `#f7f8fa`
- Border-bottom: `0.5px solid #e2e8f0`
- Padding: 16px 20px
- Each card: white bg, `0.5px solid #d1dae6` border, 6px border-radius, padding 10px 12px

**Four cards, left to right:**

| Card | Label | Value source | Color |
|------|-------|-------------|-------|
| Current annual | "Current annual" | Sum of current column | Default text |
| Best alternative | "Best alternative" | Lowest total alt + alt name + % | `#0a6e3a` |
| Potential savings | "Potential savings" | Current minus best alt | `#0a6e3a` |
| Renewal vs. current | "Renewal vs. current" | Delta, or "$0 / No change" | Default if zero |

Card label: 10px, uppercase, `#94a3b8`
Card value: 18px, 500 weight
Card subline: 10px, same color as value

### Summary Table
Follows the metric cards row.

**Section tab** (full-width bar):
- Background: `#0b1c2e`
- Text: `#ffffff`, 11px, uppercase, letter-spacing 0.06em
- Label: `ANNUAL PREMIUM BY COVERAGE LINE`

**Column header row:**
- Background: `#f7f8fa`
- Left label cell: empty, 180px wide
- 4 column cells, each colored per column tint system (see Color System above)
- Column labels: 9px, uppercase, font-weight 500, colored per column (`#016BFF` for Current, `#059669` for Alt 1, `#d97706` for Alt 2, `#dc2626` for Alt 3)
- Best-value column gets an inline badge: small `#016BFF` background, white text, `BEST VALUE`, 9px, 3px border-radius

**Data rows:**
- Left label cell: 180px, 12px, `#4a5568`, padding 7px 20px, `0.5px solid #e2e8f0` right border
- Value cells: 12px, centered, padding 7px 14px, `0.5px solid #e2e8f0` right border (last cell no border)
- Current column cells: background `#f7faff`
- "Age banded" values: 11px, `#94a3b8`, italic optional
- Savings values (negative delta): `#0a6e3a`, weight 500
- Increase values (positive delta): `#b91c1c`, weight 500

**Totals row:**
- Border-top: `1.5px solid #0b1c2e`
- Background: `#f7f8fa`
- Left label: `Total annual`, 12px, weight 500
- Value cells: 14px, weight 500
- Best-value cell: add `border-left: 2px solid #059669`, background `#f0fff8`
- Each value cell shows total + delta % on second line (10px, same color, weight 400)

### AI Annotation Bar
Rendered below the totals row, inside the page body, above the footer.

```
background: #fffbea
border-left: 3px solid #d97706
border-radius: 0 4px 4px 0
padding: 8px 14px
margin: 10px 20px
font-size: 11px
color: #92400e
```

Content: AI-generated insight about the best savings opportunity and which lines drive the delta. This is a required element — it is what differentiates this output from a spreadsheet export. Generate it from the data on every render.

---

## Pages 2–N: Line-Level Detail Pages

One page per coverage line (Dental, Vision, Basic Life AD&D, STD, LTD, Voluntary Life, Critical Illness, Accident, Hospital).

### Carrier Header Row
Full-width row with 5 cells (1 empty label column + 4 carrier columns).

- Each carrier cell: centered, padding 12px 14px
- Contains: carrier logo (see Logo Handling below), plan type badge, column label
- Column tints applied as background on each cell (same tint system as summary table)
- Plan badge: 9px, `#94a3b8`, `#f7f8fa` background, padding 2px 6px, 3px border-radius
- Column label: 9px, uppercase, weight 500, colored per column

### Section Dividers
Three dividers per page: **Carrier Info**, **Plan Design**, **Enrollment & Rates**, **Premium Summary**

```
background: #eef2f7
padding: 5px 20px
font-size: 10px
font-weight: 500
text-transform: uppercase
letter-spacing: 0.07em
color: #4a5568
border-top: 0.5px solid #d1dae6
border-bottom: 0.5px solid #d1dae6
```

### Data Rows
- Alternating white background (no zebra striping — rely on section dividers for grouping)
- Row border-bottom: `0.5px solid #f0f0f0`
- Current column cells: `#f7faff` tint throughout — consistent top to bottom
- Positive differentiators (e.g., rollover benefit = Yes, orthodontia included): `#0a6e3a`, weight 500
- Negative differentiators: `#b91c1c`, weight 500
- Missing / not applicable: `—` in `#c0c0c0`
- Provider search links: `#016BFF`, 11px, rendered as `↗ Directory`

### Premium Summary Block
At the bottom of each line-level page.

- Section header bar: `#0b1c2e` background, `#94afc7` text, 10px uppercase — label: `PREMIUM SUMMARY`
- Rows: Current Annual Cost, Renewal Annual Cost, Proposed Annual Cost, $ Change, % Change
- Totals row: `border-top: 1.5px solid #0b1c2e`, shows $ delta and % delta
- Best-value column: `border-left: 2px solid #059669`, background `#f0fff8`
- Savings: `#0a6e3a` · Increases: `#b91c1c`

---

## Column Layout Rules

```
Label column (left):     180px fixed
Data columns:            equal width, flex: 1 each
Total grid:              grid-template-columns: 180px repeat(4, minmax(0, 1fr))
```

**Empty column suppression:** If an alternative column has no data at all (all cells are `—` or blank), **do not render that column**. Suppress it entirely. The grid should collapse to 3 or 2 data columns as needed. Do not show empty columns to pad the layout.

---

## Carrier Logo Handling

- Render carrier logos as `<img>` tags using transparent PNG where available
- Max height: 28px, auto width, vertically centered in a 28px-tall container
- If logo is unavailable: render carrier name as styled text — 13px, weight 500, carrier brand color where known (see reference below), otherwise `#0b1c2e`
- Never stretch or distort logos
- All logos must be the same 28px container height regardless of actual logo dimensions

**Known carrier brand colors for text fallback:**
```
Unum          #0b1c2e (dark navy)
Guardian      #007a5e (green)
BCBS Arizona  #005eb8 (blue)
Principal     #c8102e (red)
Equitable     #003366
Mutual of Omaha  #005a8b
Lincoln Financial  #c8102e
VSP           #005eb8
```

---

## PDF Export Requirements

- All page backgrounds must use `-webkit-print-color-adjust: exact` and `print-color-adjust: exact` so dark headers render correctly in PDF
- Page breaks between each coverage line section
- No orphaned section headers (header must not appear as last element on a page)
- Footer appears on every page
- Metric card row on Page 1 does not repeat on subsequent pages

---

## Behavior Rules

1. **Best-value column is always auto-detected** from the data — lowest total proposed annual cost. Do not require manual flagging.
2. **AI annotation is always generated** — never show a blank annotation bar. If data is sparse, generate a conservative observation.
3. **"Age banded" cells** display as styled text (`#94a3b8`, 11px), not a dollar amount. Do not attempt to sum them into totals.
4. **Percentage change formatting**: always show sign (`+12.2%` / `-33.9%`). Never show bare numbers.
5. **Zero delta**: display as `$0 / No change`, not `+$0` or `+0.0%`.
6. **Analyst name in header** pulls from whoever is logged in / assigned to the case in the tool. Format: `Prepared by [First Last]`. Never hardcode "Paragon Partners" in the header meta line — that belongs in the footer only.
7. **Paragon attribution** appears in every footer. It is not optional and cannot be toggled off.

---

## What This Is Not

Do not build a blue-and-white SaaS interface. Do not use Inter, Roboto, or system fonts. Do not use card shadows or gradient backgrounds. Do not use purple. The output should look like a document produced by a serious financial firm — not a software product.

---

*Brief version 1.0 — Paragon Partners internal use*
