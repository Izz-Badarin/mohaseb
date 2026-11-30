# Firestore Security Specification — Al-Rawafid Solar ERP

## 1. Access Control Model & Roles
- **Bootstrapped Admins**: `eng.izzbadarin@gmail.com`, `hraibat.malek@gmail.com` (مالك حريبات), and `emoalb96@gmail.com` (verified Google Auth) have `admin` role in workspace `rawafid-main`.
- **Workspace Roles**:
  - `admin`: Full read/write/delete across workspace collections and `/users/{uid}` role/workspace assignment.
  - `partner`: Read/write operational and financial workspace records; read own profile.
  - `engineer`: Read/write projects, inventory, maintenance tickets, contracts within assigned workspace.
  - `accountant`: Read/write invoices, checks, sales, expenses, payrolls, journal entries, suppliers, clients within assigned workspace.
  - `pending`: Newly registered Google user assigned isolated personal sandbox `ws-{uid}` until an admin assigns a team role in `rawafid-main`.
- **Email Verification Gate**: All authenticated writes require `request.auth.token.email_verified == true`.

## 2. Structural Rules Guarantees
- **Default Deny**: Catch-all rule `match /{document=**} { allow read, write: if false; }`.
- **No Unscoped `allow list`**: Every `read` (`get`/`list`) evaluates `resource.data` (`ownerId`, `workspaceId`) or `isAdmin()` (except intentionally public `/publicCatalog/rawafid-main`).
- **Strict Ownership & Immutability**: `ownerId` and `createdAt` are immutable once created (`request.resource.data.ownerId == resource.data.ownerId`).
- **Server Time Enforcement**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
- **No Arbitrary String/Array Bloat**: All strings and arrays have explicit `.size()` upper bounds matching `firebase-blueprint.json`.
- **No Self-Elevation**: Non-admin users creating `/users/{uid}` may only create `role == 'pending'` and `workspaceId == 'ws-' + request.auth.uid`, and cannot mutate their own `role` or `workspaceId` on update.

## 3. Dirty Dozen Attack Payloads & Expected Outcomes
1. **Unauthenticated read/write** (`auth == null` on `/projects/p1` or `/publicInquiries/inq1` read): **DENY**.
2. **Unverified email write** (`auth.token.email_verified == false` on `/invoices/inv1`): **DENY**.
3. **Self-assigned admin escalation** (non-bootstrap user creating `/users/{uid}` with `role: "admin"`): **DENY**.
4. **Role tampering on update** (partner updating own `/users/{uid}` `role` from `"partner"` to `"admin"`): **DENY**.
5. **Cross-workspace data read/write** (user in `ws-alice` reading `/projects/p1` with `workspaceId: "rawafid-main"`): **DENY**.
6. **Spoofed `ownerId` on create** (user A creating document with `ownerId: "userB"`): **DENY**.
7. **Mutating `ownerId` or `createdAt` on update**: **DENY**.
8. **Backdated `updatedAt` timestamp** (`updatedAt != request.time`): **DENY**.
9. **Oversized array DoS** (`materials` with `101` items, `serialNumbers` with `501` items, or `galleryImages` with `> 6` items): **DENY**.
10. **Oversized string payload** (`name` > 200 chars, `notes` > 2000 chars, or `thumbnailUrl` > 50 KB): **DENY**.
11. **Invalid enum injection** (`status: "hacked"` on invoice/project/check/publicInquiry): **DENY**.
12. **Unscoped collection enumeration** (`list` query without matching `workspaceId` / `ownerId` unless `isAdmin()`): **DENY**.

## 4. Additional Workspace & Public Collections
- `/products/{productId}`: Supports `imageUrl` (<= 85 KB), `thumbnailUrl` (<= 50 KB), and `galleryImages` (`list <= 6`) with strict type and length validation.
- `/publicCatalog/rawafid-main`: Publicly readable (`get`) catalog snapshot containing non-sensitive product, solar system, project summaries, and editable `publicSiteConfig` (`size <= 80` keys), strictly stripped of customer PII and prices. Writable only by verified workspace team members.
- `/publicInquiries/{inquiryId}`: Durable customer inquiry persistence for Vercel & multi-device continuity. Public visitors may `create` inquiries strictly constrained to `workspaceId == 'rawafid-main'`, `status == 'new'`, `createdAt == request.time`, `updatedAt == request.time`, valid string/array bounds (`itemsSummary <= 50`), while `read`/`update`/`delete` are restricted exclusively to verified `rawafid-main` team members (status transitions validated against `['new', 'contacted', 'quoted', 'closed']`).
- `/quotations/{quotationId}`: Client quotations saved in cloud Firestore with `isValidQuotation(data)` bounds (`items <= 100`, `notes <= 2000`, `taxMode in ['exclusive', 'inclusive', 'none']`).
- `/wizardTemplates/{templateId}`: Custom contract wizard templates scoped to `workspaceId` with `isValidWizardTemplate(data)` bounds (`selectedItems <= 100`, `maintenanceReason in ['renewal', 'external']`).
- `/appSettings/{wsId}`: Stores company profile, exchange rates, UI theme, `suppliersDirectory`, `customWaTemplates`, `waScheduleConfig`, `waReminderLogs`, `expiryAlertWindowDays`, `readAlertIds`, and `dismissedAlertIds` with bounded sizes (`customWaTemplates <= 50`, `suppliersDirectory <= 100`).

