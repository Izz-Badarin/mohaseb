# Firestore Security Specification — Al-Rawafid Solar ERP

## 1. Access Control Model & Roles
- **Bootstrapped Admin**: `eng.izzbadarin@gmail.com` (verified Google Auth) has `admin` role in workspace `rawafid-main`.
- **Workspace Roles**:
  - `admin`: Full read/write/delete across workspace collections and `/users/{uid}` role/workspace assignment.
  - `partner`: Read/write operational and financial workspace records; read own profile.
  - `engineer`: Read/write projects, inventory, maintenance tickets, contracts within assigned workspace.
  - `accountant`: Read/write invoices, checks, sales, expenses, payrolls, journal entries, suppliers, clients within assigned workspace.
  - `pending`: Newly registered Google user assigned isolated personal sandbox `ws-{uid}` until an admin assigns a team role in `rawafid-main`.
- **Email Verification Gate**: All authenticated writes require `request.auth.token.email_verified == true`.

## 2. Structural Rules Guarantees
- **Default Deny**: Catch-all rule `match /{document=**} { allow read, write: if false; }`.
- **No Unscoped `allow list`**: Every `read` (`get`/`list`) evaluates `resource.data` (`ownerId`, `workspaceId`) or `isAdmin()`.
- **Strict Ownership & Immutability**: `ownerId` and `createdAt` are immutable once created (`request.resource.data.ownerId == resource.data.ownerId`).
- **Server Time Enforcement**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
- **No Arbitrary String/Array Bloat**: All strings and arrays have explicit `.size()` upper bounds matching `firebase-blueprint.json`.
- **No Self-Elevation**: Non-admin users creating `/users/{uid}` may only create `role == 'pending'` and `workspaceId == 'ws-' + request.auth.uid`, and cannot mutate their own `role` or `workspaceId` on update.

## 3. Dirty Dozen Attack Payloads & Expected Outcomes
1. **Unauthenticated read/write** (`auth == null` on `/projects/p1`): **DENY**.
2. **Unverified email write** (`auth.token.email_verified == false` on `/invoices/inv1`): **DENY**.
3. **Self-assigned admin escalation** (non-bootstrap user creating `/users/{uid}` with `role: "admin"`): **DENY**.
4. **Role tampering on update** (partner updating own `/users/{uid}` `role` from `"partner"` to `"admin"`): **DENY**.
5. **Cross-workspace data read/write** (user in `ws-alice` reading `/projects/p1` with `workspaceId: "rawafid-main"`): **DENY**.
6. **Spoofed `ownerId` on create** (user A creating document with `ownerId: "userB"`): **DENY**.
7. **Mutating `ownerId` or `createdAt` on update**: **DENY**.
8. **Backdated `updatedAt` timestamp** (`updatedAt != request.time`): **DENY**.
9. **Oversized array DoS** (`materials` with `101` items or `serialNumbers` with `501` items): **DENY**.
10. **Oversized string payload** (`name` > 200 chars or `notes` > 2000 chars): **DENY**.
11. **Invalid enum injection** (`status: "hacked"` on invoice/project/check): **DENY**.
12. **Unscoped collection enumeration** (`list` query without matching `workspaceId` / `ownerId` unless `isAdmin()`): **DENY**.
