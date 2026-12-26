import { getSupabaseClient, isSupabaseConfigured } from "./supabaseClient.js";
import { DEFAULT_TRIP_SLUG } from "./router.js";

export const DEFAULT_TRIP_SEED = {
  id: "11111111-1111-4111-8111-111111111101",
  slug: DEFAULT_TRIP_SLUG,
  title: "重庆临时之旅",
  title_en: "Chongqing Trip",
  subtitle: "11月29日 – 12月6日 · 6人家庭慢游手账",
  subtitle_en: "Nov 29 – Dec 6, 2026 · Family Trip Guide (6 Guests)",
  destination: "重庆 Chongqing",
  start_date: "2026-11-29",
  end_date: "2026-12-06",
  default_currency: "CNY",
  home_currency: "MYR",
  exchange_rate: 1.59,
  public_fund_per_person: 1000,
  pin_code: "2026"
};

export const DEFAULT_MEMBERS_SEED = [
  { id: "22222222-2222-4222-8222-222222222201", trip_id: DEFAULT_TRIP_SEED.id, name: "Knee（团长）", display_name_en: "Knee (Lead)", role: "organizer", sort_order: 1 },
  { id: "22222222-2222-4222-8222-222222222202", trip_id: DEFAULT_TRIP_SEED.id, name: "爸爸", display_name_en: "Dad", role: "member", sort_order: 2 },
  { id: "22222222-2222-4222-8222-222222222203", trip_id: DEFAULT_TRIP_SEED.id, name: "妈妈", display_name_en: "Mom", role: "member", sort_order: 3 },
  { id: "22222222-2222-4222-8222-222222222204", trip_id: DEFAULT_TRIP_SEED.id, name: "旅伴 A", display_name_en: "Member A", role: "member", sort_order: 4 },
  { id: "22222222-2222-4222-8222-222222222205", trip_id: DEFAULT_TRIP_SEED.id, name: "旅伴 B", display_name_en: "Member B", role: "member", sort_order: 5 },
  { id: "22222222-2222-4222-8222-222222222206", trip_id: DEFAULT_TRIP_SEED.id, name: "旅伴 C", display_name_en: "Member C", role: "member", sort_order: 6 }
];

const ALL_DEFAULT_MEMBER_IDS = DEFAULT_MEMBERS_SEED.map((m) => m.id);

export const DEFAULT_EXPENSES_SEED = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    section: "pre",
    title: "往返机票（6人 · 海南航空 PEN ⇄ CKG）",
    amount: 8934,
    unitAmount: 1489,
    splitMode: "total",
    headcount: 6,
    currency: "MYR",
    category: "flight",
    paidBy: "22222222-2222-4222-8222-222222222201",
    splitAmong: [...ALL_DEFAULT_MEMBER_IDS],
    usePool: false,
    note: "6人往返机票总计",
    photo: ""
  },
  {
    id: "44444444-4444-4444-8444-444444444402",
    section: "pre",
    title: "重庆住宿（湖广·富山江景美宿 6晚）",
    amount: 1968.9,
    unitAmount: 328.15,
    splitMode: "total",
    headcount: 6,
    currency: "MYR",
    category: "stay",
    paidBy: "22222222-2222-4222-8222-222222222201",
    splitAmong: [...ALL_DEFAULT_MEMBER_IDS],
    usePool: false,
    note: "三居室整套民宿 11/30–12/6（6晚总计）",
    photo: ""
  },
  {
    id: "44444444-4444-4444-8444-444444444403",
    section: "pre",
    title: "全家旅行保险",
    amount: 267.6,
    unitAmount: 44.6,
    splitMode: "per_person",
    headcount: 6,
    currency: "MYR",
    category: "insurance",
    paidBy: "22222222-2222-4222-8222-222222222202",
    splitAmong: [...ALL_DEFAULT_MEMBER_IDS],
    usePool: false,
    note: "每位 RM 44.60 × 6 位",
    photo: ""
  },
  {
    id: "44444444-4444-4444-8444-444444444404",
    section: "pre",
    title: "包车费用（2天1夜 · 龚滩古镇 & 武隆）",
    amount: 2531,
    unitAmount: 421.83,
    splitMode: "total",
    headcount: 6,
    currency: "CNY",
    category: "transport",
    paidBy: "22222222-2222-4222-8222-222222222201",
    splitAmong: [...ALL_DEFAULT_MEMBER_IDS],
    usePool: true,
    note: "12/2–12/3 两天一夜包车总计（从公费扣除）",
    photo: ""
  },
  {
    id: "44444444-4444-4444-8444-444444444405",
    section: "pre",
    title: "龚滩古镇住宿（12月2日 1晚）",
    amount: 535.93,
    unitAmount: 89.32,
    splitMode: "total",
    headcount: 6,
    currency: "CNY",
    category: "stay",
    paidBy: "22222222-2222-4222-8222-222222222201",
    splitAmong: [...ALL_DEFAULT_MEMBER_IDS],
    usePool: true,
    note: "12月2日龚滩古镇夜宿房费（从公费扣除）",
    photo: ""
  }
];

