<script setup lang="ts">
import { Download, RefreshCw, Trophy, WifiOff } from 'lucide-vue-next';
import { flushOfflineOutbox, venueState } from '../composables/useVenueState.ts';
</script>

<template>
  <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
    <!-- Offline Outbox Queue Inspector -->
    <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 lg:col-span-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <WifiOff class="h-4 w-4 text-amber-600" /> OfflineOutboxQueue (Causal FIFO)
          </h3>
          <p class="text-[11px] text-slate-500">
            Pending mutations: <strong>{{ venueState.pendingOutboxCount }}</strong> · Total history: {{ venueState.outboxItems.length }}
          </p>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
            @click="flushOfflineOutbox(true)"
          >
            Simulate Backoff Failure
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
            @click="flushOfflineOutbox(false)"
          >
            <RefreshCw class="h-3.5 w-3.5" /> Replay Queue
          </button>
        </div>
      </div>

      <div v-if="venueState.outboxItems.length === 0" class="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
        Switch the top Wi-Fi toggle to Offline and commit a round on Tab 1 to inspect outbox queuing &amp; retry backoff.
      </div>

      <div v-else class="space-y-2 max-h-[360px] overflow-y-auto">
        <div
          v-for="item in venueState.outboxItems"
          :key="item.mutationId"
          class="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs space-y-1"
        >
          <div class="flex items-center justify-between">
            <span class="font-mono font-bold text-slate-800">{{ item.mutationId }} (seq #{{ item.sequenceNumber }})</span>
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
              :class="
                item.status === 'synced'
                  ? 'bg-emerald-100 text-emerald-800'
                  : item.status === 'dead_letter'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
              "
            >
              {{ item.status }}
            </span>
          </div>
          <p class="text-[11px] text-slate-500">
            Scope: {{ item.entityScopeKey }} · Attempts: {{ item.attempts }} · Deltas: {{ JSON.stringify(item.payload.deltas) }}
          </p>
        </div>
      </div>
    </div>

    <!-- Public Leaderboard & Audit Feed -->
    <div class="space-y-5 lg:col-span-6">
      <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Trophy class="h-4 w-4 text-amber-500" /> Public Venue Standings (Guest Accessible)
          </h3>
          <a
            :href="`/api/audit/export.csv?role=${encodeURIComponent(venueState.activeRole)}&venues=${encodeURIComponent(venueState.assignedVenues.join(','))}&venueId=${encodeURIComponent(venueState.targetVenueId)}`"
            class="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Download class="h-3.5 w-3.5" /> Export Audit CSV
          </a>
        </div>

        <table class="w-full text-left text-xs">
          <thead>
            <tr class="border-b border-slate-100 text-[11px] uppercase text-slate-400">
              <th class="py-2">#</th>
              <th class="py-2">Member</th>
              <th class="py-2 text-right">Rounds</th>
              <th class="py-2 text-right">Points</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="(entry, i) in venueState.leaderboard" :key="entry.memberId">
              <td class="py-2.5 font-mono font-bold text-slate-500">{{ i + 1 }}</td>
              <td class="py-2.5 font-bold text-slate-900">{{ entry.name }}</td>
              <td class="py-2.5 text-right font-mono text-slate-600">{{ entry.sessionsPlayed }}</td>
              <td class="py-2.5 text-right font-mono font-extrabold text-emerald-700">{{ entry.totalPoints.toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
        <h3 class="text-sm font-extrabold text-slate-900">Server Authorization &amp; Round Audit Trail</h3>
        <div class="max-h-[200px] space-y-2 overflow-y-auto text-xs">
          <div
            v-for="log in venueState.auditLogs"
            :key="log.id"
            class="rounded-xl border px-3 py-2"
            :class="log.allowed ? 'border-slate-100 bg-slate-50' : 'border-rose-200 bg-rose-50'"
          >
            <div class="flex justify-between text-[11px] text-slate-400">
              <span class="font-bold" :class="log.allowed ? 'text-slate-700' : 'text-rose-700'">
                {{ log.action }} · role={{ log.actorRole }}
              </span>
              <span class="font-mono">{{ log.atIso.slice(11, 19) }}Z</span>
            </div>
            <p class="mt-0.5 text-slate-700">{{ log.detail }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
