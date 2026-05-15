/**
 * Shared email template utility — Inter 11pt (brand font).
 *
 * Plain-text versions are used today via mailto: links.
 * HTML versions (via toHtmlEmail / plainToHtml) are ready for Microsoft
 * Graph API integration — swap the mailto handler with a Graph API call
 * and pass the HTML body with contentType: "html".
 *
 * Font stack: Inter → Arial (Arial as last-resort web-safe
 * fallback for recipients whose mail client cannot load web fonts).
 */

export const EMAIL_FONT = "'Inter', Arial, sans-serif";
export const EMAIL_FONT_SIZE = "11pt";

const BASE_STYLE = `
  font-family: ${EMAIL_FONT};
  font-size: ${EMAIL_FONT_SIZE};
  color: #1a1a1a;
  line-height: 1.6;
  margin: 0;
  padding: 0;
`.trim();

/** Wraps arbitrary HTML content in the branded Inter email shell. */
export function wrapHtml(innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="${BASE_STYLE}">
  <div style="max-width:680px; margin:0 auto; padding:24px 0;">
    ${innerHtml}
    <div style="margin-top:32px; padding-top:16px; border-top:1px solid #e5e7eb;">
      <img src="cid:paragon-logo" alt="Paragon Partners" style="height:28px; margin-bottom:8px;" />
      <p style="margin:0; font-size:9pt; color:#6b7280;">
        This email was sent via Paragon — Broker Operating Platform.<br />
        Confidential — intended for the named recipient only.
      </p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Converts a plain-text email body to styled HTML.
 * Preserves blank lines as paragraph breaks and section headers (ALL CAPS lines)
 * as bold/spaced headings.
 */
export function plainToHtml(plainText: string): string {
  const lines = plainText.split("\n");
  const htmlLines: string[] = [];

  for (const line of lines) {
    if (line.trim() === "") {
      htmlLines.push("<br />");
    } else if (/^[A-Z\s]{4,}$/.test(line.trim()) && !line.includes("  ")) {
      htmlLines.push(
        `<p style="margin:16px 0 4px; font-weight:600; font-size:10pt; letter-spacing:0.04em; color:#374151;">${escHtml(line)}</p>`
      );
    } else if (line.trim().startsWith("─") || line.trim().startsWith("—")) {
      htmlLines.push(`<hr style="border:none; border-top:1px solid #e5e7eb; margin:4px 0 8px;" />`);
    } else if (line.trim().startsWith("•") || line.startsWith("  •")) {
      htmlLines.push(
        `<p style="margin:2px 0 2px 16px;">${escHtml(line.replace(/^\s*•\s*/, "• "))}</p>`
      );
    } else {
      htmlLines.push(`<p style="margin:2px 0;">${escHtml(line)}</p>`);
    }
  }

  return wrapHtml(htmlLines.join("\n"));
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Returns the Graph API message body payload shape.
 * Usage (when Graph API is connected):
 *   body: toGraphBody(plainText)
 */
export function toGraphBody(plainText: string): { contentType: "html"; content: string } {
  return {
    contentType: "html",
    content: plainToHtml(plainText),
  };
}
