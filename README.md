# JadeTile Club Suite — Web NFC Check-In, 27-Permission RBAC & Offline Venue PWA

> **Production Architecture Case Study & Runnable Local Full-Stack Demo**  
> **NDA Notice:** All client venue brands, member identities, cloud project credentials, and security rules have been stripped and anonymized under **JadeTile Club Suite** (`venue.jadetile-demo.example`), backed by a **local synthetic Node dummy backend**.

---

## Core Engineering Highlights

1. **Hardware Web NFC Check-In & Debounce (`src/tableRotationEngine.ts` + `client/components/TablesNfcTab.vue`):**  
   - Normalizes raw hex card UIDs and NDEF member URL/text payloads (`parseNfcCheckInPayload`), enforcing a `1,500ms` duplicate-tap hardware debounce window.
2. **Unified 27-Permission Venue RBAC (`src/rbacMatrix.ts` + `client/components/RbacMatrixTab.vue`):**  
   - Single-source-of-truth policy evaluator across all **27 unique permissions** (`owner`, `manager`, `floor_staff`, `scorekeeper`, `cashier`, `player_guest`) plus strict venue-scoping isolation (`venue-shibuya` vs cross-venue `venue-osaka`).
3. **4-Seat Felt Table & Zero-Sum Scoring + Offline Outbox Replay (`src/offlineOutboxQueue.ts`):**  
   - Top-down 4-seat East/South/West/North wind rotation table card with strict zero-sum delta enforcement, paired with an offline queue toggle (`Wi-Fi Online / Offline`) that buffers outbox mutations with FIFO causal ordering, `mutationId` deduplication, and exponential retry backoff.

---

## Quick Start & Verification

Requires **Node.js >= 22.6** and **pnpm** (or npm):

```bash
# 1. Install dependencies
pnpm install

# 2. Run domain unit tests & Node dummy backend integration suite
npm test

# 3. Run TypeScript check across src/, server/, client/
npm run typecheck

# 4. Build Vue 3 production bundle & start combined local server
pnpm build
npm start

# Or launch hot-reload Vue UI (:5176) + Node dummy backend (:4300):
pnpm dev
```
