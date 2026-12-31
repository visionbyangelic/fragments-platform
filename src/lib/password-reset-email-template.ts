// Password reset email design supplied by Angelic on 31 Dec 2026.
// Button only in the HTML: no raw fallback link printed under it,
// because the long address is what looked ugly in her inbox.

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function passwordResetSubject(): string {
  return "Reset your Fragments password";
}

export function passwordResetText(link: string): string {
  return [
    "Let’s get you back in",
    "",
    "Someone asked to reset the password for your Fragments wall. If that was you, choose a new one here:",
    "",
    link,
    "",
    "This link works for 1 hour.",
    "",
    "Didn’t ask for this? Ignore this email. Your password stays the same.",
    "myfragment.link",
  ].join("\n");
}

export function passwordResetHtml(link: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Reset your Fragments password</title></head>
<body style="margin:0;padding:0;background:#FFE3A3;">
<div style="display:none;max-height:0;overflow:hidden;">Choose a new password for your wall.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FFE3A3"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:Arial,Helvetica,sans-serif;">
<tr><td style="padding:0 4px 16px;font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#A9155A;">Fragments</td></tr>
<tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="96" height="18" bgcolor="#F4B8CF" style="font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#FFFDF8" style="padding:36px 28px;border-right:6px solid #A9155A;border-bottom:6px solid #A9155A;text-align:left;">
<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:30px;line-height:1.2;color:#2A1233;">Let’s get you back in</h1>
<p style="margin:0 0 28px;font-size:16px;line-height:1.6;color:#2A1233;">Someone asked to reset the password for your Fragments wall. If that was you, choose a new one below.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#A9155A" style="border-radius:8px;">
<a href="{{reset_url}}" style="display:block;padding:16px;font-size:16px;font-weight:bold;color:#FFFFFF;text-decoration:none;">Choose a new password</a></td></tr></table>
<p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#5E4D66;">This link works for 1 hour.</p>
</td></tr>
<tr><td style="padding:20px 4px 0;font-size:13px;line-height:1.6;color:#4A2A3A;">Didn’t ask for this? Ignore this email. Your password stays the same.<br><a href="https://www.myfragment.link" style="color:#A9155A;">myfragment.link</a></td></tr>
</table></td></tr></table></body></html>`.replaceAll("{{reset_url}}", escapeHtml(link));
}