function storageKey(prefix, slug) {
  return `cq_trip_v2_${prefix}_${slug || DEFAULT_TRIP_SLUG}`;
}

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function generateUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeExpenseFromDb(row, fallbackMemberIds = ALL_DEFAULT_MEMBER_IDS) {
  const splitAmong = Array.isArray(row.split_among) && row.split_among.length
    ? row.split_among
    : Array.isArray(row.splitAmong) && row.splitAmong.length
    ? row.splitAmong
    : [...fallbackMemberIds];
  const amount = Number(row.amount) || 0;
  const hc = Math.max(1, splitAmong.length || Number(row.headcount) || 6);
  return {
    id: row.id,
    section: row.section || "day1",
    title: row.title || "",
    amount,
    unitAmount: Number(row.unit_amount ?? row.unitAmount) || amount / hc,
    splitMode: row.split_mode || row.splitMode || "total",
    headcount: hc,
    currency: (row.currency || "CNY").toUpperCase(),
    category: row.category || "food",
    paidBy: row.paid_by || row.paidBy || fallbackMemberIds[0] || "",
    splitAmong,
    usePool: typeof row.use_pool === "boolean" ? row.use_pool : Boolean(row.usePool),
    note: row.note || "",
    photo: row.receipt_url || row.photo || ""
  };
}

export function normalizeItineraryFromDb(row) {
  return {
    id: row.id,
    dayNumber: Number(row.day_number ?? row.dayNumber ?? 0),
    time: row.time_slot ?? row.time ?? "",
    title: row.title || "",
    desc: row.description ?? row.desc ?? "",
    locationName: row.location_name ?? row.locationName ?? "",
    mapQuery: row.map_query ?? row.mapQuery ?? "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    metro: row.metro_info ?? row.metro ?? null,
    tip: row.tip || "",
    isNature: Boolean(row.is_nature ?? row.isNature),
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? 0)
  };
}

export function extractStaticItineraryItems(staticDays = []) {
  const items = [];
  staticDays.forEach((d) => {
    (d.timeline || []).forEach((step, idx) => {
      items.push({
        id: step.id || `static-day${d.day}-item${idx + 1}`,
        dayNumber: d.day,
        time: step.time || "",
        title: step.title || "",
        desc: step.desc || "",
        locationName: step.locationName || "",
        mapQuery: step.mapQuery || "",
        tags: Array.isArray(step.tags) ? step.tags : [],
        metro: step.metro || null,
        tip: step.tip || "",
        isNature: Boolean(step.isNature),
        sortOrder: idx + 1
      });
    });
  });
  return items;
}

