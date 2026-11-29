# Bootstrap membership recovery endpoint

`POST /api/admin/repair-membership` is a deliberately narrow server-side recovery path for the single Bootstrap Admin identity recorded in `server/firebaseAdmin.ts`. It is not a general-purpose admin API.

## Security boundaries

- The browser sends only its Firebase ID token. The backend verifies the token and revocation status with Firebase Admin Auth.
- The endpoint is pinned to the configured project/database constants and one UID/email pair; client-supplied UIDs, workspace IDs, roles, or document fields are ignored.
- Before writing, the endpoint reads `users/{uid}` using Admin SDK and requires matching `uid`, email, `role: admin`, and `workspaceId: rawafid-main`.
- It only replaces `workspaces/rawafid-main/members/{uid}` with the exact eight-field schema. It preserves `createdAt` only if it is already a Firestore Timestamp, then reads back and validates the saved document.
- Admin SDK access bypasses Firestore Rules. Treat the server credential as a production secret with only the IAM access this function needs.
- This path does not repair Firestore Rules, workspace metadata, app settings, public catalog, or any other user/member record.

## Server credential setup

The repository does not contain service-account credentials. Configure one of these **on the server deployment only**:

1. Set `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON` to the service-account JSON as a protected deployment secret; or
2. On a Google Cloud runtime with Application Default Credentials configured, set `FIREBASE_ADMIN_USE_ADC=true`.

The code verifies that a JSON credential belongs to project `gen-lang-client-0270273239` and connects to Firestore database `ai-studio-mohaseb-7d552f05-c475-40a2-b0d9-c433796e88d1`. Do not commit a key file, expose the secret through `VITE_*`, or paste a private key into source control, issue comments, or chat. The service account must have the required IAM permissions for Firebase Auth token verification and Firestore reads/writes. If credentials are not configured, the endpoint fails closed with HTTP 503.

## Deployment and verification

1. Configure the secret/ADC and IAM permissions in the server host; do not configure them in browser-visible variables.
2. Deploy the backend and confirm an unauthenticated POST returns 401 and non-POST methods return 405.
3. Run the recovery while signed in as the fixed, verified Bootstrap Admin. Confirm the response says `schemaValid: true`, then run the Diagnostic Panel again. A Rules-denied client read may remain denied until the correct Firestore Rules are published; the Admin SDK read-back only proves the server-side write.
4. Use Firebase Rules Simulator separately for client reads/writes. Simulator outcomes and rule line references must come from the deployed ruleset; local source line numbers are not proof of deployed behavior.

The endpoint is code only until its runtime secret/ADC and IAM policy are configured and the updated backend is deployed. No live Firebase write or production deployment was performed during development.
