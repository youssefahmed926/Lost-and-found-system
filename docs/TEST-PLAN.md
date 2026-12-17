# Verification Plan

Record actual execution date, environment, PASS/FAIL, and evidence paths. This plan is not proof that tests have passed.

## Required test matrix
| ID | Test | Expected |
|---|---|---|
| J1-P1 | GET items | 200 and active items |
| J1-N1 | Search unknown title | 200, empty list and UI no-results |
| J2-P1 | Submit valid report | 201 and row stored |
| J2-N1 | Missing title/location | 422 and no database row |
| J2-N2 | Description shorter than 10 chars | 422 and no database row |
| J3-P1 | Claim another user's Found item | 201 pending claim |
| J3-P2 | Admin approves claim | Claim approved; item under_review |
| J3-N1 | Student calls Admin route | 403; data unchanged |
| J3-N2 | Return without approved claim | 409; status unchanged |
| CRUD-D1 | Admin archives item | Hidden from public list; row retained |
| CRUD-D2 | Admin deletes item | Item and dependent claims removed |

## Persistence
Create a report, stop server, restart with same DB_FILE, fetch it again. Expected: record remains.

## Business rule
Item cannot become `returned` without an approved claim. Verify 409 before approval and success after approval.

## Security
- bcrypt password hashes, no plaintext passwords.
- Admin endpoints require login and Admin role (401/403).
- Server validates before database writes.
- Session cookie HttpOnly and SameSite Strict.
- Login/register rate limited.
- `.env` and SQLite files ignored by Git.

## Accessibility and compatibility
Keyboard-only test (Tab/Shift+Tab/Enter/Space), visible focus, accessible form labels, 375px and 1440px layouts, Chrome and Firefox if available, no mobile horizontal overflow.

## Regression
After fixes, repeat login, browse/search, create valid report, reject invalid report, submit claim, admin decision, status update, archive and public refresh.

## Insufficient-evidence diagnosis
Scenario: a report is not visible after submission. Initial evidence is only a screenshot of the missing card; this cannot identify the root cause.
Collect: POST request/response, subsequent GET request/response, server logs, SQLite row and is_archived value, active filters, and session details. This distinguishes failed insert, archived record, filter mismatch, API issue, and rendering defect.

## Evidence directory to create
```text
evidence/ui/
evidence/http/
evidence/validation/
evidence/quality/
evidence/security/
evidence/diagnosis/
```
Capture actual reproducible evidence, not screenshots alone.
