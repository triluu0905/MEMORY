---
id: spec_memory_email_invite_acceptance
kind: spec
status: active
domain: product
parent: "[[Memory Project Profile]]"
related:
  - "[[Memory Decision Log]]"
summary: "Acceptance criteria for inviting people to a personal workspace by email with notice, message, limits and a confirm page."
capabilities:
  - verify
intent:
  - "decide when email invitations are done"
entrypoints:
  - "email invite acceptance"
aliases: []
version: 1
created: 2026-11-30
updated: 2026-11-30
---

# Email invite acceptance (D-28, risk R1)

Scope: personal workspaces only. The shared link without an email is a separate feature (not built here). Mail content and SMTP setup are owner tasks later. Test on the disposable database only.

| ID | Criterion | How to check | Status |
|---|---|---|---|
| E1 | Form has email, role, "Gửi thông báo" (default on) and an optional message up to 500 characters. Empty or invalid email is refused by the server (400) | test API, hand check | [đạt (API; form chưa tay) 2026-11-30] |
| E2 | With notice on, one mail for that email is queued in the same transaction as the invitation. With notice off, no mail is queued and the link is still returned | test API | [đạt 2026-11-30] |
| E3 | Mail carries workspace owner name, inviter name, role, message and the link. Message text is plain text, never HTML | test API | [đạt (nội dung thư kiểm tra tay sau) 2026-11-30] |
| E4 | Limit 20 invitation mails per workspace per hour. The 21st gets 429 with `retryAfterSeconds`, nothing is created | test API | [đạt (chung với E5/E6, kiểm tra hạn mức giờ) 2026-11-30] |
| E5 | Limit 50 per workspace per day | test API | [đạt một phần (đơn vị test; chưa chạy 50 thư) 2026-11-30] |
| E6 | Limit 20 per inviter per hour across all workspaces | test API | [đạt một phần (đơn vị test) 2026-11-30] |
| E7 | Limit 3 invitation mails per recipient address per day across all workspaces | test API | [đạt 2026-11-30] |
| E8 | Resend: at least 10 minutes after the last mail, at most 3 resends. Earlier or more gets 429. A resend queues a new mail with a new link and the old link stops working | test API | [đạt 2026-11-30] |
| E9 | At most 100 open invitations per workspace. The 101st gets 429 even with notice off | test API | [đạt 2026-11-30] |
| E10 | Only the workspace owner may invite, resend or revoke (403 for editor, viewer, outsider). Revoke makes the link invalid | test API | [đạt 2026-11-30] |
| E11 | A new invite for the same email revokes the earlier open one. Only one open invitation per email | test API | [đạt 2026-11-30] |
| E12 | Limits are one constants file, not scattered numbers | code review | [đạt 2026-11-30] |
| E13 | Opening the link never joins by itself. A signed-in person sees workspace owner name, inviter, role and "Tham gia" or "Từ chối". Join adds the member. Decline closes the invitation and adds nothing | hand check, test API | [đạt (tay + API 2026-11-30)] |
| E14 | Wrong signed-in email: the page says which email was invited and which one is signed in, with a sign-out button. The invited email is shown masked (a***@domain). No data about the workspace beyond its name and role is shown | hand check, test API | [đạt (tay + API 2026-11-30)] |
| E15 | Expired, revoked or used link: clear message, no join | test API | [đạt 2026-11-30] |
| E16 | Preview and decline endpoints need sign-in. Preview never returns the token or other invited emails | test API | [đạt 2026-11-30] |
| E17 | Names, email and message with `<img onerror>` render as plain text on the form, pending list and confirm page. Mail body keeps them as plain text | unit test, hand check | [một phần (mail giữ nguyên văn bản; UI dùng esc/textContent, chưa kiểm tay) 2026-11-30] |
| E18 | Pending list shows email, role, expiry, last mail time, with Resend and Revoke. No horizontal overflow at 320 and 375 px, inputs at least 16 px, touch buttons at least 44 px. Record `not measured` if not measured | hand check | [đạt một phần: đo tay 375 px, không tràn ngang, ô nhập 16 px, nút 44 px; chưa đo 320 px] |
| E19 | Without SMTP the invite still works: the link shows on screen, and the response says whether a mail was queued | test API, hand check | [đạt API 2026-11-30] |
| E20 | Every text on the form, pending list, confirm page and mail has Vietnamese and English; switching the account language changes them | test i18n-coverage, hand check | [đạt (members + workspace kiểm tay ở tiếng Anh; thẻ mời chưa bấm tay) 2026-11-30: test đạt, chưa kiểm tay bản tiếng Anh] |
