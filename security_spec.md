# LASSE KI STUDIOS — Firestore Security Specification

## 1. Data Invariants
1. User profiles at `/users/{userId}` contain PII (`email`) and may only be read, created, or updated by the verified authenticated owner (`request.auth.uid == userId`). Listing `/users` is strictly denied.
2. Chat messages at `/users/{userId}/chats/{chatId}` must declare `ownerId == request.auth.uid == userId`, a valid role (`user` or `assistant`), bounded `content` (1..4000 chars), and `createdAt == request.time`.
3. Saved images at `/users/{userId}/savedImages/{imageId}` must declare `ownerId == request.auth.uid == userId`, bounded URLs (`<= 1000` chars) with `https://` or `http://`, and `createdAt == request.time`.
4. All document IDs (`userId`, `chatId`, `imageId`) must match `^[a-zA-Z0-9_\-]+$` and stay `<= 128` characters.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/{uid}` -> Denied (`isSignedIn()` fails).
2. Unverified email user writing `/users/{uid}` -> Denied (`email_verified == true` required).
3. User A reading `/users/{userB}` -> Denied (`isOwner` fails, PII isolated).
4. User A listing `/users` collection -> Denied (no `list` rule on `/users`).
5. User A creating `/users/{userA}` with extra ghost field `isAdmin: true` -> Denied (`hasOnly` rejects).
6. User A updating `/users/{userA}` to change `email` or `uid` or `createdAt` -> Denied (`affectedKeys().hasOnly(['displayName', 'photoURL', 'updatedAt'])` and immutability checks reject).
7. User A creating `/users/{userA}/chats/{chatId}` with `ownerId: userB` -> Denied (`ownerId == request.auth.uid` fails).
8. User A creating `/users/{userA}/chats/{chatId}` with forged past `createdAt` -> Denied (`createdAt == request.time` fails).
9. User A creating `/users/{userA}/chats/{chatId}` with `content` > 4000 chars -> Denied (`content.size() <= 4000` fails).
10. User A creating `/users/{userA}/chats/{chatId}` with invalid `role: "system"` -> Denied (`role in ['user', 'assistant']` fails).
11. User A creating `/users/{userA}/savedImages/{id}` with `javascript:alert(1)` in `imageUrl` -> Denied (`^https?://` pattern fails).
12. User A writing to any unknown collection `/arbitrary/doc` -> Denied (default-deny catch-all).
