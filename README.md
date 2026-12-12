# Real-Time Venue Session, Web NFC Check-In & 27-Permission RBAC

> **Architecture Case Study & Clean-Room Reference Implementation**  
> **NDA Notice:** This repository contains a clean-room reference implementation and architectural documentation written from scratch to illustrate patterns for physical Web NFC check-in, table rotation invariants, offline-resilient PWA mutation queues, and fine-grained RBAC. No proprietary client code, security rules, or venue data are included.

---

## Context & Engineering Problem

Physical hospitality and tournament venues face unreliable Wi-Fi, rapid player turnover across tables, and strict operational roles:
- **Hardware-assisted check-in:** Staff tap physical NFC member cards via the browser **Web NFC API** to seat players quickly without manual typing errors.
- **Unified authorization across layers:** Frontend navigation, real-time document listeners, and serverless mutations must enforce an identical **27-permission RBAC matrix** across venue staff, scorekeepers, cashiers, and guests.
- **Offline resilience & scoring integrity:** When venue Wi-Fi fluctuates, score submissions must queue deterministically in **IndexedDB** without losing causal order or duplicating mutations, while every recorded table round obeys strict zero-sum accounting invariants.

---

## Reference System Architecture

```mermaid
flowchart LR
  subgraph ClientPWA["Venue Tablet PWA (Nuxt 4 + Vue 3 + Pinia)"]
    NFC["Web NFC Card Reader"]
    RBAC_UI["27-Permission UI Guard"]
    ENG["Table Rotation & Zero-Sum Validator"]
    OUTBOX["IndexedDB Offline Outbox"]
  end

  subgraph RealtimeCloud["Real-Time Sync & Serverless Validation"]
    RULES["Document Security Rules (RBAC)"]
    FN["Serverless Function (Atomic Commit)"]
    STREAM["Realtime Snapshot Stream"]
    BOARD["Public Live Leaderboard"]
  end

  NFC --> ENG
  RBAC_UI --> ENG
  ENG -->|"Offline / Online Queue"| OUTBOX
  OUTBOX -->|"Idempotent Replay"| FN
  FN --> RULES
  RULES --> STREAM
  STREAM --> BOARD
```

---

## Offline Outbox & Sync Flow

```mermaid
sequenceDiagram
  participant Staff as Table Tablet
  participant Outbox as OfflineOutboxQueue
  participant Server as Cloud Commit Endpoint

  Staff->>Outbox: Enqueue score mutation (mutationId, tableId, seq)
  alt Network offline
    Outbox-->>Staff: Queued locally (pending count +1)
  else Network restored
    Outbox->>Server: Drain mutations in causal sequence order
    alt Transient error
      Outbox->>Outbox: Schedule exponential backoff retry
    else Committed or duplicate mutationId
      Outbox->>Outbox: Mark synced & remove from pending queue
    end
  end
```

---

## Repository Structure

```text
├── README.md
├── package.json
├── tsconfig.json
└── src/
    ├── types.ts               # Venue roles, 27 permissions, NFC payloads, table & queue types
    ├── rbacMatrix.ts          # Single-source-of-truth 27-permission policy evaluator
    ├── tableRotationEngine.ts # Web NFC parser, 4-seat rotation, zero-sum score validation
    └── offlineOutboxQueue.ts  # Idempotent FIFO-per-table offline sync & retry queue
└── tests/
    └── venue.test.ts          # Unit tests covering RBAC, rotation, NFC & offline replay
```

---

## Running Verification Locally

Requires **Node.js >= 22.6**:

```bash
npm test
npm run typecheck
```
