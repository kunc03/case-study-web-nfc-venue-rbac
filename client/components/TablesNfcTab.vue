<script setup lang="ts">
import { ref } from 'vue';
import { Nfc, RotateCw, ShieldAlert } from 'lucide-vue-next';
import { dispatchRoundScore, tapNfcCard, venueState } from '../composables/useVenueState.ts';

const customUid = ref('04:A1:2B:C3:D4');
const customNdef = ref('https://venue.example/m/MEM-101');
const deltaE = ref(8000);
const deltaS = ref(-4000);
const deltaW = ref(-2000);
const deltaN = ref(-2000);
const rotateDealer = ref(true);

const WIND_GLYPH: Record<string, string> = {
  east: '東 EAST',
  south: '南 SOUTH',
  west: '西 WEST',
  north: '北 NORTH',
};

const QUICK_CARDS = [
  { label: 'Tap Kenji (MEM-101)', uid: '04:A1:2B:C3:D4', ndef: 'https://venue.example/m/MEM-101' },
  { label: 'Tap Yuki (MEM-102)', uid: '04:B2:3C:4D:5E', ndef: 'member:MEM-102' },
  { label: 'Tap Hana (MEM-103)', uid: '04:C3:4D:5E:6F', ndef: 'member:MEM-103' },
];

const submitScore = async (tableId: string) => {
  await dispatchRoundScore({
    tableId,
    deltas: [Number(deltaE.value), Number(deltaS.value), Number(deltaW.value), Number(deltaN.value)],
    rotateDealer: rotateDealer.value,
  });
};

const triggerNonZeroServerTest = async () => {
  const res = await fetch('/api/tables/round', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-actor-role': venueState.activeRole,
      'x-assigned-venues': venueState.assignedVenues.join(','),
      'x-target-venue': venueState.targetVenueId,
    },
    body: JSON.stringify({
      venueId: venueState.targetVenueId,
      mutationId: `bad-${Date.now()}`,
      tableId: venueState.tables[0]?.tableId || 'TBL-01',
      deltas: [5000, -1000, -1000, -1000],
      rotateDealer: true,
    }),
  });
  const json = await res.json();
  venueState.banner = { ok: false, text: `[HTTP ${res.status}] ${json.message}` };
};
</script>

<template>
  <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
    <!-- Left Column: Web NFC Check-In Station -->
    <div class="space-y-5 lg:col-span-5">
      <div class="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Nfc class="h-4 w-4 text-emerald-600" /> Web NFC &amp; Wedge Check-In Station
          </h3>
          <span class="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">1.5s Debounce</span>
        </div>

        <div class="grid grid-cols-1 gap-2">
          <button
            v-for="card in QUICK_CARDS"
            :key="card.uid"
            type="button"
            class="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-emerald-50 hover:border-emerald-300 cursor-pointer"
            @click="tapNfcCard(card.uid, card.ndef)"
          >
            <span>{{ card.label }}</span>
            <span class="font-mono text-[11px] text-emerald-700">{{ card.uid }}</span>
          </button>
        </div>

        <div class="space-y-2 border-t border-slate-100 pt-3 text-xs">
          <label class="block font-semibold text-slate-600">Custom Card UID Hex</label>
          <input v-model="customUid" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-950 px-3 py-2 font-mono text-emerald-300" />
          <label class="block font-semibold text-slate-600">NDEF Text / URL Payload</label>
          <input v-model="customNdef" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-700" />
          <button
            type="button"
            class="w-full rounded-xl bg-emerald-700 px-4 py-2 font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
            @click="tapNfcCard(customUid, customNdef)"
          >
            Simulate NFC Card Tap
          </button>
        </div>
      </div>

      <!-- Zero-Sum Scoring Form -->
      <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <RotateCw class="h-4 w-4 text-teal-600" /> Zero-Sum Hand Scorer &amp; Wind Rotate
          </h3>
        </div>
        <div class="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label class="block font-semibold text-slate-500">East Delta</label>
            <input v-model.number="deltaE" type="number" step="500" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono font-bold" />
          </div>
          <div>
            <label class="block font-semibold text-slate-500">South Delta</label>
            <input v-model.number="deltaS" type="number" step="500" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono font-bold" />
          </div>
          <div>
            <label class="block font-semibold text-slate-500">West Delta</label>
            <input v-model.number="deltaW" type="number" step="500" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono font-bold" />
          </div>
          <div>
            <label class="block font-semibold text-slate-500">North Delta</label>
            <input v-model.number="deltaN" type="number" step="500" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono font-bold" />
          </div>
        </div>

        <label class="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input v-model="rotateDealer" type="checkbox" class="rounded" />
          Rotate Dealer Seat Wind (&Sigma; = {{ deltaE + deltaS + deltaW + deltaN }})
        </label>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
            @click="submitScore(venueState.tables[0]?.tableId || 'TBL-01')"
          >
            {{ venueState.networkOnline ? 'Commit Round to TBL-01' : 'Queue Round to Outbox' }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            @click="triggerNonZeroServerTest"
          >
            <ShieldAlert class="h-3.5 w-3.5" /> Test Non-Zero Reject
          </button>
        </div>
      </div>
    </div>

    <!-- Right Column: 4-Seat Top-Down Felt Tables -->
    <div class="space-y-4 lg:col-span-7">
      <div
        v-for="table in venueState.tables"
        :key="table.tableId"
        class="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 p-6 text-white shadow-md space-y-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              {{ table.tableId }} · {{ table.venueId }}
            </span>
            <h3 class="mt-1 text-lg font-extrabold">Round {{ table.roundNumber }} · Dealer Index #{{ table.dealerIndex }}</h3>
          </div>
          <span class="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-xs">
            Table Sum: {{ table.seats.reduce((s, x) => s + x.points, 0).toLocaleString() }} pts
          </span>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div
            v-for="(seat, idx) in table.seats"
            :key="seat.memberId"
            class="rounded-xl border p-3.5 transition"
            :class="
              idx === table.dealerIndex
                ? 'border-amber-400 bg-amber-500/15'
                : 'border-white/15 bg-white/5'
            "
          >
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-bold tracking-wider uppercase text-emerald-300">{{ WIND_GLYPH[seat.seatWind] || seat.seatWind }}</span>
              <span v-if="idx === table.dealerIndex" class="rounded bg-amber-400 px-1.5 py-0.5 font-extrabold text-slate-950">DEALER</span>
            </div>
            <p class="mt-1 text-sm font-extrabold">{{ seat.memberId }}</p>
            <div class="mt-1 flex items-center justify-between text-xs text-slate-300">
              <span class="font-mono text-[11px]">{{ seat.cardUidHex }}</span>
              <span class="font-mono text-base font-extrabold text-white">{{ seat.points.toLocaleString() }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Checked-In Members Strip -->
      <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h3 class="text-sm font-extrabold text-slate-900">Floor Member Registry</h3>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
          <div
            v-for="m in venueState.members"
            :key="m.memberId"
            class="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
          >
            <div>
              <p class="font-bold text-slate-900">{{ m.name }}</p>
              <p class="font-mono text-[11px] text-slate-500">{{ m.memberId }} · {{ m.cardUidHex }}</p>
            </div>
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
              :class="m.checkedIn ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'"
            >
              {{ m.checkedIn ? 'Checked In' : 'Idle' }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
