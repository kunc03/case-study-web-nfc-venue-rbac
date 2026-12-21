<script setup lang="ts">
import { CheckCircle2, Lock, ShieldCheck, XCircle } from 'lucide-vue-next';
import { ALL_VENUE_PERMISSIONS, getRolePermissions } from '../../src/rbacMatrix.ts';
import type { VenuePermission, VenueRole } from '../../src/types.ts';
import { testPermissionGuard, venueState } from '../composables/useVenueState.ts';

const ROLES: VenueRole[] = ['owner', 'manager', 'floor_staff', 'scorekeeper', 'cashier', 'player_guest'];

const hasPerm = (role: VenueRole, perm: VenuePermission) => getRolePermissions(role).has(perm);
</script>

<template>
  <div class="space-y-6">
    <!-- Live Server Guard Test Panel -->
    <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <ShieldCheck class="h-4 w-4 text-emerald-600" /> Live 27-Permission RBAC &amp; Cross-Venue Server Guard Tester
          </h3>
          <p class="text-xs text-slate-500">
            Tests execute against <code>/api/rbac/check</code> calling <code>authorizeAction</code> with active role (<strong>{{ venueState.activeRole }}</strong>).
          </p>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
          @click="testPermissionGuard('checkin.nfc.tap')"
        >
          Test checkin.nfc.tap
        </button>
        <button
          type="button"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
          @click="testPermissionGuard('score.round.submit')"
        >
          Test score.round.submit
        </button>
        <button
          type="button"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
          @click="testPermissionGuard('venue.billing.manage')"
        >
          Test venue.billing.manage
        </button>
        <button
          type="button"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
          @click="testPermissionGuard('offline.outbox.force_purge')"
        >
          Test offline.outbox.force_purge
        </button>
        <button
          type="button"
          class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
          @click="testPermissionGuard('score.round.submit', 'venue-osaka')"
        >
          <Lock class="mr-1 inline h-3.5 w-3.5" /> Test Cross-Venue Attack (venue-osaka)
        </button>
      </div>
    </div>

    <!-- Full 27-Permission Matrix -->
    <div class="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
      <table class="w-full min-w-[680px] text-left text-xs">
        <thead>
          <tr class="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
            <th class="px-4 py-3 font-extrabold">Permission Key ({{ ALL_VENUE_PERMISSIONS.length }})</th>
            <th
              v-for="role in ROLES"
              :key="role"
              class="px-3 py-3 text-center font-extrabold"
              :class="role === venueState.activeRole ? 'bg-emerald-50 text-emerald-800' : ''"
            >
              {{ role }}
              <span class="block font-mono text-[10px] font-normal">({{ getRolePermissions(role).size }}/27)</span>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="perm in ALL_VENUE_PERMISSIONS" :key="perm" class="hover:bg-slate-50/70">
            <td class="px-4 py-2 font-mono font-semibold text-slate-800">{{ perm }}</td>
            <td
              v-for="role in ROLES"
              :key="role"
              class="px-3 py-2 text-center"
              :class="role === venueState.activeRole ? 'bg-emerald-50/40' : ''"
            >
              <CheckCircle2 v-if="hasPerm(role, perm)" class="mx-auto h-4 w-4 text-emerald-600" />
              <XCircle v-else class="mx-auto h-4 w-4 text-slate-300" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
