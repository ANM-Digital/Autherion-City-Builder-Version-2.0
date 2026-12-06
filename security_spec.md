# Security Specification for AUTHERION Firestore

## Data Invariants
1. Every `/users_cities/{userId}` document belongs exclusively to the verified user whose `request.auth.uid == userId` (`request.auth.token.email_verified == true`).
2. No user can list `/users_cities` or read/write another user's city document.
3. Document IDs and `uid` fields must match `^[a-zA-Z0-9_-]+$` and be <= 128 characters.
4. `uid` is immutable after creation (`incoming().uid == existing().uid`).
5. `updatedAt` must always equal `request.time` (server timestamp).
6. All list fields (`gridTiles`, `purchases`, `history`, `achievements`, `neighbors`, `newsFeed`) have strict upper bounds and element type checks.
7. Unknown/shadow fields are rejected via `keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update.

## Dirty Dozen Adversarial Payloads (All Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users_cities/user123`.
2. Unverified email user (`email_verified == false`) attempting create/update.
3. Cross-user read (`get /users_cities/otherUser` as `user123`).
4. Cross-user write (`create` or `update` `/users_cities/otherUser` with `uid: "otherUser"`).
5. Identity spoofing (`create /users_cities/user123` with `uid: "otherUser"`).
6. Shadow field injection (`isAdmin: true` or `freeGems: 999999` on create/update).
7. Oversized document ID (`1.5KB` string) or invalid characters in `userId`.
8. Forged `updatedAt` timestamp (client integer/past timestamp instead of `request.time`).
9. Changing `uid` during update (`incoming().uid != existing().uid`).
10. Unbounded array DoS (`gridTiles` with 500 elements > max 225, or invalid element type `[123]`).
11. Collection list scraping (`list /users_cities`).
12. Nested/wrong field types (`stats: "not-a-map"` or `gridSize: -5`).