export async function loadTripBundle(slug, staticDays = []) {
  const targetSlug = (slug || DEFAULT_TRIP_SLUG).trim();
  const supabase = getSupabaseClient();

  if (supabase) {
    try {
      const { data: trip, error: tripErr } = await supabase
        .from("trips")
        .select("*")
        .eq("slug", targetSlug)
        .maybeSingle();

      if (tripErr) throw tripErr;
      if (!trip) {
        return { notFound: true, slug: targetSlug, mode: "supabase" };
      }

      const [membersRes, itinRes, expRes] = await Promise.all([
        supabase.from("members").select("*").eq("trip_id", trip.id).order("sort_order", { ascending: true }),
        supabase
          .from("itinerary_items")
          .select("*")
          .eq("trip_id", trip.id)
          .order("day_number", { ascending: true })
          .order("sort_order", { ascending: true }),
        supabase.from("expenses").select("*").eq("trip_id", trip.id).order("created_at", { ascending: true })
      ]);

      if (membersRes.error) throw membersRes.error;
      if (itinRes.error) throw itinRes.error;
      if (expRes.error) throw expRes.error;

      const members = (membersRes.data || []).length ? membersRes.data : [...DEFAULT_MEMBERS_SEED];
      const memberIds = members.map((m) => m.id);
      const itineraryItems = (itinRes.data || []).map(normalizeItineraryFromDb);
      const expenses = (expRes.data || []).map((r) => normalizeExpenseFromDb(r, memberIds));

      return {
        notFound: false,
        slug: targetSlug,
        mode: "supabase",
        trip,
        members,
        itineraryItems,
        expenses
      };
    } catch (err) {
      console.warn("[TripRepo] Supabase load failed, falling back to local data:", err?.message || err);
      // Graceful fallback only for default showcase slug
      if (targetSlug !== DEFAULT_TRIP_SLUG) {
        return { notFound: true, slug: targetSlug, mode: "local_error", error: err?.message || String(err) };
      }
    }
  }

  // Local / Demo Static Fallback (when Supabase env vars are not set)
  if (targetSlug !== DEFAULT_TRIP_SLUG) {
    return { notFound: true, slug: targetSlug, mode: "local" };
  }

  const savedMeta = safeReadJson(storageKey("meta", targetSlug), {});
  const trip = { ...DEFAULT_TRIP_SEED, ...savedMeta };
  const members = safeReadJson(storageKey("members", targetSlug), DEFAULT_MEMBERS_SEED);
  const memberIds = members.map((m) => m.id);

  const savedItin = safeReadJson(storageKey("itinerary", targetSlug), null);
  const itineraryItems = Array.isArray(savedItin)
    ? savedItin.map(normalizeItineraryFromDb)
    : extractStaticItineraryItems(staticDays);

  const savedExpenses = safeReadJson(storageKey("expenses", targetSlug), null);
  const expenses = Array.isArray(savedExpenses)
    ? savedExpenses.map((e) => normalizeExpenseFromDb(e, memberIds))
    : DEFAULT_EXPENSES_SEED.map((e) => normalizeExpenseFromDb(e, memberIds));

  return {
    notFound: false,
    slug: targetSlug,
    mode: isSupabaseConfigured() ? "local_fallback" : "local",
    trip,
    members,
    itineraryItems,
    expenses
  };
}

export async function verifyTripPin({ mode, trip, pin }) {
  const cleanPin = String(pin || "").trim();
  if (!/^\d{4}$/.test(cleanPin)) return false;

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      try {
        const { data, error } = await supabase.rpc("verify_trip_pin", {
          p_trip_id: trip.id,
          p_pin: cleanPin
        });
        if (!error && typeof data === "boolean") return data;
      } catch {
        // fallback to direct trip.pin_code comparison
      }
    }
  }

  return cleanPin === String(trip?.pin_code || "2026");
}

export async function saveItineraryItem({ mode, trip, currentItems, item }) {
  const isEdit = Boolean(item.id);
  const nextId = item.id || generateUuid();
  const normalized = normalizeItineraryFromDb({
    ...item,
    id: nextId
  });

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      const dbRow = {
        id: normalized.id,
        trip_id: trip.id,
        day_number: normalized.dayNumber,
        time_slot: normalized.time,
        title: normalized.title,
        description: normalized.desc,
        location_name: normalized.locationName,
        map_query: normalized.mapQuery,
        tags: normalized.tags,
        metro_info: normalized.metro,
        tip: normalized.tip,
        is_nature: normalized.isNature,
        sort_order: normalized.sortOrder
      };
      const { error } = await supabase.from("itinerary_items").upsert(dbRow, { onConflict: "id" });
      if (error) throw error;
    }
  }

  const next = [...currentItems];
  const idx = next.findIndex((x) => x.id === normalized.id);
  if (isEdit && idx >= 0) next[idx] = normalized;
  else next.push(normalized);

  next.sort((a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder);
  safeWriteJson(storageKey("itinerary", trip.slug), next);
  return next;
}

