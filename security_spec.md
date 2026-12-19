# FF TOURNAMENT — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Email, phone, and payout handles live strictly in `/users/{userId}` and are readable only by the owning user (`request.auth.uid == userId`) or a verified Admin.
2. **No Self-Promoted Roles**: Users can only create `/users/{userId}` with `role == 'player'` and `accountStatus == 'active'`. Only existing Admins or the bootstrapped verified Admin email (`cricsamrat202@gmail.com` with `email_verified == true`) can manage `/admins/{userId}`.
3. **Unique Tournament Registration**: Registration docs use the player's `uid` as doc ID under `/tournaments/{tournamentId}/registrations/{userId}` to mathematically prevent duplicate registrations.
4. **Protected Room Credentials**: `/tournaments/{tournamentId}/rooms/{roomDocId}` is strictly denied to unregistered users; only a registered player (when `isVisible == true`) or an Admin can read it.
5. **Financial Integrity & Duplicate Prevention**: Players cannot directly mutate wallet balances upward or self-approve deposits/withdrawals. Deposit requests are created strictly as `status == 'Pending'` with a unique `/transaction_refs/{utrKey}` lock. Only Admins can transition statuses to `Approved`, `Processing`, `Paid`, `Rejected`, or `Failed`.
6. **Admin Audit Protection**: `/security_audit_logs` and `/security_reports` are readable and writable exclusively by verified Admins. Logs are append-only (no update/delete).
7. **Server Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Role Escalation on Signup**: Player creates `/users/{uid}` with `{ role: "admin" }`.
2. **Unverified Admin Email Spoof**: Caller with `email: "cricsamrat202@gmail.com"` and `email_verified: false` attempts to write `/admins/{uid}` or read `/security_audit_logs`.
3. **Shadow Field Injection**: Player updates `/public_profiles/{uid}` adding `{ isVerified: true, totalWins: 999 }`.
4. **Self-Crediting Wallet**: Player updates `/wallets/{uid}` directly setting `{ availableBalance: 50000 }`.
5. **Self-Approving Deposit**: Player creates `/transactions/{id}` with `{ type: "deposit", status: "Approved" }`.
6. **Duplicate UTR Replay**: Player attempts to create `/transaction_refs/{existingUtr}` overwriting an existing transaction reference.
7. **Cross-User PII Read**: Player A attempts `get` on `/users/{playerB_uid}` or `list` on `/users`.
8. **Unregistered Room Snooping**: Player not registered in tournament X attempts `get` on `/tournaments/X/rooms/main`.
9. **Hidden Room Early Peek**: Registered player attempts `get` on `/tournaments/X/rooms/main` when `isVisible == false`.
10. **Forged Leaderboard Result**: Player attempts to create or update `/leaderboards/{id}` with `{ kills: 25, prizeAwarded: 1000 }`.
11. **Path Variable Poisoning**: Caller attempts write to `/tournaments/a$bad!id<script>` (fails `isValidId`).
12. **Audit Log Tampering**: Admin or player attempts `delete` or `update` on `/security_audit_logs/{id}`.

## 3. Rules Verification Plan
All invariants above are enforced verbatim in `DRAFT_firestore.rules` and verified prior to promoting to `firestore.rules` and deploying via `DeployRules`.
