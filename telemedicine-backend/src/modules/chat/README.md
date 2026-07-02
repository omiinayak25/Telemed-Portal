# Chat Module

## Purpose
Real-time, one-to-one text messaging between patients and doctors over a JWT-authenticated Socket.IO WebSocket connection. This is a **WebSocket-only** module — it exposes no REST endpoints and emits no in-process domain events.

## Responsibilities
- Authenticate every socket connection during the handshake using the same JWT as the REST API.
- Track which users are currently online (in-memory `userId -> socketId` map) and broadcast presence changes.
- Persist chat messages to the `ChatMessage` table and relay them to the recipient if online.
- Serve conversation history and mark received messages as read.
- Enforce that two users may only exchange messages if they share a (non-deleted) appointment.

## Structure
| File | Description |
|------|-------------|
| `chat.gateway.ts` | `ChatGateway` — Socket.IO gateway on namespace `/chat`; handles connection lifecycle and message events. |
| `chat.module.ts` | Wires `ChatGateway`; imports `AuthModule` to obtain `JwtService` for socket auth. |

## Connection & Auth
- Namespace: `/chat`; CORS `origin: true`, `credentials: true`.
- Handshake token read from `handshake.auth.token` (preferred) or `handshake.query.token`, via `shared/ws/ws-auth.ts`; `Bearer ` prefix is stripped and the token is verified against `JWT_SECRET`.
- On invalid/missing token the socket is disconnected immediately.
- The authenticated `sub` becomes the source of truth for `senderId` — clients cannot impersonate other users.

## WebSocket Events

### Consumed (`@SubscribeMessage`)
| Event | Payload | Behavior |
|-------|---------|----------|
| `sendMessage` | `{ receiverId, appointmentId?, message }` | Validates payload, verifies sender & receiver share an appointment, persists message, relays to recipient. |
| `getMessages` | `{ otherUserId, appointmentId? }` | Returns the conversation (scoped to the caller) ordered by `createdAt asc`; marks inbound messages from `otherUserId` as read. |
| `joinRoom` | `{ appointmentId }` | Joins the socket to a room keyed by `appointmentId`. |

### Emitted
| Event | Target | Payload |
|-------|--------|---------|
| `userOnline` | broadcast | `{ userId }` on connect. |
| `userOffline` | broadcast | `{ userId }` on disconnect. |
| `newMessage` | recipient socket | Persisted `ChatMessage` (only if recipient is online). |
| `messageSent` | sender socket | Persisted `ChatMessage` (ack). |
| `messageError` | sender socket | `{ message }` when authorization fails. |

## Key Dependencies
- `infrastructure/database` — `PrismaService` (`ChatMessage`, `Appointment` models).
- `shared/ws/ws-auth` — `authenticateSocket` handshake verification.
- `auth` module — provides `JwtService` (imported via `AuthModule`).
- `@nestjs/jwt`, `@nestjs/config`, `socket.io`.

## Notes / Invariants
- **Authorization:** `sendMessage` requires an existing appointment (`deletedAt: null`) linking sender and receiver (either patient↔doctor direction); otherwise `messageError` is returned and nothing is persisted.
- Empty/whitespace-only `message` or missing `receiverId` is silently ignored.
- `getMessages` results are always constrained to conversations the authenticated user participates in.
- Presence tracking (`onlineUsers`) is in-memory per instance — not shared across horizontally scaled nodes.
- `newMessage` is only delivered when the recipient has a live socket; offline recipients retrieve missed messages via `getMessages`.