export async function deleteItineraryItem({ mode, trip, currentItems, itemId }) {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      const { error } = await supabase.from("itinerary_items").delete().eq("id", itemId).eq("trip_id", trip.id);
      if (error) throw error;
    }
  }

  const next = currentItems.filter((x) => x.id !== itemId);
  safeWriteJson(storageKey("itinerary", trip.slug), next);
  return next;
}

export async function reorderDayItineraryItems({ mode, trip, currentItems, dayNumber, orderedIds }) {
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
  const next = currentItems.map((item) =>
    item.dayNumber === dayNumber && orderMap.has(item.id)
      ? { ...item, sortOrder: orderMap.get(item.id) }
      : item
  );
  next.sort((a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder);

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      await Promise.all(
        orderedIds.map((id, idx) =>
          supabase
            .from("itinerary_items")
            .update({ sort_order: idx + 1 })
            .eq("id", id)
            .eq("trip_id", trip.id)
        )
      );
    }
  }

  safeWriteJson(storageKey("itinerary", trip.slug), next);
  return next;
}

export async function saveExpenseRecord({ mode, trip, members, currentExpenses, record }) {
  const memberIds = (members || []).map((m) => m.id);
  const nextId = record.id || generateUuid();
  const normalized = normalizeExpenseFromDb({ ...record, id: nextId }, memberIds);

  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      const dbRow = {
        id: normalized.id,
        trip_id: trip.id,
        section: normalized.section,
        title: normalized.title,
        amount: normalized.amount,
        unit_amount: normalized.unitAmount,
        split_mode: normalized.splitMode,
        currency: normalized.currency,
        category: normalized.category,
        paid_by: normalized.paidBy || null,
        split_among: normalized.splitAmong,
        use_pool: normalized.usePool,
        note: normalized.note,
        receipt_url: normalized.photo
      };
      const { error } = await supabase.from("expenses").upsert(dbRow, { onConflict: "id" });
      if (error) throw error;
    }
  }

  const next = [...currentExpenses];
  const idx = next.findIndex((x) => x.id === normalized.id);
  if (idx >= 0) next[idx] = normalized;
  else next.push(normalized);

  safeWriteJson(storageKey("expenses", trip.slug), next);
  return next;
}

export async function deleteExpenseRecord({ mode, trip, currentExpenses, expenseId }) {
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      const { error } = await supabase.from("expenses").delete().eq("id", expenseId).eq("trip_id", trip.id);
      if (error) throw error;
    }
  }

  const next = currentExpenses.filter((x) => x.id !== expenseId);
  safeWriteJson(storageKey("expenses", trip.slug), next);
  return next;
}

export async function updateTripSettings({ mode, trip, patch }) {
  const nextTrip = { ...trip, ...patch };
  if (mode === "supabase") {
    const supabase = getSupabaseClient();
    if (supabase && trip?.id) {
      const { error } = await supabase.from("trips").update(patch).eq("id", trip.id);
      if (error) throw error;
    }
  }
  safeWriteJson(storageKey("meta", trip.slug), {
    exchange_rate: nextTrip.exchange_rate,
    public_fund_per_person: nextTrip.public_fund_per_person
  });
  return nextTrip;
}

export function subscribeTripRealtime({ mode, tripId, onChange }) {
  if (mode !== "supabase" || !tripId) return () => {};
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};

  const channel = supabase
    .channel(`trip-live-${tripId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "itinerary_items", filter: `trip_id=eq.${tripId}` },
      () => onChange("itinerary")
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "expenses", filter: `trip_id=eq.${tripId}` },
      () => onChange("expenses")
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "members", filter: `trip_id=eq.${tripId}` },
      () => onChange("members")
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
