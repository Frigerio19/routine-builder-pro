# Payment coverage preservation
- [x] Preserve stored payment coverage when changing plans or editing/deleting payments.
- [x] Align server due dates and new payment registration with stored coverage.
- [x] Run regression tests and verify an authenticated plan-change flow without touching real client records.
- [x] Resolve the confirmed monitoring finding.

# Coach alerts and renewal control
- [x] Add persistent recent alerts for due dates, pending and confirmed payments, suspensions and missing routines.
- [x] Add automatic pending-renewal preference without marking unpaid coverage as paid.
- [x] Align dashboard/client filters and show assigned training routines separately from membership status.
- [x] Allow suspended clients to renew and reactivate with one payment confirmation.
- [x] Test business rules and verify authenticated alerts, read persistence, filters and payment-modal flow; no real payment submitted.
# Coach assistant cost
- [ ] Decide how the assistant's AI is paid and which model it uses (cheaper model or the owner's own ChatGPT key); waits on the owner, who asked to configure it later.

# Client update notice
- [x] Add client-only release notes and cloud acceptance per person.
- [x] Verify required acceptance, failed-save retry, mobile/desktop layout, and actual Cloud persistence on reload and a fresh device using a temporary client (removed after checking).
