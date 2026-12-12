import type { OutboxMutation } from './types.ts'

export interface QueueOptions {
  maxAttempts?: number
  baseBackoffMs?: number
}

/**
 * Clean-room offline mutation outbox modeling IndexedDB persistence semantics:
 * - Idempotent enqueue by mutationId
 * - Preserves causal sequence order per entityScopeKey (head-of-line blocking)
 * - Exponential retry backoff on transient transport failure
 */
export class OfflineOutboxQueue<TPayload = unknown> {
  private readonly items: OutboxMutation<TPayload>[] = []
  private readonly seenMutationIds = new Set<string>()
  private readonly maxAttempts: number
  private readonly baseBackoffMs: number

  constructor(options: QueueOptions = {}) {
    this.maxAttempts = options.maxAttempts ?? 4
    this.baseBackoffMs = options.baseBackoffMs ?? 1_000
  }

  public enqueue(
    mutationId: string,
    entityScopeKey: string,
    sequenceNumber: number,
    payload: TPayload,
    nowMs: number,
  ): boolean {
    if (this.seenMutationIds.has(mutationId)) {
      return false
    }

    this.seenMutationIds.add(mutationId)
    this.items.push({
      mutationId,
      entityScopeKey,
      sequenceNumber,
      createdAtMs: nowMs,
      attempts: 0,
      nextAttemptAtMs: nowMs,
      status: 'pending',
      payload,
    })

    this.items.sort((a, b) => a.sequenceNumber - b.sequenceNumber || a.createdAtMs - b.createdAtMs)
    return true
  }

  /**
   * Returns only the earliest unsynced mutation per entityScopeKey whose retry window
   * is ready, guaranteeing causal ordering even across offline reconnect bursts.
   */
  public getDispatchableHeadPerScope(nowMs: number): readonly OutboxMutation<TPayload>[] {
    const seenScopes = new Set<string>()
    const ready: OutboxMutation<TPayload>[] = []

    for (const item of this.items) {
      if (item.status === 'synced' || item.status === 'dead_letter') {
        continue
      }
      if (seenScopes.has(item.entityScopeKey)) {
        continue
      }
      seenScopes.add(item.entityScopeKey)

      if (item.status === 'pending' && item.nextAttemptAtMs <= nowMs) {
        ready.push({ ...item })
      }
    }

    return ready
  }

  public markSynced(mutationId: string): void {
    const target = this.items.find((i) => i.mutationId === mutationId)
    if (!target) {
      throw new Error(`Unknown mutationId "${mutationId}"`)
    }
    target.status = 'synced'
  }

  public markAttemptFailed(mutationId: string, nowMs: number): void {
    const target = this.items.find((i) => i.mutationId === mutationId)
    if (!target) {
      throw new Error(`Unknown mutationId "${mutationId}"`)
    }

    target.attempts += 1
    if (target.attempts >= this.maxAttempts) {
      target.status = 'dead_letter'
      return
    }

    const backoff = this.baseBackoffMs * 2 ** (target.attempts - 1)
    target.nextAttemptAtMs = nowMs + backoff
    target.status = 'pending'
  }

  public getPendingCount(): number {
    return this.items.filter(
      (i) => i.status === 'pending' || i.status === 'in_flight',
    ).length
  }

  public listAll(): readonly OutboxMutation<TPayload>[] {
    return this.items.map((i) => ({ ...i }))
  }
}
