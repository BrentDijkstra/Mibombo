# Security Specification — Mibombo Connect

## 1. Data Invariants
1. Alleen geverifieerde gebruikers met een geldig `userPrivate/{uid}` record (gekoppeld aan één van de exact 9 toegestane groepsleden) hebben lees- en schrijfrechten op groepscollecties.
2. Alleen `brent` (`brent.dijkstra23@gmail.com` met `email_verified == true`) en door hem geautoriseerde `luc` kunnen hoofdbeheerder zijn in `admins/{uid}`.
3. Gewone leden (`role == 'member'`) kunnen nooit zichzelf `admin` maken, nooit `role` of `isAdmin` wijzigen, en nooit `kubCrew`, `auditLogs`, `trash` of de lijst met `invites` lezen/schrijven.
4. E-mailadressen en persoonlijke voorkeuren zitten strikt geïsoleerd in `userPrivate/{uid}` (alleen leesbaar door eigenaar of beheerder).
5. Alle document-ID's worden gevalideerd met `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 tekens).
6. Alle strings en arrays hebben strikte `.size()` limieten om resource exhaustion te voorkomen.
7. Elke `create` en `update` gebruikt een `isValid[Entity]` helper en `affectedKeys().hasOnly(...)` per actie.

## 2. The "Dirty Dozen" Attack Payloads (must all return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Member updates `members/sven` with `{ role: "admin", isAdmin: true }`.
2. **Unauthorized Admin Record Creation**: Non-Brent user creates `admins/{uid}` with `{ memberKey: "sven" }`.
3. **Spoofed Email (Unverified)**: User with email `brent.dijkstra23@gmail.com` and `email_verified: false` tries to bootstrap `admins/{uid}`.
4. **Outsider Data Scraping**: Uninvited user (e.g. Lieke/Jurre) tries `list` on `meetups`, `activities`, `photos`, or `potRequests`.
5. **PII Leakage**: Sven tries `get` on `userPrivate/{nielsUid}` to read Niels's email address.
6. **K.U.B. Crew Breach**: Regular member tries `get` or `list` on `kubCrew`.
7. **Shadow Field Injection**: Member creates `meetups/m1` with extra ghost field `{ isVerified: true }`.
8. **ID Poisoning**: User creates `ideas/<200-char-junk-id>` violating `isValidId()`.
9. **Unauthorized Album Creation**: Regular member creates a standalone album in `albums`.
10. **Status Hijack on Idea**: Regular member updates `ideas/i1` field `status` to `"uitgevoerd"`.
11. **Identity Spoofing on Meetup**: User creates `meetups/m1` with `creatorUid: "someone-elses-uid"`.
12. **Payment Force-Confirm**: Debtor (non-creator, non-admin) tries to modify another member's share status in `potRequests/p1` to `"paid"`.
