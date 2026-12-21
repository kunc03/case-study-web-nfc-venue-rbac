<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { LayoutGrid, Shield, Trophy, Wifi, WifiOff } from 'lucide-vue-next';
import type { VenueRole } from '../src/types.ts';
import { fetchVenueWorkspace, venueState } from './composables/useVenueState.ts';
import TablesNfcTab from './components/TablesNfcTab.vue';
import RbacMatrixTab from './components/RbacMatrixTab.vue';
import OutboxLeaderboardTab from './components/OutboxLeaderboardTab.vue';

const activeTab = ref<'tables' | 'rbac' | 'outbox'>('tables');
const roles: VenueRole[] = ['owner', 'manager', 'floor_staff', 'scorekeeper', 'cashier', 'player_guest'];

onMounted(() => {
  void fetchVenueWorkspace();
});
</script>

<template>
  <div class="min-h-screen bg-stone-50 text-slate-900 flex flex-col">
    <header class="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
        <img src="/logo-jadetile.svg" alt="JadeTile Club Suite" class="h-10 w-auto" />

        <nav class="flex flex-wrap gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
            :class="activeTab === 'tables' ? 'bg-emerald-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
            @click="activeTab = 'tables'"
          >
            <LayoutGrid class="h-3.5 w-3.5" /> 1. NFC &amp; Tables
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
            :class="activeTab === 'rbac' ? 'bg-emerald-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
            @click="activeTab = 'rbac'"
          >
            <Shield class="h-3.5 w-3.5" /> 2. 27-Perm RBAC Matrix
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
            :class="activeTab === 'outbox' ? 'bg-emerald-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
            @click="activeTab = 'outbox'"
          >
            <Trophy class="h-3.5 w-3.5" /> 3. Outbox &amp; Standings
          </button>
        </nav>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <select
            v-model="venueState.activeRole"
            class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-800"
          >
            <option v-for="r in roles" :key="r" :value="r">Role: {{ r }}</option>
          </select>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold cursor-pointer"
            :class="
              venueState.networkOnline
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-300 bg-amber-100 text-amber-900'
            "
            @click="venueState.networkOnline = !venueState.networkOnline"
          >
            <Wifi v-if="venueState.networkOnline" class="h-3.5 w-3.5" />
            <WifiOff v-else class="h-3.5 w-3.5" />
            {{ venueState.networkOnline ? 'Wi-Fi Online' : `Offline (${venueState.pendingOutboxCount} queued)` }}
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-7 space-y-5">
      <div
        v-if="venueState.banner"
        class="rounded-xl border px-4 py-3 text-xs font-semibold"
        :class="
          venueState.banner.ok
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-rose-200 bg-rose-50 text-rose-900'
        "
      >
        {{ venueState.banner.text }}
      </div>

      <TablesNfcTab v-if="activeTab === 'tables'" />
      <RbacMatrixTab v-else-if="activeTab === 'rbac'" />
      <OutboxLeaderboardTab v-else />
    </main>

    <footer class="border-t border-slate-200 bg-white py-4 text-center text-[11px] text-slate-500">
      JadeTile Club Suite &middot; Web NFC Venue Check-In, 27-Permission RBAC &amp; Causal Offline Sync (Synthetic Demo)
    </footer>
  </div>
</template>
