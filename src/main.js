/* ==========================================================================
   Multi-Trip Interactive Travel Template (Supabase + Static Fallback)
   ========================================================================== */
import "../styles.css";
import {
  DEFAULT_TRIP_SLUG,
  parseTripRoute,
  syncBrowserRoute
} from "./lib/router.js";
import {
  DEFAULT_TRIP_SEED,
  DEFAULT_MEMBERS_SEED,
  DEFAULT_EXPENSES_SEED,
  loadTripBundle,
  verifyTripPin,
  saveItineraryItem,
  deleteItineraryItem,
  reorderDayItineraryItems,
  saveExpenseRecord,
  deleteExpenseRecord,
  updateTripSettings,
  subscribeTripRealtime,
  extractStaticItineraryItems
} from "./lib/tripRepository.js";
import {
  getSavedMemberId,
  saveMemberId,
  getMemberDisplayName,
  renderMemberHeaderPill,
  openMemberPickerModal,
  closeMemberPickerModal
} from "./components/memberIdentity.js";
import {
  isPinUnlockedInSession,
  setPinUnlockedInSession,
  openPinModal,
  closePinModal,
  openItineraryItemModal,
  closeItineraryItemModal
} from "./components/pinEditMode.js";
import {
  renderSettlementPanel,
  populateExpenseMemberControls,
  getCheckedSplitAmongIds
} from "./components/settlementView.js";
import { toHomeCurrencyMyr } from "./lib/settlement.js";

/* Multi-trip runtime state */
let activeTripSlug = DEFAULT_TRIP_SLUG;
let activeTripMode = "local"; // "supabase" | "local" | "local_fallback"
let activeTrip = { ...DEFAULT_TRIP_SEED };
let activeMembers = [...DEFAULT_MEMBERS_SEED];
let activeItineraryItems = [];
let currentMemberId = "";
let isEditModeUnlocked = false;
let unsubscribeTripRealtime = () => {};

function buildAmapUrl(keyword) {
  return `https://www.amap.com/ssr/search?query_type=TQUERY&query=${encodeURIComponent(keyword)}&city=500000`;
}

/* WGS-84 转 GCJ-02（让标准经纬度精准贴合高德中文底图） */
function wgs84ToGcj02(lat, lng) {
  const PI = Math.PI;
  const a = 6378245.0;
  const ee = 0.00669342162296594323;
  const transformLat = (x, y) => {
    let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
    ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
    ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
    return ret;
  };
  const transformLng = (x, y) => {
    let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
    ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
    ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
    return ret;
  };
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - ee * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((a * (1 - ee)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((a / sqrtMagic) * Math.cos(radLat) * PI);
  return [lat + dLat, lng + dLng];
}

/* ==========================================================================
   Lucide Icons (stroke-width="1.5", zero Emoji UI icons, offline-ready)
   ========================================================================== */
const LUCIDE_ICONS = {
  "cloud-sun": `<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>`,
  "calendar-days": `<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>`,
  "luggage": `<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14"/><path d="M10 20h4"/><circle cx="16" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>`,
  "wallet": `<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>`,
  "languages": `<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>`,
  "plane": `<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>`,
  "clock": `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`,
  "check": `<path d="M20 6 9 17l-5-5"/>`,
  "check-circle-2": `<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>`,
  "map-pin": `<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>`,
  "map": `<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>`,
  "copy": `<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>`,
  "home": `<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`,
  "train-front": `<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>`,
  "moon": `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`,
  "bed-double": `<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>`,
  "users": `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
  "utensils": `<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>`,
  "utensils-crossed": `<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7"/><path d="m2.1 21.8 6.4-6.3"/><path d="m19 5-7 7"/>`,
  "wifi": `<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>`,
  "snowflake": `<line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>`,
  "package": `<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/>`,
  "bookmark": `<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>`,
  "chevron-down": `<path d="m6 9 6 6 6-6"/>`,
  "chevron-left": `<path d="m15 18-6-6 6-6"/>`,
  "chevron-right": `<path d="m9 18 6-6-6-6"/>`,
  "list-checks": `<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>`,
  "leaf": `<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>`,
  "flame": `<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>`,
  "shield-check": `<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>`,
  "plus": `<path d="M5 12h14"/><path d="M12 5v14"/>`,
  "refresh-cw": `<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>`,
  "rotate-ccw": `<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>`,
  "cloud": `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>`,
  "landmark": `<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>`,
  "pencil": `<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>`,
  "info": `<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`,
  "arrow-up": `<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>`,
  "arrow-down": `<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>`,
  "arrow-right": `<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>`,
  "x": `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
  "user": `<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>`,
  "receipt": `<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>`,
  "car": `<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>`,
  "ticket": `<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>`,
  "shopping-bag": `<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>`,
  "camera": `<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>`,
  "image": `<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>`,
  "alert-triangle": `<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>`,
  "sun": `<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>`,
  "sunrise": `<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>`,
  "cloud-rain": `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>`,
  "cloud-lightning": `<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>`,
  "lightbulb": `<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>`,
  "file-text": `<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>`,
  "credit-card": `<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>`,
  "smartphone": `<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>`,
  "shirt": `<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>`,
  "footprints": `<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>`,
  "battery-charging": `<path d="M15 7h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2"/><path d="M6 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1"/><path d="m11 7-3 5h4l-3 5"/><line x1="22" x2="22" y1="11" y2="13"/>`,
  "plug": `<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>`,
  "umbrella": `<path d="M22 12a10.06 10.06 1 0 0-20 0Z"/><path d="M12 12v8a2 2 0 0 0 4 0"/><path d="M12 2v1"/>`,
  "pill": `<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>`,
  "cup-soda": `<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>`,
  "backpack": `<path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M8 10h8"/><path d="M8 18h8"/><path d="M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>`,
  "sparkles": `<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>`,
  "navigation": `<polygon points="3 11 22 2 13 21 11 13 3 11"/>`,
  "lock": `<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`,
  "unlock": `<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>`,
  "trash-2": `<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>`,
  "globe": `<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>`,
  "settings": `<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>`
};

function lucideIcon(name, extraClass = "") {
  const inner = LUCIDE_ICONS[name] || LUCIDE_ICONS.info;
  const cls = extraClass ? `lucide-icon ${extraClass}` : "lucide-icon";
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}

function hydrateLucideIcons(root = document) {
  root.querySelectorAll("i[data-lucide]").forEach((el) => {
    const name = el.getAttribute("data-lucide");
    const extraClass = el.className || "";
    const wrapper = document.createElement("span");
    wrapper.innerHTML = lucideIcon(name, extraClass);
    const svg = wrapper.firstElementChild;
    if (svg) el.replaceWith(svg);
  });
}

/* ==========================================================================
   中 / 英文界面切换（系统界面全切换 + 知名地标/地址自动中英文对照）
   ========================================================================== */
const STORAGE_KEY_LANG = "cq2026_lang_v1";
let currentLang = "zh";

function isEn() {
  return currentLang === "en";
}

const I18N_UI = {
  zh: {
    pageTitle: "重庆临时之旅 · 资讯·行程·行李·账本",
    brandBadge: "重庆",
    brandText: "重庆临时之旅",
    fontLabel: "字号",
    fontLarge: "大",
    fontMedium: "中",
    fontSmall: "小",
    tabInfo: "资讯",
    tabItinerary: "行程",
    tabPacking: "行李",
    tabLedger: "账本",
    weatherHeading: "行程沿途天气预报",
    weatherDesc: "按每日所在地点自动显示（槟城 · 海口 · 重庆 · 龚滩古镇 · 武隆仙女山），每 2 小时（06:00 – 24:00）查看温度曲线与晴雨。",
    weatherLoading: "加载预报中...",
    flightsHeading: "往返航班资讯",
    flightsDesc: "海南航空联程往返（槟城 PEN ⇄ 海口 HAK ⇄ 重庆 CKG），两程海口中转均<strong>行李直挂，无需提取及重新托运</strong>。",
    flightDepartBadge: "去程 · 出发",
    flightDepartDate: "11月29日（周日）",
    flightDepartTotal: "总耗时 17小时30分",
    flightReturnBadge: "返程 · 回程",
    flightReturnDate: "12月6日（周日）",
    flightReturnTotal: "总耗时 8小时35分",
    hu478: "海南航空 HU478",
    hu478Meta: "波音 737 MAX 8 · 飞行 3h 25m",
    hu7271: "海南航空 HU7271",
    hu7271Meta: "波音 737-800 · 飞行 2h 15m",
    hu7172: "海南航空 HU7172",
    hu7172Meta: "波音 737-800 · 飞行 2h 10m",
    hu477: "海南航空 HU477",
    hu477Meta: "波音 737 MAX 8 · 预计飞行 3h 10m",
    nov30Short: "11月30日",
    airportPen: "槟城国际机场",
    airportHak: "海口美兰国际机场 T2",
    airportCkg: "重庆江北国际机场 T3",
    transferOutTitle: "海口美兰 T2 中转 11小时50分",
    transferBackTitle: "海口美兰 T2 中转 3小时15分",
    transferBag: "行李直挂，无需提取及重新托运",
    returnLegLabel: "回程",
    amapCkgBtn: "高德地图看江北机场 T3",
    copyCkgBtn: "复制接机航站楼",
    flightReminder: "送机提醒：12月6日早上请提前出发，务必前往 <strong>重庆江北国际机场 T3 航站楼</strong> 值机。",
    stayHeading: "我们的重庆住宿",
    stayDesc: "位于解放碑 / 湖广会馆片区，整套三居室含冰箱，适合 6 人一家舒舒服服连住 6 晚。",
    stayBadge: "已预订 · 连住 6 晚",
    stayAddress: "地址：重庆市渝中区解放东路湖广印巷1号",
    stayMetro: "最近地铁站：<strong>小什字站</strong>（<span class=\"line-chip line-1\">1号线</span> / <span class=\"line-chip line-6\">6号线</span>，步行约 290 米 / 5 分钟）",
    stayCheckinDate: "11月30日（周一）",
    stayCheckinSub: "入住时间 14:00–05:00",
    stayNights: "6 晚",
    stayCheckoutDate: "12月6日（周日）",
    stayCheckoutSub: "12:00 前退房",
    stayRoomTitle: "房型：三居室山景整套民宿（含冰箱）· 3 Bedrooms (1 unit)",
    stayTagGuests: "6 位成人",
    stayTagBeds: "3 张大床（3 Queen Beds）",
    stayTagMeals: "不含餐",
    stayTagWifi: "免费 Wi-Fi",
    stayTagAc: "免费空调",
    stayTagAppliances: "冰箱 · 吹风机",
    amapStayBtn: "在高德地图中打开民宿位置",
    copyStayBtn: "复制民宿名称与地址",
    extraRefTitle: "更多出行参考（景点预约清单 · 美食指南 · 避坑贴士）",
    extraRefHint: "点此展开",
    resHeading: "景点预约倒计时与清单",
    resDesc: "按 11月30日抵达重庆自动换算建议预约日期，勾选会自动保存。",
    resDateLabel: "抵达重庆日期：",
    resResetBtn: "重置为11/30",
    foodHeading: "长辈友好美食与小吃指南",
    foodDesc: "区分「不辣/温和家常菜」与「地道老火锅/解辣小吃」，点按钮可直接高德地图搜店。",
    foodFilterAll: "全部推荐",
    foodFilterMild: "不辣 / 温和家常菜",
    foodFilterSpicy: "地道老火锅与解辣小吃",
    tipsHeading: "避坑与出行安全贴士",
    itinHeading: "每日行程安排",
    itinDesc: "点击下方<strong>日期标签</strong>查看当天行程；某天结束后点右上角<strong>完成勾选图标</strong>隐藏，下次打开或刷新就会直接显示下一天。",
    prevDayBtn: "上一天",
    nextDayBtn: "下一天",
    packHeading: "必带行李清单",
    packDesc: "出发前对照逐项打勾，勾选状态会自动保存。重庆 11 月底至 12 月初湿冷微凉，武隆山区温度更低，记得带足保暖衣物。",
    packFilterAll: "全部",
    packFilterTodo: "未打包",
    packFilterDone: "已打包",
    packInputPlaceholder: "还要带什么？输入物品名称添加...",
    packAddBtn: "添加行李",
    ledgerHeading: "重庆共享记账本",
    ledgerDesc: "所有增删改与账单照片都会<strong>实时上传云端</strong>，大家打开网站即可共同查看与记账，支持按<strong>总数</strong>或<strong>每位</strong>输入。",
    ledgerRefreshBtn: "刷新同步",
    ledgerExportBtn: "复制汇总",
    poolTitle: "旅游公费账户（人民币）",
    poolEditBtn: "调整公费",
    poolPerPersonLabel: "每人交公费 (RM)：",
    poolSaveBtn: "保存公费并同步云端",
    poolBalanceLabel: "当前公费剩余（人民币）",
    poolTotalLabel: "公费总存入",
    poolSpentLabel: "公费已扣除",
    poolNote: "包车、龚滩古镇住宿、之后加入的门票以及每天每餐开销均自动从公费扣除（以 1 RM = <strong id=\"poolRateEcho\">1.59</strong> ¥ 换算）。",
    totalCnyLabel: "人民币总支出 (CNY)",
    totalMyrLabel: "马币总支出 (MYR)",
    totalCombinedLabel: "全程总花费约合",
    preTripSubLabel: "出发前小计：",
    dailySubLabel: "每日开销小计：",
    rateLabel: "汇率 1 RM =",
    footerTitle: "祝大家重庆临时之旅平安顺心、吃得开心、玩得轻松！",
    footerNote: "温馨提示：账本记录与账单照片已同步云端，大家增删实时共看；行李勾选保存在当前设备浏览器中；航班、天气与景点信息以出行当日为准。",
    backTopBtn: "回到页面顶部",
    modalSectionLabel: "记在哪一栏",
    optPre: "出发前费用（航班/住宿/保险/包车/门票等）",
    optDay0: "出发日 · 11月29日（周日）海口转机",
    optDay1: "Day 1 · 11月30日（周一）解放碑 · 洪崖洞 · 千厮门大桥",
    optDay2: "Day 2 · 12月1日（周二）朝天门市场 · 广场 · 游船",
    optDay3: "Day 3 · 12月2日（周三）龚滩古镇 · 乌江画廊",
    optDay4: "Day 4 · 12月3日（周四）仙女山 · 天生三桥",
    optDay5: "Day 5 · 12月4日（周五）石灰市菜市场 · 解放碑 · 李子坝 · 观音桥",
    optDay6: "Day 6 · 12月5日（周六）白象居 · 长江索道 · 下浩里 · 长嘉汇",
    optDay7: "Day 7 · 12月6日（周日）机场回家",
    modalTitleLabel: "消费项目",
    modalTitlePlaceholder: "例如：德福火锅、景点门票、包车费",
    modalPoolLabel: "扣款方式",
    modalPoolYes: "从公费扣除",
    modalPoolNo: "各自另付（不扣公费）",
    modalSplitLabel: "输入方式",
    modalSplitTotal: "整笔总数",
    modalSplitPer: "每位金额",
    modalCurrencyLabel: "币种",
    optCny: "¥ 人民币 (CNY)",
    optMyr: "RM 马币 (MYR)",
    modalPeopleLabel: "分摊人数：",
    modalPeopleUnit: "位",
    modalCatLabel: "分类标签",
    catFood: "餐饮",
    catTransport: "交通",
    catTicket: "门票",
    catShopping: "购物",
    catStay: "住宿",
    catFlight: "航班",
    catInsurance: "保险",
    catOther: "其他",
    modalNoteLabel: "备注（可选）",
    modalNotePlaceholder: "例如：6人餐、微信支付、谁垫付",
    modalReceiptLabel: "账单 / 收据照片（可选，自动上传云端共看）",
    modalCameraBtn: "拍照加入账单",
    modalAlbumBtn: "从相册选择",
    modalRemoveReceipt: "移除照片",
    modalCancelBtn: "取消",
    modalSaveBtn: "保存并上传云端",
    lightboxClose: "关闭",
    openDefaultTripBtn: "前往重庆示例行程 (/trip/chongqing-2026-nov)",
    editModeBtn: "编辑模式",
    editModeActiveDesc: "编辑模式已开启 — 可直接新增、修改、排序或删除行程项目并实时同步",
    exitEditModeBtn: "退出编辑",
    modalPaidByLabel: "付款人（谁先垫付）",
    modalSplitAmongLabel: "分摊对象（谁参与分摊）",
    splitSelectAll: "全选",
    splitOnlyMe: "仅自己",
    pinUnlockBtn: "验证并开启编辑",
    itinFormTime: "时段（例如 09:30–12:00）",
    itinFormTitle: "行程标题",
    itinFormDesc: "详细说明",
    itinFormLoc: "地点 / 地图搜索词",
    itinFormTags: "标签（逗号分隔）",
    itinFormTip: "温馨提醒 / 避坑贴士（可选）",
    itinFormSave: "保存行程",
    brandSub: "Chongqing · 8天7晚",
    heroTripTitle: "重庆临时之旅",
    heroTripSub: "11月29日 – 12月6日 · 8 天 7 晚 · 6 人同行",
    heroGoItinerary: "看每日行程",
    heroGoHomeStay: "导航回民宿",
    heroGoLedger: "共享账本",
    ledgerQuickAddBtn: "记一笔新开销",
    organizerEditHint: "如需修改行程（团长用）：",
    settingsTitle: "偏好设置",
    settingsFontTitle: "文字大小",
    settingsFontDesc: "适合长辈或手机阅读时切换",
    settingsLangTitle: "界面语言",
    settingsLangDesc: "中文 / English 实时切换",
    settingsSyncTitle: "行程与云端状态"
  },
  en: {
    pageTitle: "Chongqing Trip · Info · Itinerary · Packing · Ledger",
    brandBadge: "CQ",
    brandText: "Chongqing Trip",
    fontLabel: "Size",
    fontLarge: "L",
    fontMedium: "M",
    fontSmall: "S",
    tabInfo: "Info",
    tabItinerary: "Itinerary",
    tabPacking: "Packing",
    tabLedger: "Ledger",
    weatherHeading: "Itinerary Weather",
    weatherDesc: "Automatically shown by daily location (Penang · Haikou · Chongqing · Gongtan · Wulong Fairy Mtn), every 2 hours (06:00 – 24:00).",
    weatherLoading: "Loading forecast...",
    flightsHeading: "Round-Trip Flights",
    flightsDesc: "Hainan Airlines connecting flights (Penang PEN ⇄ Haikou HAK ⇄ Chongqing CKG). Both transits include <strong>checked baggage through — no re-check needed</strong>.",
    flightDepartBadge: "Outbound",
    flightDepartDate: "Nov 29 (Sun)",
    flightDepartTotal: "Total 17h 30m",
    flightReturnBadge: "Return",
    flightReturnDate: "Dec 6 (Sun)",
    flightReturnTotal: "Total 8h 35m",
    hu478: "Hainan Airlines HU478",
    hu478Meta: "Boeing 737 MAX 8 · 3h 25m",
    hu7271: "Hainan Airlines HU7271",
    hu7271Meta: "Boeing 737-800 · 2h 15m",
    hu7172: "Hainan Airlines HU7172",
    hu7172Meta: "Boeing 737-800 · 2h 10m",
    hu477: "Hainan Airlines HU477",
    hu477Meta: "Boeing 737 MAX 8 · Est. 3h 10m",
    nov30Short: "Nov 30",
    airportPen: "槟城国际机场 Penang Intl Airport",
    airportHak: "海口美兰国际机场 T2 Haikou Meilan T2",
    airportCkg: "重庆江北国际机场 T3 Chongqing Jiangbei T3",
    transferOutTitle: "Haikou Meilan T2 Layover · 11h 50m",
    transferBackTitle: "Haikou Meilan T2 Layover · 3h 15m",
    transferBag: "Baggage checked through — no re-check needed",
    returnLegLabel: "Return",
    amapCkgBtn: "Open CKG T3 in Amap",
    copyCkgBtn: "Copy Airport Terminal",
    flightReminder: "Reminder: Leave early on Dec 6 morning and check in at <strong>Chongqing Jiangbei Airport Terminal 3 (重庆江北国际机场 T3)</strong>.",
    stayHeading: "Chongqing Accommodation",
    stayDesc: "Located near 解放碑 Jiefangbei / 湖广会馆 Huguang Guild Hall — whole 3-bedroom apartment with fridge for 6 guests (6 nights).",
    stayBadge: "Booked · 6 Nights",
    stayAddress: "Address: 重庆市渝中区解放东路湖广印巷1号 (No.1 Huguang Yinxiang, Jiefang East Rd, Yuzhong)",
    stayMetro: "Nearest Metro: <strong>小什字站 Xiaoshizi Stn</strong> (<span class=\"line-chip line-1\">Line 1</span> / <span class=\"line-chip line-6\">Line 6</span>, ~290m / 5 min walk)",
    stayCheckinDate: "Nov 30 (Mon)",
    stayCheckinSub: "Check-in 14:00–05:00",
    stayNights: "6 Nights",
    stayCheckoutDate: "Dec 6 (Sun)",
    stayCheckoutSub: "Check-out before 12:00",
    stayRoomTitle: "Room: 3-Bedroom Mountain View Homestay w/ Fridge (1 unit)",
    stayTagGuests: "6 Adults",
    stayTagBeds: "3 Queen Beds",
    stayTagMeals: "Room Only",
    stayTagWifi: "Free Wi-Fi",
    stayTagAc: "Free A/C",
    stayTagAppliances: "Fridge · Hairdryer",
    amapStayBtn: "Open Homestay in Amap",
    copyStayBtn: "Copy Homestay & Address",
    extraRefTitle: "Travel Reference (Bookings · Food Guide · Tips)",
    extraRefHint: "Tap to expand",
    resHeading: "Ticket Booking Checklist",
    resDesc: "Suggested booking dates calculated from Nov 30 arrival. Checkboxes auto-save.",
    resDateLabel: "Arrival Date:",
    resResetBtn: "Reset to Nov 30",
    foodHeading: "Elder-Friendly Food Guide",
    foodDesc: "Separated into mild/non-spicy dishes and classic Chongqing hotpot & snacks, with Amap search links.",
    foodFilterAll: "All Picks",
    foodFilterMild: "Mild / Non-Spicy",
    foodFilterSpicy: "Hotpot & Snacks",
    tipsHeading: "Travel & Safety Tips",
    itinHeading: "Daily Itinerary",
    itinDesc: "Tap a <strong>date tab</strong> below to view the day's plan; tap the <strong>check icon</strong> on the top right when finished to hide it and jump straight to the next day.",
    prevDayBtn: "Prev Day",
    nextDayBtn: "Next Day",
    packHeading: "Packing Checklist",
    packDesc: "Check off items as you pack (auto-saved). Chongqing is cool & damp in late Nov/early Dec, and Wulong mountains are colder — pack warm layers.",
    packFilterAll: "All",
    packFilterTodo: "Unpacked",
    packFilterDone: "Packed",
    packInputPlaceholder: "Add a custom packing item...",
    packAddBtn: "Add Item",
    ledgerHeading: "Shared Trip Ledger",
    ledgerDesc: "All expenses and receipt photos <strong>sync live to the cloud</strong> for everyone to view & edit, with <strong>Total</strong> or <strong>Per-Person</strong> input.",
    ledgerRefreshBtn: "Sync Cloud",
    ledgerExportBtn: "Copy Summary",
    poolTitle: "Shared Public Fund (CNY)",
    poolEditBtn: "Edit Fund",
    poolPerPersonLabel: "Per-person deposit (RM):",
    poolSaveBtn: "Save & Sync Fund",
    poolBalanceLabel: "Public Fund Balance (CNY)",
    poolTotalLabel: "Total Deposited",
    poolSpentLabel: "Total Deducted",
    poolNote: "Charter car, Gongtan stay, future attraction tickets, and daily meals deduct automatically from the Public Fund (at 1 RM = <strong id=\"poolRateEcho\">1.59</strong> ¥).",
    totalCnyLabel: "Total CNY Spent",
    totalMyrLabel: "Total MYR Spent",
    totalCombinedLabel: "Combined Total (Est.)",
    preTripSubLabel: "Pre-trip: ",
    dailySubLabel: "Daily: ",
    rateLabel: "Rate 1 RM =",
    footerTitle: "Wishing everyone a smooth, delicious, and joyful Chongqing trip!",
    footerNote: "Note: Ledger records and receipt photos sync to the cloud for everyone; packing checklist saves on this device; flights, weather, and attractions are subject to actual day conditions.",
    backTopBtn: "Back to Top",
    modalSectionLabel: "Section / Day",
    optPre: "Pre-Trip (Flights / Stay / Insurance / Charter / Tickets)",
    optDay0: "Departure · Nov 29 (Sun) Haikou Transit",
    optDay1: "Day 1 · Nov 30 (Mon) 解放碑 Jiefangbei · 洪崖洞 Hongyadong · 千厮门大桥 Qiansimen Bridge",
    optDay2: "Day 2 · Dec 1 (Tue) 朝天门 Chaotianmen Market · Square · Cruise",
    optDay3: "Day 3 · Dec 2 (Wed) 龚滩古镇 Gongtan · 乌江画廊 Wujiang",
    optDay4: "Day 4 · Dec 3 (Thu) 仙女山 Fairy Mtn · 天生三桥 Three Bridges",
    optDay5: "Day 5 · Dec 4 (Fri) 石灰市 Shihuishi · 解放碑 · 李子坝 · 观音桥",
    optDay6: "Day 6 · Dec 5 (Sat) 白象居 · 长江索道 · 下浩里 · 长嘉汇 Changjiahui",
    optDay7: "Day 7 · Dec 6 (Sun) Airport & Return Home",
    modalTitleLabel: "Item Name",
    modalTitlePlaceholder: "e.g. Hotpot dinner, Attraction tickets, Charter car",
    modalPoolLabel: "Payment Source",
    modalPoolYes: "Deduct from Public Fund",
    modalPoolNo: "Pay Separately (No Pool)",
    modalSplitLabel: "Input Mode",
    modalSplitTotal: "Total Amount",
    modalSplitPer: "Per Person",
    modalCurrencyLabel: "Currency",
    optCny: "¥ CNY (RMB)",
    optMyr: "RM MYR",
    modalPeopleLabel: "Split among:",
    modalPeopleUnit: "ppl",
    modalCatLabel: "Category",
    catFood: "Dining",
    catTransport: "Transport",
    catTicket: "Tickets",
    catShopping: "Shopping",
    catStay: "Stay",
    catFlight: "Flight",
    catInsurance: "Insurance",
    catOther: "Other",
    modalNoteLabel: "Notes (optional)",
    modalNotePlaceholder: "e.g. 6 ppl dinner, WeChat Pay, paid by...",
    modalReceiptLabel: "Receipt Photo (optional, syncs to cloud)",
    modalCameraBtn: "Take Photo",
    modalAlbumBtn: "Choose Photo",
    modalRemoveReceipt: "Remove Photo",
    modalCancelBtn: "Cancel",
    modalSaveBtn: "Save & Sync",
    lightboxClose: "Close",
    openDefaultTripBtn: "Open Chongqing Demo Trip (/trip/chongqing-2026-nov)",
    editModeBtn: "Edit Mode",
    editModeActiveDesc: "Edit Mode unlocked — add, edit, reorder, or delete itinerary items with live sync",
    exitEditModeBtn: "Exit Edit",
    modalPaidByLabel: "Paid By (Who Paid First)",
    modalSplitAmongLabel: "Split Among (Participants)",
    splitSelectAll: "Select All",
    splitOnlyMe: "Only Me",
    pinUnlockBtn: "Verify & Unlock Edit",
    itinFormTime: "Time Slot (e.g. 09:30–12:00)",
    itinFormTitle: "Item Title",
    itinFormDesc: "Description",
    itinFormLoc: "Location / Map Query",
    itinFormTags: "Tags (comma-separated)",
    itinFormTip: "Tip / Note (optional)",
    itinFormSave: "Save Item",
    brandSub: "重庆 · 8 Days",
    heroTripTitle: "Chongqing Trip",
    heroTripSub: "Nov 29 – Dec 6 · 8 Days · 6 Travelers",
    heroGoItinerary: "Daily Plan",
    heroGoHomeStay: "Back to Homestay",
    heroGoLedger: "Trip Ledger",
    ledgerQuickAddBtn: "Add New Expense",
    organizerEditHint: "Edit itinerary (Organizer):",
    settingsTitle: "Preferences",
    settingsFontTitle: "Text Size",
    settingsFontDesc: "Adjust readability for mobile or elders",
    settingsLangTitle: "Language",
    settingsLangDesc: "Switch between Chinese & English",
    settingsSyncTitle: "Trip & Cloud Sync"
  }
};

/* 知名地点/地址中英文对照（仅在英文界面下自动附加英文，其余小店/地名保持原样不生硬机翻） */
const BILINGUAL_PLACE_PAIRS = [
  ["重庆江北国际机场T3航站楼", "Chongqing Jiangbei Airport T3"],
  ["重庆江北国际机场 T3 航站楼", "Chongqing Jiangbei Airport T3"],
  ["重庆江北国际机场 T3", "Chongqing Jiangbei Airport T3"],
  ["江北国际机场 T3", "Chongqing Jiangbei Airport T3"],
  ["海口美兰国际机场T2航站楼", "Haikou Meilan Airport T2"],
  ["海口美兰国际机场 T2", "Haikou Meilan Airport T2"],
  ["海口美兰机场 T2", "Haikou Meilan Airport T2"],
  ["槟城国际机场", "Penang Intl Airport"],
  ["湖广·富山江景美宿(重庆解放碑店)", "Huguang Fushan Riverview Homestay"],
  ["湖广·富山江景美宿", "Huguang Fushan Homestay"],
  ["湖广·富山美宿", "Huguang Fushan Homestay"],
  ["重庆中国三峡博物馆", "Chongqing Three Gorges Museum"],
  ["三峡博物馆", "Three Gorges Museum"],
  ["人民大礼堂", "Great Hall of the People"],
  ["仙女山国家森林公园", "Fairy Mountain National Forest Park"],
  ["仙女山森林公园", "Fairy Mountain"],
  ["仙女山游客接待中心", "Fairy Mountain Visitor Center"],
  ["武隆天生三桥", "Wulong Three Natural Bridges"],
  ["天生三桥", "Three Natural Bridges"],
  ["龚滩古镇", "Gongtan Ancient Town"],
  ["乌江画廊", "Wujiang Gallery"],
  ["李子坝轻轨穿楼", "Liziba Monorail Through Building"],
  ["李子坝观景台", "Liziba Viewing Platform"],
  ["李子坝", "Liziba"],
  ["鹅岭公园", "Eling Park"],
  ["鹅岭二厂", "TESTBED 2 Eling"],
  ["山城步道", "Mountain City Trail"],
  ["解放碑", "Jiefangbei"],
  ["洪崖洞", "Hongyadong"],
  ["千厮门大桥", "Qiansimen Bridge"],
  ["重庆朝天门服装批发市场", "Chaotianmen Wholesale Market"],
  ["朝天门服装批发市场", "Chaotianmen Wholesale Market"],
  ["朝天门游船码头", "Chaotianmen Cruise Pier"],
  ["朝天门广场", "Chaotianmen Square"],
  ["朝天门", "Chaotianmen"],
  ["来福士广场", "Raffles City"],
  ["重庆两江游船", "Two Rivers Cruise"],
  ["两江游船", "Two Rivers Cruise"],
  ["白象居", "Baixiangju"],
  ["石灰市菜市场", "Shihuishi Wet Market"],
  ["石灰市", "Shihuishi"],
  ["湖广会馆", "Huguang Guild Hall"],
  ["长江索道北站", "Yangtze River Cableway North Stn"],
  ["长江索道南站", "Yangtze River Cableway South Stn"],
  ["长江索道", "Yangtze River Cableway"],
  ["下浩里", "Xiahaoli"],
  ["龙门浩老街", "Longmenhao Old Street"],
  ["长嘉汇购物中心", "Changjiahui Shopping Park"],
  ["长嘉汇购物公园", "Changjiahui Shopping Park"],
  ["长嘉汇", "Changjiahui"],
  ["弹子石老街", "Danzishi Old Street"],
  ["弹子石广场观景台", "Danzishi Square Viewing Deck"],
  ["大剧院江滩公园", "Grand Theatre Riverside Park"],
  ["观音桥步行街", "Guanyinqiao Pedestrian St"],
  ["观音桥商圈", "Guanyinqiao"],
  ["观音桥", "Guanyinqiao"],
  ["北仓文创街区", "Beicang Cultural Park"],
  ["星光68广场", "Starlight 68 Plaza"],
  ["小什字站", "Xiaoshizi Stn"],
  ["较场口站", "Jiaochangkou Stn"],
  ["朝天门站", "Chaotianmen Stn"],
  ["曾家岩站", "Zengjiayan Stn"],
  ["李子坝站", "Liziba Stn"],
  ["上新街站", "Shangxinjie Stn"],
  ["弹子石站", "Danzishi Stn"],
  ["大剧院站", "Grand Theatre Stn"]
];

const BILINGUAL_PLACE_MAP = new Map(BILINGUAL_PLACE_PAIRS);
const BILINGUAL_PLACE_REGEX = new RegExp(
  [...BILINGUAL_PLACE_PAIRS]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([zh]) => zh.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "g"
);

function bilingualPlace(text) {
  if (!isEn() || !text) return text;
  const str = String(text);
  return str.replace(BILINGUAL_PLACE_REGEX, (match) => {
    const en = BILINGUAL_PLACE_MAP.get(match);
    if (!en || str.includes(en)) return match;
    return `${match} ${en}`;
  });
}

const WEEK_EN_MAP = {
  "周一": "Mon",
  "周二": "Tue",
  "周三": "Wed",
  "周四": "Thu",
  "周五": "Fri",
  "周六": "Sat",
  "周日": "Sun"
};

const MONTH_EN_MAP = {
  "11": "Nov",
  "12": "Dec"
};

function formatDateI18n(dateStr) {
  if (!isEn()) return dateStr;
  const m = String(dateStr || "").match(/^(\d+)月(\d+)日$/);
  if (!m) return dateStr;
  const mon = MONTH_EN_MAP[m[1]] || `M${m[1]}`;
  return `${mon} ${m[2]}`;
}

function formatWeekI18n(weekStr) {
  if (!isEn()) return weekStr;
  return WEEK_EN_MAP[weekStr] || weekStr;
}

function formatDateLabelI18n(dateLabel) {
  if (!isEn()) return dateLabel;
  const m = String(dateLabel || "").match(/^(\d+)月(\d+)日（(周.)）$/);
  if (!m) return dateLabel;
  const mon = MONTH_EN_MAP[m[1]] || `M${m[1]}`;
  const wk = WEEK_EN_MAP[m[3]] || m[3];
  return `${mon} ${m[2]} (${wk})`;
}

const DAY_SHORT_TITLE_EN = {
  0: "Haikou Transit",
  1: "解放碑 · 洪崖洞 · 千厮门",
  2: "朝天门市场 · 广场 · 游船",
  3: "龚滩古镇 Gongtan",
  4: "仙女山 · 天生三桥",
  5: "石灰市 · 解放碑 · 李子坝 · 观音桥",
  6: "白象居 · 索道 · 下浩里 · 长嘉汇",
  7: "Airport & Return Home"
};

const WEATHER_COND_EN = {
  "晴": "Clear",
  "多云": "Cloudy",
  "阴": "Overcast",
  "雨": "Rain",
  "雷雨": "Storm"
};

const WEATHER_LOC_SHORT_EN = {
  penang: "PEN",
  haikou: "HAK",
  chongqing: "CQ",
  gongtan: "Gongtan",
  wulong: "Wulong"
};

const WEATHER_DAY_LOC_EN = {
  "2026-11-29": "槟城 Penang → 海口 Haikou",
  "2026-11-30": "海口 Haikou → 重庆 Chongqing",
  "2026-12-01": "重庆市区 Chongqing",
  "2026-12-02": "重庆 Chongqing → 龚滩古镇 Gongtan",
  "2026-12-03": "龚滩 Gongtan → 仙女山 Fairy Mtn · 天生三桥 → 重庆 CQ",
  "2026-12-04": "重庆市区 Chongqing",
  "2026-12-05": "重庆市区 Chongqing",
  "2026-12-06": "重庆 CQ → 海口 HAK → 槟城 PEN"
};

const PACKING_CAT_TITLE_EN = {
  docs: "Documents & Money",
  clothes: "Warm Clothing & Shoes (8–15°C)",
  tech: "Electronics & Power",
  daily: "Daily Essentials & Medicine",
  custom: "Custom Items"
};

const LEDGER_GROUP_EN = {
  pre: { shortLabel: "Pre-Trip", title: "Pre-Trip Expenses (Flights · Stay · Insurance · Charter)" },
  day0: { shortLabel: "Nov 29", title: "Departure · Nov 29 (Sun) Haikou Transit" },
  day1: { shortLabel: "Nov 30", title: "Day 1 · Nov 30 (Mon) 解放碑 · 洪崖洞 · 千厮门大桥 Qiansimen Bridge" },
  day2: { shortLabel: "Dec 1", title: "Day 2 · Dec 1 (Tue) 朝天门 Chaotianmen Market · Square · Cruise" },
  day3: { shortLabel: "Dec 2", title: "Day 3 · Dec 2 (Wed) 龚滩古镇 Gongtan & 乌江画廊 Wujiang" },
  day4: { shortLabel: "Dec 3", title: "Day 4 · Dec 3 (Thu) 仙女山 Fairy Mtn & 天生三桥 Three Bridges" },
  day5: { shortLabel: "Dec 4", title: "Day 5 · Dec 4 (Fri) 石灰市 Shihuishi · 解放碑 · 李子坝 · 观音桥" },
  day6: { shortLabel: "Dec 5", title: "Day 6 · Dec 5 (Sat) 白象居 · 长江索道 · 下浩里 · 长嘉汇 Changjiahui" },
  day7: { shortLabel: "Dec 6", title: "Day 7 · Dec 6 (Sun) Airport & Return Home" }
};

function applyStaticI18n() {
  const dict = I18N_UI[currentLang] || I18N_UI.zh;
  document.documentElement.setAttribute("data-lang", currentLang);
  document.documentElement.setAttribute("lang", currentLang === "en" ? "en" : "zh-CN");
  document.title = dict.pageTitle;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key] !== undefined) {
      el.textContent = dict[key];
      if (el.hasAttribute("data-label")) {
        el.dataset.label = dict[key];
      }
    }
  });

  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.dataset.i18nHtml;
    if (dict[key] !== undefined) {
      el.innerHTML = dict[key];
    }
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (dict[key] !== undefined) {
      el.setAttribute("placeholder", dict[key]);
    }
  });
}

const ITINERARY_DAYS = [
  {
    day: 0,
    dayTag: "出发日",
    dateLabel: "11月29日（周日）",
    shortTitle: "海口转机住宿",
    title: "出发日｜槟城飞海口 · 美兰机场 T2 转机",
    route: ["20:45 槟城机场 HU478 起飞", "次日 00:10 抵达海口美兰 T2", "行李直挂无需提取", "前往中转住宿柜台休息"],
    driverPins: [
      {
        spot: "去程出发机场",
        pin: "槟城国际机场 (PEN)",
        mapQuery: "槟城国际机场",
        reason: "海南航空 HU478 于 20:45 起飞，建议提前 2.5–3 小时抵达办理值机与行李直挂重庆。"
      },
      {
        spot: "海口中转机场",
        pin: "海口美兰国际机场T2航站楼",
        mapQuery: "海口美兰国际机场T2航站楼",
        reason: "次日 00:10 抵达 T2 航站楼，中转 11 小时 50 分，次日 12:00 搭 HU7271 飞重庆。"
      }
    ],
    timeline: [
      {
        time: "20:45 起飞",
        title: "槟城国际机场 (PEN) ➔ 海口美兰国际机场 T2 (HAK)",
        desc: "搭乘海南航空 HU478（波音 737 MAX 8，飞行 3h 25m）。值机时确认联程行李直挂重庆，海口中转无需提取及重新托运。",
        tags: [
          { text: "海南航空 HU478", type: "book" },
          { text: "行李直挂重庆", type: "free" }
        ]
      },
      {
        time: "次日 00:10 抵达",
        title: "海口美兰机场 T2 · 寻找中转住宿柜台路线",
        desc: "抵达海口美兰机场 T2 后，按机场中转指引前往中转住宿柜台办理休息住宿，好好睡一觉准备次日中午 12:00 搭乘 HU7271 飞往重庆。",
        tags: [
          { text: "中转 11小时50分", type: "ticket" },
          { text: "待上传路线截图", type: "book" }
        ],
        tip: "预留位置：上传海口机场寻找中转住宿柜台的截图后，这里将更新完整图文路线指引！"
      }
    ],
    dining: {
      breakfast: [
        { name: "槟城家中 / 附近早餐", detail: "出发日白天在家轻松收拾行李、检查护照与充电宝。" }
      ],
      lunch: [
        { name: "槟城本地午餐", detail: "出发前吃顿舒服清淡的午餐，晚上搭红眼航班更轻松。" }
      ],
      dinner: [
        { name: "槟城机场候机简餐 & HU478 机餐", detail: "20:45 起飞前可在机场垫肚子，抵达海口后也可在航站楼便利店买热饮宵夜。" }
      ]
    },
    mapRoute: {
      color: "#0b7285",
      subtitle: "海口美兰国际机场 T2 航站楼中转",
      stops: [
        { name: "海口美兰国际机场 T2", lat: 19.9349, lng: 110.4590, note: "次日 00:10 抵达 T2，行李直挂重庆，前往中转住宿柜台休息", metro: "次日 12:00 T2 搭 HU7271 飞重庆", query: "海口美兰国际机场T2航站楼" }
      ],
      segments: []
    }
  },
  {
    day: 1,
    dateLabel: "11月30日（周一）",
    shortTitle: "解放碑·洪崖洞·千厮门",
    title: "Day 1｜抵达山城 · 晚游解放碑、洪崖洞与千厮门大桥",
    route: ["14:15 抵达江北机场 T3", "湖广·富山江景美宿入住休整", "晚上：解放碑", "洪崖洞夜景", "千厮门大桥看全景"],
    driverPins: [
      {
        spot: "民宿入住",
        pin: "湖广·富山江景美宿(重庆解放碑店)",
        mapQuery: "湖广·富山江景美宿(重庆解放碑店)",
        reason: "14:15 抵达江北机场 T3 后包车直达解放东路湖广印巷1号办理入住，下午先好好休息恢复体力。"
      },
      {
        spot: "解放碑",
        pin: "八一广场",
        mapQuery: "重庆八一广场",
        reason: "避开外围主干道堵车禁停，下车即解放碑纪念碑与八一好吃街。"
      },
      {
        spot: "洪崖洞",
        pin: "嘉滨路洪崖洞（公交站）",
        mapQuery: "嘉滨路洪崖洞公交站",
        reason: "在马路下层（1楼），直接仰拍吊脚楼夜景全貌，免去景区内部挤电梯。"
      },
      {
        spot: "千厮门大桥",
        pin: "洪崖洞11楼沧白路 / 千厮门大桥桥头",
        mapQuery: "千厮门嘉陵江大桥",
        reason: "从沧白路紧邻洪崖洞 11 楼直接平缓走上千厮门大桥人行观景道，正侧面拍洪崖洞全景最震撼。"
      }
    ],
    timeline: [
      {
        time: "14:15 抵达",
        title: "重庆江北机场 T3 接机 ➔ 湖广·富山江景美宿入住休整",
        desc: "HU7271 预计 14:15 抵达江北国际机场 T3 航站楼，包车接机直达民宿安顿行李。刚经历海口转机，下午先在民宿轻松休息，傍晚精神满满出门！",
        tags: [{ text: "全程包车接送", type: "free" }],
        metro: {
          title: "备选地铁接驳（如需乘轨道交通）",
          detail: "<span class=\"line-chip line-10\">10号线</span> <strong>江北机场T3航站楼站</strong> ➔ <strong>红土地站</strong> 换乘 <span class=\"line-chip line-6\">6号线</span> ➔ <strong>小什字站</strong>（步行约 5 分钟到民宿）。"
        }
      },
      {
        time: "傍晚至晚餐",
        title: "解放碑 & 八一好吃街",
        desc: "在「八一广场」下车或从民宿旁小什字乘 1 号线 1 站至较场口，打卡重庆地标解放碑纪念碑、逛八一好吃街，并在解放碑老店悠闲享用抵达重庆的第一顿晚餐。",
        tags: [{ text: "免费免预约", type: "free" }],
        metro: {
          title: "解放碑周边地铁站参考",
          detail: "近 <span class=\"line-chip line-1\">1号线</span> <strong>较场口站</strong>（距民宿小什字站仅 1 站）或 <span class=\"line-chip line-2\">2号线</span> <strong>临江门站</strong>。"
        }
      },
      {
        time: "19:30–23:00",
        title: "洪崖洞夜景 ➔ 千厮门大桥全景",
        desc: "从解放碑步行约 10 分钟到洪崖洞（19:30–23:00 亮灯），欣赏金碧辉煌的巴渝吊脚楼；随后从 11 楼沧白路直接走上「千厮门大桥」宽敞人行观景道，站在桥上正侧面俯拍整座洪崖洞与嘉陵江璀璨夜景！",
        tags: [
          { text: "免费无需预约", type: "free" },
          { text: "亮灯 19:30–23:00", type: "ticket" }
        ],
        metro: {
          title: "看完千厮门大桥回民宿超方便",
          detail: "从千厮门大桥渝中桥头步行约 8–10 分钟即可回到 <strong>小什字 / 湖广·富山美宿</strong>；若一路散步过桥到了江北嘴，可在 <strong>大剧院站</strong> 乘 <span class=\"line-chip line-6\">6号线</span> 坐 <strong>1 站</strong> 回到 <strong>小什字站</strong>！"
        },
        tip: "避坑提醒：洪崖洞所有通道均免费，无需花钱买快速通道；桥上江风偏凉记得穿外套。明日上午逛朝天门服装批发市场，今晚好好休息！"
      }
    ],
    dining: {
      breakfast: [
        { name: "海口美兰机场 T2 候机简餐", detail: "11月30日中午 12:00 起飞前在 T2 航站楼轻松吃碗热汤粉或海南粉垫肚子。" }
      ],
      lunch: [
        { name: "航班机餐 / 抵达后轻食", detail: "14:15 抵达重庆江北机场 T3，放好行李休整后可在解放碑八一好吃街尝少量小吃垫胃。" }
      ],
      dinner: [
        { name: "尘香传统川菜馆（解放碑14年老店）", mapQuery: "尘香传统川菜馆 解放碑", detail: "长辈友好温和川菜：推荐鸡豆花、宫保虾球、鱼香肉丝、手工汤圆。" },
        { name: "三条凳饭店（磨坊巷居民楼下）", mapQuery: "三条凳饭店 解放碑", detail: "暖胃家常菜：招牌软烂蹄花汤、红烧肘子，口感软糯不辣。" }
      ]
    },
    mapRoute: {
      color: "#0071e3",
      subtitle: "住宿出发 ➔ 小什字站(1号线) ➔ 较场口/解放碑 ➔ 洪崖洞夜景 ➔ 千厮门大桥俯拍全景",
      stops: [
        { name: "湖广·富山美宿", lat: 29.5612, lng: 106.5838, note: "下午入住休整，傍晚出发步行约 5 分钟到小什字地铁站", metro: "步行约 290 米至小什字站", query: "湖广·富山江景美宿(重庆解放碑店)" },
        { name: "小什字站（1号线）", isMetro: true, lat: 29.5603, lng: 106.5825, note: "进站乘 1 号线（坐 1 站）前往较场口站（也可步行约 12 分钟）", metro: "1号线 上车站", query: "小什字地铁站" },
        { name: "较场口站 · 解放碑", isMetro: true, lat: 29.5574, lng: 106.5770, note: "打卡解放碑、八一好吃街并吃晚餐，饭后步行约 10 分钟去洪崖洞", metro: "1号线 下车站", query: "重庆八一广场" },
        { name: "洪崖洞（亮灯 19:30–23:00）", lat: 29.5632, lng: 106.5790, note: "11楼沧白路看江景 / 1楼嘉滨路拍吊脚楼全貌，免进内挤电梯", metro: "紧邻千厮门大桥渝中桥头", query: "嘉滨路洪崖洞公交站" },
        { name: "千厮门大桥（观景人行道）", lat: 29.5656, lng: 106.5799, note: "正侧面俯拍整座洪崖洞与嘉陵江全景，看完步行回民宿或大剧院站坐6号线1站回小什字", metro: "近 6号线 小什字站 / 大剧院站", query: "千厮门嘉陵江大桥" }
      ],
      segments: [
        { mode: "walk" },
        { mode: "metro", lineColor: "#d92626" },
        { mode: "walk" },
        { mode: "walk" }
      ]
    }
  },
  {
    day: 2,
    dateLabel: "12月1日（周二）",
    shortTitle: "朝天门市场·广场·游船",
    title: "Day 2｜重庆朝天门服装批发市场、朝天门广场与两江游船",
    route: ["湖广·富山美宿出发", "重庆朝天门服装批发市场", "朝天门广场（来福士）", "重庆两江游船", "返回民宿休息"],
    driverPins: [
      {
        spot: "重庆朝天门服装批发市场",
        pin: "重庆朝天门大融汇 / 大正商场",
        mapQuery: "重庆朝天门服装批发市场",
        reason: "就在民宿附近（打车约 5 分钟 / 步行约 10 分钟），大融汇、大正商场与圣名国际是朝天门核心服装批发区，室内逛街不怕风吹日晒。"
      },
      {
        spot: "朝天门广场 & 来福士广场",
        pin: "重庆来福士广场（朝天门广场）",
        mapQuery: "朝天门广场",
        reason: "逛完市场顺路步行前往，可近距离看长江与嘉陵江两江交汇，累了直接进室内来福士广场吃饭歇脚。"
      },
      {
        spot: "重庆两江游船码头",
        pin: "朝天门两江游船码头（洪崖洞/朝天门交运码头）",
        mapQuery: "朝天门游船码头",
        reason: "就在朝天门江边，按所购船票核对具体登船码头编号（如朝天门一码头/交运满江红/两江小渡码头），坐船看两岸夜景完全不费腿。"
      },
      {
        spot: "返回民宿（回家休息）",
        pin: "湖广·富山江景美宿(重庆解放碑店)",
        mapQuery: "湖广·富山江景美宿(重庆解放碑店)",
        reason: "下船后步行约 10–12 分钟或打车 5 分钟即可回到民宿，早点休息准备明早包车去龚滩古镇！"
      }
    ],
    timeline: [
      {
        time: "上午 09:30–12:30",
        title: "重庆朝天门服装批发市场（早市最好逛）",
        desc: "睡到自然醒吃碗热乎碗杂面，上午直奔距离民宿很近的「重庆朝天门服装批发市场」（重点逛大融汇、大正商场、金海洋一带）。这里冬装、外套、围巾、伴手礼与男女装款式超全且性价比高，方便全家轻松淘货！",
        tags: [
          { text: "免费免预约", type: "free" },
          { text: "商铺多于 15:00–16:00 打烊", type: "book" }
        ],
        metro: {
          title: "民宿出发交通指引",
          detail: "从 <strong>湖广·富山美宿</strong> 步行约 10 分钟或打车 5 分钟直达；也可在 <strong>小什字站</strong> 乘 <span class=\"line-chip line-1\">1号线</span> 仅 <strong>1 站</strong> 到 <strong>朝天门站</strong>（4号口出）。"
        },
        tip: "逛市场小贴士：批发市场早市最热闹、部分档口下午 3–4 点陆续收摊，放在上午逛最合适；看中衣服可礼貌问「零售价」，记得带个折叠环保袋方便拎战利品，买多了也可先拿回民宿放再出门！"
      },
      {
        time: "中午至下午",
        title: "朝天门广场 & 来福士广场（看两江交汇 · 轻松歇脚）",
        desc: "中午顺路到旁边的「来福士广场」吹暖气吃午餐、喝茶歇脚；下午漫步「朝天门广场」，站在重庆地标江畔观景台欣赏长江与嘉陵江奔腾交汇的壮阔江景，拍照留念、慢慢等傍晚亮灯。",
        tags: [
          { text: "免费免预约", type: "free" },
          { text: "室内商场方便歇脚", type: "free" }
        ],
        metro: {
          title: "市场 ➔ 朝天门广场",
          detail: "从服装批发市场核心区步行约 5–8 分钟即可直达 <strong>来福士广场</strong> 与 <strong>朝天门广场</strong>，全程就在朝天门片区无需折返奔波。"
        }
      },
      {
        time: "傍晚至夜间",
        title: "重庆两江游船 ➔ 返回民宿（回家休息）",
        desc: "在朝天门码头登上「重庆两江游船」（航程约 45–60 分钟），悠闲坐着吹江风，一次打卡洪崖洞、千厮门大桥、大剧院、来福士与南滨路璀璨灯火，长辈完全不费腿；下船后直接打车或慢走回民宿休息，养精蓄锐准备明早 12月2日 出发去龚滩古镇！",
        tags: [
          { text: "建议提前线上购票选码头", type: "book" },
          { text: "次日出发龚滩古镇", type: "ticket" }
        ],
        metro: {
          title: "下船回民宿超近",
          detail: "朝天门码头距 <strong>湖广·富山美宿</strong> 仅约 1 公里，打车 5 分钟或慢步 10–12 分钟即可回家；也可乘 <span class=\"line-chip line-1\">1号线</span> 从 <strong>朝天门站</strong> 坐 <strong>1 站</strong> 回 <strong>小什字站</strong>。"
        },
        tip: "乘船提醒：夜间江面风大，务必给长辈带好防风外套与围巾；请提前 30 分钟抵达对应检票码头。今晚记得整理好去龚滩古镇 2天1夜 的随身行李，早点休息准备明早包车出发！"
      }
    ],
    dining: {
      breakfast: [
        { name: "必吃 · 重庆碗杂面（花市豌杂面 / 民宿周边）", mapQuery: "花市豌杂面 解放碑", detail: "绵密炖豌豆 + 香浓杂酱，推荐干溜碗杂面（约 12–15 元），可嘱咐免辣或微辣，吃饱去逛朝天门市场！" }
      ],
      lunch: [
        { name: "来福士广场室内温和川菜 / 汤锅", mapQuery: "重庆来福士广场", detail: "就在朝天门广场旁，室内温暖座位多，逛完批发市场直接上楼吃顿热乎饭歇歇脚最舒服。" },
        { name: "朝天门周边老字号豆花饭 / 抄手", mapQuery: "朝天门广场", detail: "若不想吃太撑，来碗嫩滑豆花饭或清汤抄手配清炒时蔬，清爽不油腻。" }
      ],
      dinner: [
        { name: "朝天门 / 来福士晚餐（登船前先吃饱）", mapQuery: "重庆来福士广场", detail: "建议登船前 17:30–18:30 先吃晚餐，坐船吹江风更暖和舒心；商场内选择多、也有不辣粤菜/家常菜。" },
        { name: "三条凳饭店（回民宿方向顺路家常菜）", mapQuery: "三条凳饭店 解放碑", detail: "若下船后想吃暖胃宵夜或晚饭，招牌软烂蹄花汤、红烧肘子与清炒时蔬非常合长辈口味。" }
      ]
    },
    mapRoute: {
      color: "#0071e3",
      subtitle: "住宿出发 ➔ 重庆朝天门服装批发市场 ➔ 朝天门广场（来福士） ➔ 朝天门游船码头（乘船后回民宿）",
      stops: [
        { name: "湖广·富山美宿", lat: 29.5612, lng: 106.5838, note: "早上周边吃碗杂面后出发，步行约 10 分钟或打车 5 分钟到朝天门市场", metro: "近 1/6号线 小什字站", query: "湖广·富山江景美宿(重庆解放碑店)" },
        { name: "重庆朝天门服装批发市场", lat: 29.5640, lng: 106.5862, note: "上午淘冬装与衣物（大融汇/大正商场一带，商铺多于下午 3–4 点陆续打烊）", metro: "近 1号线 朝天门站", query: "重庆朝天门服装批发市场" },
        { name: "朝天门广场（来福士）", lat: 29.5665, lng: 106.5882, note: "中午在来福士吃饭歇脚，下午在朝天门广场看长江与嘉陵江两江交汇", metro: "紧邻来福士广场", query: "朝天门广场" },
        { name: "朝天门游船码头（两江游船）", lat: 29.5662, lng: 106.5892, note: "傍晚乘两江游船悠闲赏渝中与两岸璀璨夜景，下船后步行/打车约 5–12 分钟返回民宿休息", metro: "近 1号线 朝天门站（回小什字 1 站）", query: "朝天门游船码头" }
      ],
      segments: [
        { mode: "walk" },
        { mode: "walk" },
        { mode: "walk" }
      ]
    }
  },
  {
    day: 3,
    dateLabel: "12月2日（周三）",
    shortTitle: "龚滩古镇与游船",
    title: "Day 3｜龚滩古镇、乌江画廊游船与古镇夜宿",
    route: ["湖广·富山美宿包车出发", "抵达龚滩古镇办理入住", "乘船游乌江画廊", "龚滩古镇漫步与江畔夜景", "晚上住宿龚滩古镇"],
    driverPins: [
      {
        spot: "住宿出发",
        pin: "湖广·富山江景美宿(重庆解放碑店)",
        mapQuery: "湖广·富山江景美宿(重庆解放碑店)",
        reason: "早上从重庆解放碑民宿包车轻松出发前往龚滩古镇。"
      },
      {
        spot: "龚滩古镇入住与停车",
        pin: "龚滩古镇游客中心 / 停车场",
        mapQuery: "龚滩古镇停车场",
        reason: "包车直达龚滩古镇停车场，先安顿行李再轻松乘船游玩。"
      },
      {
        spot: "乌江画廊登船点",
        pin: "龚滩古镇游船码头",
        mapQuery: "龚滩古镇游船码头",
        reason: "在龚滩码头乘船往返欣赏千里乌江百里画廊，坐船看山水完全不费腿。"
      }
    ],
    timeline: [
      {
        time: "上午",
        title: "重庆住宿包车出发 ➔ 龚滩古镇",
        desc: "从湖广·富山美宿舒适乘包车前往千年历史名镇「龚滩古镇」（车程约 3.5–4 小时，沿途赏渝东南山水），抵达后先办理古镇入住并稍作休整。",
        isNature: true,
        tags: [{ text: "全程包车·轻松直达", type: "free" }]
      },
      {
        time: "下午",
        title: "龚滩码头乘船游「乌江画廊」",
        desc: "在龚滩古镇游船码头登船，悠闲欣赏两岸青山碧水的「百里乌江画廊」，坐着看风景完全不累脚，游览结束后返回古镇码头上岸。",
        isNature: true,
        tags: [
          { text: "游船赏景不费腿", type: "free" },
          { text: "往返约1–1.5小时", type: "ticket" }
        ]
      },
      {
        time: "傍晚至夜间",
        title: "龚滩古镇青石板漫步 ➔ 晚上住宿龚滩古镇",
        desc: "沿着千年青石板主街慢逛土家吊脚楼、品尝地道乌江鱼，天黑后在江边悠闲欣赏古镇灯火夜景，晚上直接住宿龚滩古镇，养精蓄锐准备次日游武隆。",
        isNature: true,
        tags: [{ text: "夜宿龚滩古镇", type: "book" }],
        tip: "省力贴士：龚滩古镇沿主街青石板路慢行即可，避开陡峭小巷台阶；江边夜间微凉记得添外套。"
      }
    ],
    dining: {
      breakfast: [
        { name: "重庆民宿附近早点打包上车", mapQuery: "小什字早餐", detail: "出发前买热包子、豆浆、鸡蛋，包车路上吃更轻松。" }
      ],
      lunch: [
        { name: "龚滩古镇 · 乌江鱼地方风味馆", mapQuery: "龚滩古镇乌江鱼", detail: "推荐鲜嫩的乌江鱼、土家老腊肉与青菜豆腐汤（点单可嘱咐清汤或少辣）。" }
      ],
      dinner: [
        { name: "龚滩古镇江景餐馆 · 土家家常晚餐", mapQuery: "龚滩古镇", detail: "晚上在古镇内边看乌江夜景边吃热乎土家菜，饭后慢慢散步回客栈休息。" }
      ]
    },
    mapRoute: {
      color: "#1f8a5b",
      subtitle: "重庆住宿出发 ➔ 龚滩古镇（入住）➔ 乌江画廊游船 ➔ 晚上住宿龚滩古镇",
      stops: [
        { name: "湖广·富山美宿出发", lat: 29.5612, lng: 106.5838, note: "早上从解放碑民宿包车出发前往龚滩古镇", metro: "本日全程包车", query: "湖广·富山江景美宿(重庆解放碑店)" },
        { name: "龚滩古镇（入住·夜宿）", lat: 28.9028, lng: 108.3489, note: "先安顿行李吃午饭，傍晚漫步古镇青石板路并夜宿古镇", metro: "包车直达古镇停车场", query: "龚滩古镇停车场" },
        { name: "乌江画廊游船（往返）", lat: 28.9680, lng: 108.3220, note: "自龚滩码头乘船饱览百里乌江画廊山水后返回古镇", metro: "游船轻松观景", query: "龚滩古镇游船码头" }
      ],
      segments: [
        { mode: "car" },
        { mode: "ferry", lineColor: "#1f8a5b" }
      ]
    }
  },
  {
    day: 4,
    dateLabel: "12月3日（周四）",
    shortTitle: "仙女山·天生三桥",
    title: "Day 4｜龚滩出发 ➔ 仙女山、天生三桥 ➔ 返回重庆",
    route: ["龚滩古镇包车出发", "仙女山国家森林公园（乘小火车）", "武隆天生三桥", "傍晚包车返回重庆市区"],
    driverPins: [
      {
        spot: "上午景区：仙女山",
        pin: "仙女山国家森林公园",
        mapQuery: "仙女山国家森林公园",
        reason: "从龚滩古镇出发约 2 小时抵达，入园乘观光小火车漫游草原林海，不费腿。"
      },
      {
        spot: "下午景区：天生三桥换乘点",
        pin: "仙女山游客接待中心",
        mapQuery: "仙女山游客接待中心",
        reason: "在此统一换乘景区环保车与观光电梯下谷底游览天生三桥，省力安全。"
      },
      {
        spot: "返程重庆市区晚餐",
        pin: "德福火锅（七星岗店）",
        mapQuery: "德福火锅七星岗店",
        reason: "返回重庆市区后吃一顿软烂适口的鸳鸯老火锅，饭后回解放碑民宿休息。"
      }
    ],
    timeline: [
      {
        time: "上午",
        title: "龚滩古镇包车出发 ➔ 仙女山国家森林公园（乘小火车）",
        desc: "早上从龚滩古镇退房出发前往武隆仙女山（车程约 2 小时），乘坐景区观光小火车漫游高山草甸与林海，不用长距离步行也能饱览美景。",
        isNature: true,
        tags: [
          { text: "小火车代步省力", type: "free" },
          { text: "海拔高注意防寒", type: "book" }
        ],
        tip: "保暖提醒：仙女山海拔较高，比重庆市区冷 6–10°C，务必穿厚羽绒服、戴围巾帽子！"
      },
      {
        time: "下午",
        title: "武隆天生三桥（世界自然遗产）",
        desc: "由仙女山游客接待中心统一换乘景区环保车与观光电梯下谷底，近距离欣赏气势恢宏的天龙、青龙、黑龙三座天生石桥（淡季 16:30 停止入园，注意把握入园时间）。",
        isNature: true,
        tags: [
          { text: "70岁以上通常免大门票", type: "free" },
          { text: "含环保车/电梯", type: "ticket" }
        ],
        tip: "长辈优待：70岁以上长辈凭有效身份证件通常免大门票（仅需购买中转车/观光电梯费），请务必随身带好证件！"
      },
      {
        time: "傍晚至夜间",
        title: "包车返回重庆市区 ➔ 七星岗德福火锅 ➔ 回民宿",
        desc: "游玩结束后乘包车返回重庆市区（车程约 2.5 小时），先去七星岗吃顿热乎乎的德福老火锅，饭后回解放碑湖广·富山美宿休息。",
        tags: [{ text: "返回重庆市区", type: "free" }],
        metro: {
          title: "吃完火锅回民宿地铁备选",
          detail: "德福火锅近 <span class=\"line-chip line-1\">1号线</span> <span class=\"line-chip line-10\">10号线</span> <strong>七星岗站</strong>，饭后若不想等车，乘 <span class=\"line-chip line-1\">1号线</span> 坐 <strong>2 站</strong> 至 <strong>小什字站</strong> 即可回民宿！"
        }
      }
    ],
    dining: {
      breakfast: [
        { name: "龚滩古镇客栈早餐 / 镇上热米线豆花", mapQuery: "龚滩古镇", detail: "出发前在古镇吃顿热乎早餐，精力充沛前往仙女山。" }
      ],
      lunch: [
        { name: "仙女山镇 · 武隆碗碗羊肉", mapQuery: "武隆碗碗羊肉 仙女山镇", detail: "游完仙女山顺路在镇上吃热乎鲜香的本地招牌羊肉，暖胃又补体力。" }
      ],
      dinner: [
        { name: "德福火锅（七星岗店）", mapQuery: "德福火锅七星岗店", detail: "二十多年居民楼老店，锅底免费！耙鸡脚、耙牛肉软烂入味很适合长辈，记得点鸳鸯锅。" }
      ]
    },
    mapRoute: {
      color: "#6c3ec7",
      subtitle: "龚滩古镇出发 ➔ 仙女山国家森林公园 ➔ 武隆天生三桥 ➔ 重庆德福火锅 ➔ 解放碑民宿",
      stops: [
        { name: "龚滩古镇出发", lat: 28.9028, lng: 108.3489, note: "早上退房包车出发前往武隆仙女山（约2小时）", metro: "全程包车", query: "龚滩古镇停车场" },
        { name: "仙女山森林公园", lat: 29.4905, lng: 107.7410, note: "乘观光小火车漫游高山草甸林海，注意防寒保暖", metro: "小火车代步不累", query: "仙女山国家森林公园" },
        { name: "武隆天生三桥", lat: 29.4318, lng: 107.7980, note: "经游客中心换乘环保车与观光电梯下谷底游三桥", metro: "70岁以上免大门票", query: "武隆天生三桥" },
        { name: "德福火锅(七星岗)", lat: 29.5562, lng: 106.5635, note: "返渝晚餐，耙鸡脚/耙牛肉软烂适合长辈", metro: "近 1/10号线 七星岗站", query: "德福火锅七星岗店" },
        { name: "湖广·富山美宿", lat: 29.5612, lng: 106.5838, note: "返回解放碑民宿休息", metro: "1号线 七星岗 ➔ 小什字(2站)", query: "湖广·富山江景美宿(重庆解放碑店)" }
      ],
      segments: [
        { mode: "car" },
        { mode: "car" },
        { mode: "car" },
        { mode: "metro", lineColor: "#d92626" }
      ]
    }
  },
  {
    day: 5,
    dateLabel: "12月4日（周五）",
    shortTitle: "石灰市·解放碑·李子坝·观音桥",
    title: "Day 5｜石灰市菜市场、解放碑、李子坝与观音桥",
    route: ["石灰市菜市场", "解放碑商圈", "2号线江景单轨 ➔ 李子坝轻轨穿楼", "观音桥商圈（北仓 / 我在重庆 / 星光68）"],
    driverPins: [
      {
        spot: "石灰市菜市场（上午早市）",
        pin: "石灰市菜市场（较场口 / 鲁祖庙）",
        mapQuery: "石灰市菜市场",
        reason: "就在较场口旁（距民宿打车 5 分钟 / 1号线坐 1 站），早上最具老重庆烟火气，水果、手工火锅底料与地道早点一站逛齐。"
      },
      {
        spot: "解放碑商圈",
        pin: "重庆解放碑（八一广场）",
        mapQuery: "重庆解放碑",
        reason: "从石灰市菜市场步行约 5–8 分钟即可到达解放碑，顺路逛八一好吃街与商圈。"
      },
      {
        spot: "李子坝轻轨穿楼",
        pin: "李子坝观景台",
        mapQuery: "李子坝观景台",
        reason: "马路下层观景台是拍轻轨穿楼的最佳机位，旁边步行即达口碑老店「李子坝梁山鸡」。"
      },
      {
        spot: "观音桥商圈（推荐下车点）",
        pin: "久悠茶坊（北仓文创街区）",
        mapQuery: "久悠茶坊",
        reason: "避开建新北路严重堵车！下车即文艺北仓，一路下坡步行 5 分钟到塔坪社区、「我在重庆」大屏、观音桥步行街与星光68。"
      }
    ],
    timeline: [
      {
        time: "上午 09:00–11:30",
        title: "石灰市菜市场（老重庆早市烟火气）➔ 解放碑",
        desc: "早上逛充满本地人烟火气的「石灰市菜市场」，吃一顿地道早点，挑挑新鲜应季水果（奉节脐橙、冬草莓）或现炒手工火锅底料、花椒特产；随后步行约 5–8 分钟到「解放碑」逛逛白天繁华商圈与八一好吃街。",
        tags: [
          { text: "免费免预约", type: "free" },
          { text: "本地烟火早市", type: "free" }
        ],
        metro: {
          title: "民宿 ➔ 石灰市菜市场 ➔ 解放碑",
          detail: "从民宿旁 <strong>小什字站</strong> 乘 <span class=\"line-chip line-1\">1号线</span> 仅 <strong>1 站</strong> 至 <strong>较场口站</strong>（出站步行 3 分钟即达石灰市菜市场），或直接打车 5 分钟直达。"
        },
        tip: "省力贴士：如果上午在菜市场买了不少水果或特产，距离民宿仅 1 站地铁/打车 5 分钟，也可以先放回民宿轻装再去李子坝和观音桥！"
      },
      {
        time: "中午至下午 12:00–15:30",
        title: "2号线临江单轨 ➔ 李子坝轻轨穿楼",
        desc: "从解放碑旁的「较场口站」或「临江门站」乘 2 号线一路贴着嘉陵江飞驰，亲身体验列车穿楼抵达「李子坝站」，再下楼到观景台打卡经典机位；午饭可顺路吃旁边的「李子坝梁山鸡」暖胃补体力！",
        tags: [
          { text: "免费免预约", type: "free" },
          { text: "亲身体验2号线江景单轨", type: "ticket" }
        ],
        metro: {
          title: "解放碑 ➔ 李子坝（推荐坐 2 号线！）",
          detail: "在 <span class=\"line-chip line-2\">2号线</span> <strong>较场口站</strong>（或 <strong>临江门站</strong>）上车，往鱼洞方向坐 <strong>4 站</strong>（约 12 分钟）即达 <strong>李子坝站</strong>，沿途全是嘉陵江江景！"
        }
      },
      {
        time: "下午至夜间 16:00–21:30",
        title: "观音桥商圈（北仓 ➔ 我在重庆大屏 ➔ 星光68水族馆 & 好吃街）",
        desc: "打车定位「久悠茶坊」避开建新北路堵车，由上往下轻松漫游北仓文创街区、塔坪社区与地标「我在重庆」网红大屏；逛累了进星光68广场免费看室内大水族馆吹暖气歇脚，晚上在观音桥好吃街或商场舒舒服服吃晚餐。",
        tags: [
          { text: "一路下坡不费腿", type: "free" },
          { text: "逛街美食一站搞定", type: "free" }
        ],
        metro: {
          title: "李子坝 ➔ 观音桥 & 回民宿指引",
          detail: "从李子坝打车约 15 分钟到「久悠茶坊」，或乘 <span class=\"line-chip line-2\">2号线</span> 至 <strong>牛角沱站</strong> 换乘 <span class=\"line-chip line-3\">3号线</span> 至 <strong>观音桥站</strong>。晚高峰回民宿推荐乘 <span class=\"line-chip line-3\">3号线</span> ➔ <strong>两路口站</strong> 换 <span class=\"line-chip line-1\">1号线</span> ➔ <strong>小什字站</strong>。"
        }
      }
    ],
    dining: {
      breakfast: [
        { name: "石灰市菜市场早点（现磨豆浆 / 糯米团 / 油茶 / 碗杂面）", mapQuery: "石灰市菜市场", detail: "菜市场和较场口周边遍地老重庆早餐铺，热腾腾的豌杂面、油茶、糯米团配豆浆超接地气！" }
      ],
      lunch: [
        { name: "李子坝梁山鸡（公园二鸡哥店）", mapQuery: "李子坝梁山鸡", detail: "看完轻轨穿楼步行可达！招牌药膳芋儿鸡软糯入味，芋头一抿就化，可点微辣或沙参汤锅。" },
        { name: "海关荤豆花 / 解放碑温和家常菜", mapQuery: "海关荤豆花", detail: "若在解放碑或观音桥吃午饭，三鲜小锅汤鲜温润，很合长辈口味。" }
      ],
      dinner: [
        { name: "观音桥好吃街 & 李若桃白糯米酸奶", mapQuery: "观音桥好吃街", detail: "逛商圈尝鲜烤脑花、锅巴土豆、冰粉等重庆小吃，配一杯白糯米手作酸奶清爽解腻。" },
        { name: "观音桥星光68 / 大融城地道川菜或清汤鱼", mapQuery: "重庆星光68广场", detail: "商场内空调温暖、环境舒适，适合全家坐下来舒舒服服吃顿热乎晚餐。" }
      ]
    },
    mapRoute: {
      color: "#0071e3",
      subtitle: "住宿出发 ➔ 石灰市菜市场 ➔ 解放碑 ➔ 2号线李子坝轻轨穿楼 ➔ 观音桥商圈",
      stops: [
        { name: "湖广·富山美宿", lat: 29.5612, lng: 106.5838, note: "自然醒出发，乘 1 号线 1 站至较场口或打车 5 分钟到石灰市菜市场", metro: "近 1/6号线 小什字站", query: "湖广·富山江景美宿(重庆解放碑店)" },
        { name: "石灰市菜市场", lat: 29.5554, lng: 106.5752, note: "逛本地早市吃地道早餐、挑应季水果与手工底料，随后步行 5–8 分钟到解放碑", metro: "近 1/2号线 较场口站", query: "石灰市菜市场" },
        { name: "解放碑商圈", lat: 29.5574, lng: 106.5770, note: "打卡白天解放碑商圈与八一好吃街，随后在较场口/临江门站乘 2 号线去李子坝", metro: "2号线 上车站（坐4站）", query: "重庆解放碑" },
        { name: "李子坝站 · 轻轨穿楼", isMetro: true, lat: 29.5550, lng: 106.5387, note: "亲身坐 2 号线江景单轨穿楼，下楼至观景台拍照并吃李子坝梁山鸡", metro: "2号线 下车站", query: "李子坝观景台" },
        { name: "观音桥商圈（北仓 / 我在重庆 / 星光68）", lat: 29.5738, lng: 106.5321, note: "逛北仓、打卡「我在重庆」大屏、免费看星光68水族馆与好吃街晚餐，返程3换1回小什字", metro: "近 3/9号线 观音桥站", query: "重庆星光68广场" }
      ],
      segments: [
        { mode: "car" },
        { mode: "walk" },
        { mode: "metro", lineColor: "#0f7b3e" },
        { mode: "car" }
      ]
    }
  },
  {
    day: 6,
    dateLabel: "12月5日（周六）",
    shortTitle: "白象居·索道·下浩里·长嘉汇",
    title: "Day 6｜白象居、长江索道、下浩里与长嘉汇购物中心",
    route: ["白象居（10楼平街入口）", "长江索道（跨江至南岸）", "下浩里老街", "长嘉汇购物中心（两江夜景）"],
    driverPins: [
      {
        spot: "白象居（省力平街入口）",
        pin: "白象居（解放东路 / 1号楼平街入口）",
        mapQuery: "白象居",
        reason: "就在民宿附近（步行约 8–10 分钟或打车 3 分钟）！从解放东路 10 楼平街进入最省力，免爬楼梯，轻松拍「长江索道穿楼同框」网红机位。"
      },
      {
        spot: "长江索道（北站出发）",
        pin: "长江索道北站（小什字）",
        mapQuery: "长江索道北站",
        reason: "逛完白象居步行约 5 分钟即达索道北站，单程跨江直达南岸上新街旁，顺路连着玩下浩里！"
      },
      {
        spot: "下浩里老街（由上往下逛）",
        pin: "上新街地铁站1号口（下浩里）",
        mapQuery: "上新街地铁站1号口",
        reason: "索道南站步行约 8–10 分钟即达，从上往下漫游不废腿，园内览月台、比利时大使馆旧址等处配有直梯扶梯。"
      },
      {
        spot: "长嘉汇购物中心（收官夜景）",
        pin: "长嘉汇购物公园（弹子石老街旁）",
        mapQuery: "长嘉汇购物公园",
        reason: "直面来福士与两江交汇璀璨全景，室内暖气舒适、餐厅与超市齐全，重庆最后一晚完美收官！"
      }
    ],
    timeline: [
      {
        time: "上午 09:30–11:30",
        title: "白象居（经典魔幻居民楼 · 索道同框机位）",
        desc: "从民宿步行约 8–10 分钟即可到达著名的 24 层无电梯魔幻建筑「白象居」。从解放东路 10 楼平街入口轻松进入，在 3 号楼与 4 号楼空中连廊打卡「长江索道同框」与来福士绝佳机位！",
        tags: [
          { text: "免费免预约", type: "free" },
          { text: "从10楼平街入最省力", type: "free" }
        ],
        metro: {
          title: "就在民宿附近",
          detail: "从 <strong>湖广·富山美宿</strong> 步行约 8–10 分钟或打车 3 分钟直达白象居；逛完步行 5 分钟就能无缝衔接 <strong>长江索道北站</strong>！"
        },
        tip: "贴心提醒：白象居为本地居民楼，请轻声参观勿打扰住户；认准解放东路平街入口，避免从江边白象街底楼爬楼梯。"
      },
      {
        time: "中午 11:30–13:00",
        title: "长江索道（北站 ➔ 南站 · 空中跨江飞渡）",
        desc: "从白象居步行 5 分钟至「长江索道北站」，乘单程索道（30 元，当天线上预约）凌空跨越长江抵达南岸「长江索道南站」，360° 俯瞰两岸山城风貌！",
        tags: [
          { text: "当天线上预约·单程30元", type: "book" },
          { text: "空中跨江体验", type: "ticket" }
        ],
        metro: {
          title: "大雾停运或排队太长？地铁 1 站平替直达！",
          detail: "若遇大雾停运或排队过长，可在索道北站旁的 <strong>小什字站</strong> 乘 <span class=\"line-chip line-6\">6号线</span> 仅 <strong>1 站</strong> 过江直达 <strong>上新街站</strong>（1号口出即下浩里）！"
        },
        tip: "天气提示：大雾、暴雨或大风天索道可能临时停运，上午出门前可先在「长江索道」公众号查看实时排队与运行状态。"
      },
      {
        time: "下午 13:30–16:30",
        title: "下浩里老街（青砖吊脚楼 · 江景喝茶慢游）",
        desc: "由索道南站顺路步行至上新街 1 号口，由上往下轻松漫游「下浩里」（顺路连通龙门浩老街），在东水门大桥与长江映衬下喝杯盖碗茶歇脚拍照，长辈节奏超舒服。",
        tags: [
          { text: "免费免预约", type: "free" },
          { text: "园内直梯扶梯省力", type: "free" }
        ],
        tip: "省力设施：下浩里/龙门浩园内览月台旁、比利时大使馆旧址旁、福门天桥等处均设有便民直梯和扶梯。"
      },
      {
        time: "傍晚至夜间 17:00–21:30",
        title: "长嘉汇购物中心（两江交汇观景台 · 重庆告别晚餐）➔ 回民宿打包",
        desc: "从下浩里打车约 10 分钟或乘环线 2 站前往「长嘉汇购物中心」（紧邻弹子石老街）。在室外两江观景台正对来福士与渝中半岛看璀璨夜景，室内暖和逛街、补买伴手礼并享用重庆最后一晚告别晚餐，饭后回民宿打包整理行李，准备明早 08:00 出发机场回家！",
        tags: [
          { text: "两江交汇收官夜景", type: "free" },
          { text: "次日 08:00 出发机场", type: "book" }
        ],
        metro: {
          title: "下浩里 ➔ 长嘉汇 & 返程回民宿指引",
          detail: "从 <strong>上新街站</strong> 乘 <span class=\"line-chip line-loop\">环线</span> 坐 <strong>2 站</strong> 至 <strong>弹子石站</strong>（或打车约 10 分钟直达长嘉汇）。返程若晚高峰堵车，乘 <span class=\"line-chip line-loop\">环线</span> 回 <strong>上新街站</strong> 换 <span class=\"line-chip line-6\">6号线</span> 仅 <strong>1 站</strong> 回 <strong>小什字站</strong>！"
        }
      }
    ],
    dining: {
      breakfast: [
        { name: "必吃补打卡 · 重庆碗杂面 / 鬼包子（民宿周边）", mapQuery: "花市豌杂面 解放碑", detail: "离渝前再吃一碗心心念念的干溜碗杂面或热腾腾酱肉包配小米粥！" }
      ],
      lunch: [
        { name: "下浩里江景茶馆 & 简餐 / 南岸豆花饭", mapQuery: "下浩里老街", detail: "过江后先在上新街/下浩里吃顿清淡家常菜或豆花饭，下午在江景茶馆喝茶歇脚。" }
      ],
      dinner: [
        { name: "长嘉汇购物中心江景餐厅（温和川菜 / 清汤鱼 / 粤菜）", mapQuery: "长嘉汇购物公园", detail: "商场内选择极多、环境温暖舒适，正对来福士夜景吃一顿丰盛的重庆告别晚餐！" },
        { name: "南大人烤肉（南滨路一线江景）", mapQuery: "南大人烤肉 南滨路", detail: "营业时间 16:00–24:00，边吃烤肉边赏南滨路与来福士一线璀璨夜景。" }
      ]
    },
    mapRoute: {
      color: "#0071e3",
      subtitle: "住宿出发 ➔ 白象居 ➔ 长江索道(北站➔南站) ➔ 下浩里老街 ➔ 长嘉汇购物中心",
      stops: [
        { name: "湖广·富山美宿", lat: 29.5612, lng: 106.5838, note: "早上周边吃早餐后步行约 8–10 分钟前往白象居", metro: "步行出发", query: "湖广·富山江景美宿(重庆解放碑店)" },
        { name: "白象居（10楼平街入口）", lat: 29.5579, lng: 106.5844, note: "从解放东路平街进入免爬楼，3–4号楼连廊拍索道穿楼同框", metro: "步行约 5 分钟至索道北站", query: "白象居" },
        { name: "长江索道北站", lat: 29.5596, lng: 106.5841, note: "乘索道凌空跨江至南岸（若大雾/排队久可于旁小什字站乘6号线1站到上新街）", metro: "索道出发站", query: "长江索道北站" },
        { name: "长江索道南站", lat: 29.5554, lng: 106.5889, note: "抵达南岸，步行顺路进入下浩里老街", metro: "近 6号线/环线 上新街站", query: "长江索道南站" },
        { name: "下浩里老街", lat: 29.5589, lng: 106.5936, note: "上新街1号口由上往下漫游，直梯扶梯不废腿，江景茶馆喝茶拍照", metro: "上新街站乘环线2站或打车10分钟", query: "上新街地铁站1号口" },
        { name: "长嘉汇购物中心", lat: 29.5792, lng: 106.5919, note: "两江交汇观景台赏收官夜景、室内逛街补特产吃告别晚餐，返程回民宿打包", metro: "近 环线 弹子石站", query: "长嘉汇购物公园" }
      ],
      segments: [
        { mode: "walk" },
        { mode: "walk" },
        { mode: "cable", lineColor: "#0071e3" },
        { mode: "walk" },
        { mode: "car" }
      ]
    }
  },
  {
    day: 7,
    dateLabel: "12月6日（周日）",
    shortTitle: "机场回家",
    title: "Day 7｜退房送机 · 机场回家（返回槟城）",
    route: ["08:00 民宿退房出发", "重庆江北机场 T3 值机", "11:05 HU7172 飞海口", "16:30 HU477 返回槟城"],
    driverPins: [
      {
        spot: "返程送机（12月6日）",
        pin: "重庆江北国际机场T3航站楼",
        mapQuery: "重庆江北国际机场T3航站楼",
        reason: "海南航空 HU7172 于 11:05 从 T3 航站楼起飞，建议 08:00 出发，留足值机与安检时间。"
      }
    ],
    timeline: [
      {
        time: "08:00 出发",
        title: "民宿退房 ➔ 包车前往重庆江北国际机场 T3 航站楼",
        desc: "检查房间不遗漏护照、充电器、眼镜等物品，乘包车直达江北机场 T3 航站楼办理托运与值机。",
        tags: [
          { text: "T3 航站楼出发", type: "book" },
          { text: "行李直挂槟城", type: "free" }
        ],
        metro: {
          title: "机场备选地铁（行李较多首选包车直达）",
          detail: "如需搭地铁：<span class=\"line-chip line-6\">6号线</span> <strong>小什字站</strong> ➔ <strong>红土地站</strong> 换乘 <span class=\"line-chip line-10\">10号线</span> ➔ <strong>江北机场T3航站楼站</strong>（全程约 45 分钟，注意 10 号线直达 T3，3 号线仅到 T2）。"
        },
        tip: "重要提醒：12月6日航班在江北机场 T3 航站楼起飞（非 T2），切勿跑错航站楼！"
      },
      {
        time: "11:05 – 19:40",
        title: "HU7172 飞海口（T2 中转 3h15m）➔ HU477 返回槟城",
        desc: "11:05 起飞，13:15 抵达海口美兰 T2（行李直挂无需提取）；16:30 转乘 HU477，19:40 平安抵达槟城国际机场。",
        tags: [{ text: "19:40 抵达槟城", type: "ticket" }]
      }
    ],
    dining: {
      breakfast: [
        { name: "民宿附近早点 / 江北机场 T3 热汤面", mapQuery: "重庆江北国际机场T3航站楼", detail: "08:00 出发前买热包子豆浆，或到 T3 候机厅吃碗热汤面。" }
      ],
      lunch: [
        { name: "海口美兰机场 T2 中转午餐", detail: "13:15 抵达海口 T2 中转 3 小时，可在航站楼内悠闲吃顿海南鸡饭或汤粉。" }
      ],
      dinner: [
        { name: "航班机餐 / 19:40 返抵槟城晚餐", detail: "平安回到槟城后再吃顿熟悉的本地宵夜或回家休息。" }
      ]
    },
    mapRoute: {
      color: "#2e7350",
      subtitle: "返程送机路线（湖广·富山美宿 ➔ 重庆江北国际机场 T3 航站楼）",
      stops: [
        { name: "湖广·富山美宿", lat: 29.5612, lng: 106.5838, note: "12月6日早上 08:00 退房包车出发", metro: "近 1/6号线 小什字站", query: "湖广·富山江景美宿(重庆解放碑店)" },
        { name: "江北国际机场 T3", lat: 29.7100, lng: 106.6513, note: "11:05 海南航空 HU7172 起飞经海口返回槟城", metro: "10号线 江北机场T3航站楼站", query: "重庆江北国际机场T3航站楼" }
      ],
      segments: [
        { mode: "car" }
      ]
    }
  }
];

const RESERVATION_GROUPS = [
  {
    id: "advance-1",
    title: "提前 1 天预约 / 购票",
    badgeText: "Day 1 抵达当天记得办",
    badgeClass: "timing-1d",
    items: [
      {
        id: "liangjiangyou",
        name: "重庆两江游船（Day 2 · 12月1日周二晚游玩）",
        account: "重庆两江游 / 交运两江游",
        detail: "航程约 45–60 分钟 · 提前选好朝天门登船码头与发船班次（约 19:30/20:00 班次看夜景最佳）",
        visitDayIndex: 2,
        advanceDays: 1
      },
      {
        id: "sanxia",
        name: "三峡博物馆（备选景点 · 游玩前 1 天预约）",
        account: "重庆中国三峡博物馆",
        detail: "免费 · 09:00–17:00（16:30停止入馆，周一闭馆）",
        visitDayIndex: 5,
        advanceDays: 1
      },
      {
        id: "dalitang",
        name: "人民大礼堂（备选景点 · 游玩前 1 天预约）",
        account: "重庆市人民大礼堂",
        detail: "外观免费 / 内部 8元 · 08:00–18:00（17:30停止售票）",
        visitDayIndex: 5,
        advanceDays: 1
      }
    ]
  },
  {
    id: "advance-3",
    title: "提前 3 天预约（备选）",
    badgeText: "如需顺道参观再约",
    badgeClass: "timing-3d",
    items: [
      {
        id: "huguang",
        name: "湖广会馆（备选景点 · 就在民宿旁）",
        account: "重庆湖广会馆",
        detail: "门票 32元 · 09:00–18:00（17:00停止检票）",
        visitDayIndex: 5,
        advanceDays: 3
      }
    ]
  },
  {
    id: "same-day",
    title: "当天线上预约",
    badgeText: "出行当日操作",
    badgeClass: "timing-0d",
    items: [
      {
        id: "suodao",
        name: "长江索道（Day 6 · 12月5日周六游玩）",
        account: "长江索道",
        detail: "单程 30元 · 08:00–22:00（21:30停止入场，大雾/暴雨/大风可能停运）",
        visitDayIndex: 6,
        advanceDays: 0
      },
      {
        id: "xiaodu",
        name: "两江小渡（Day 2 白天或 Day 6 灵活体验）",
        account: "两江小渡预约预订",
        detail: "票价 15元 · 09:00–17:30（朝天门/洪崖洞/弹子石往返轮渡）",
        visitDayIndex: 2,
        advanceDays: 0
      }
    ]
  }
];

const FREE_SPOTS = ["洪崖洞", "朝天门广场", "石灰市菜市场", "白象居", "下浩里", "长嘉汇观景台"];

const FOOD_ITEMS = [
  {
    category: "mild",
    badge: "必吃美食 · 可免辣/微辣",
    name: "重庆碗杂面（花市豌杂面）",
    area: "解放碑较场口民生路（近民宿）",
    mapQuery: "花市豌杂面 解放碑",
    dishes: "重庆必吃灵魂面食！绵密软糯的炖豌豆配上香浓肉末杂酱，拌匀裹满碱水面。推荐干溜碗杂面（参考价 12–15 元，不吃辣可提前嘱咐免辣或微微辣）。"
  },
  {
    category: "mild",
    badge: "不辣 · 温和家常",
    name: "三条凳饭店",
    area: "解放碑磨坊巷",
    mapQuery: "三条凳饭店 解放碑",
    dishes: "招牌软烂蹄花汤、红烧肘子。居民楼下的地道老店，软糯暖胃不辣。"
  },
  {
    category: "mild",
    badge: "不辣 · 传统川菜",
    name: "尘香传统川菜馆",
    area: "解放碑（14年老店）",
    mapQuery: "尘香传统川菜馆 解放碑",
    dishes: "鸡豆花、宫保虾球、鱼香肉丝、手工汤圆。清淡与经典川味兼具。"
  },
  {
    category: "mild",
    badge: "清爽 · 不辣面食",
    name: "王胖娃面",
    area: "市区 / 观音桥可安排",
    mapQuery: "王胖娃面",
    dishes: "现炒番茄杂酱面、莲藕抄手。酸甜鲜香、清爽不辣，长辈吃着很舒服。"
  },
  {
    category: "mild",
    badge: "汤鲜 · 温润软嫩",
    name: "海关荤豆花",
    area: "南岸 / 市区",
    mapQuery: "海关荤豆花",
    dishes: "三鲜小锅约30元，含猪肝、瘦肉、豆芽、番茄、鹌鹑蛋等，豆腐嫩滑、汤鲜温润。"
  },
  {
    category: "mild",
    badge: "早餐 / 夜宵暖胃",
    name: "鬼包子",
    area: "市区老字号",
    mapQuery: "鬼包子",
    dishes: "酱肉包配热小米粥，热乎暄软，特别适合长辈当早餐或夜宵。"
  },
  {
    category: "mild",
    badge: "香甜 · 手工早餐",
    name: "范孃孃糯米团",
    area: "市区特色早点",
    mapQuery: "范孃孃糯米团",
    dishes: "手工糯米裹黄豆粉白糖，夹酥脆油条，甜香软糯有嚼劲。"
  },
  {
    category: "spicy",
    badge: "地道老火锅",
    name: "德福火锅（七星岗店）",
    area: "七星岗（二十多年居民楼老店）",
    mapQuery: "德福火锅 七星岗店",
    dishes: "锅底免费！耙鸡脚、耙牛肉软烂入味适合长辈，记得点鸳鸯锅。"
  },
  {
    category: "spicy",
    badge: "地道老火锅",
    name: "黄家码头老火锅 / 唐红英火锅 / 利火锅",
    area: "临江门 / 七星岗等",
    mapQuery: "唐红英火锅 临江门",
    dishes: "本地人常去的老火锅备选：黄家码头老火锅、唐红英火锅（临江门）、利火锅（七星岗）。"
  },
  {
    category: "spicy",
    badge: "火锅 + 冰稀饭解辣",
    name: "王胖娃火锅",
    area: "市区老火锅",
    mapQuery: "王胖娃火锅",
    dishes: "地道重庆老火锅，店里有冰稀饭解辣，吃辣后喝一碗很舒服。"
  },
  {
    category: "spicy",
    badge: "冰爽解辣小吃",
    name: "眼镜凉虾凉糕 & 李凉虾",
    area: "街头老牌小吃",
    mapQuery: "眼镜凉虾凉糕",
    dishes: "眼镜凉虾凉糕（17:30后出摊）、李凉虾，红糖冰爽细腻，吃火锅绝佳解辣搭档。"
  },
  {
    category: "spicy",
    badge: "现炸与老式糕点",
    name: "肖炮现炸酥肉 & 熨斗糕",
    area: "街边人气小吃",
    mapQuery: "肖炮现炸酥肉",
    dishes: "现炸酥肉外酥里嫩，老式熨斗糕米香浓郁、外脆内软，适合全家分着尝鲜。"
  },
  {
    category: "spicy",
    badge: "清甜解辣甜品",
    name: "李若桃（白糯米 + 手作酸奶）",
    area: "人气饮品甜品",
    mapQuery: "李若桃",
    dishes: "软糯白糯米搭配醇厚手作酸奶，清甜不腻，解辣又爽口。"
  }
];

const TIPS_ACCORDION = [
  {
    id: "tip-food",
    icon: "utensils",
    title: "饮食注意与小面参考价",
    defaultOpen: true,
    bullets: [
      "重庆美食偏麻辣，不吃辣务必提前告知服务员点<strong>微微辣或鸳鸯锅</strong>。",
      "全家出行建议<strong>随身备好肠胃药、消食片</strong>，饮食循序渐进更安心。",
      "重庆小面正常参考价：<strong>素小面约 7–10元 / 二两</strong>，<strong>豌杂面约 12–15元</strong>，心里有数不怕被宰。"
    ]
  },
  {
    id: "tip-scam",
    icon: "shield-check",
    title: "防骗防宰重点提醒（务必告知长辈）",
    defaultOpen: true,
    bullets: [
      "<strong>洪崖洞全免费：</strong>所有电梯和通道均免费，切勿轻信任何收费“快速通道”或“内部员工通道”。",
      "<strong>拒绝主动合影：</strong>街边主动要求合影的“网红摄影师”或卡通铜人会收取高额费用，切勿上前拍照。",
      "<strong>拒绝黄牛拉客：</strong>勿信长江索道黄牛“插队”（现场严格按预约时段叫号），也勿轻信景区门口拉客导游。",
      "<strong>避雷路边水果：</strong>颜色发亮的“金西梅”（多为色素泡制）与景区附近超大个“把把柑”（价格虚高、易诈称且水分不足）均不要购买。"
    ]
  },
  {
    id: "tip-safety",
    icon: "footprints",
    title: "出行安全、地铁换乘、采买与机场提醒",
    defaultOpen: false,
    bullets: [
      "<strong>穿对鞋子：</strong>山城坡道台阶多，全员务必穿舒适防滑的<strong>平底鞋或运动鞋</strong>；切勿尝试共享电动车。",
      "<strong>晚高峰换乘地铁：</strong>若市区包车遇晚高峰拥堵，可灵活换乘地铁，打开支付宝/微信搜索 <button type=\"button\" class=\"inline-copy-chip\" data-copy=\"重庆轨道交通乘车码\">「重庆轨道交通乘车码」<span class=\"chip-copy-tag\">复制</span></button> 扫码进站。",
      "<strong>伴手礼去哪买：</strong>特产切勿在景区或特产店购买，直接让包车司机载去<strong>大型超市或本地菜市场</strong>，平价且正宗。",
      "<strong>航站楼确认：</strong>我们往返重庆均在<strong>江北国际机场 T3 航站楼</strong>（12月6日 HU7172 11:05 起飞），切勿跑错到 T2 航站楼。"
    ]
  }
];

/* ==========================================================================
   状态与工具函数
   ========================================================================== */
let currentDay = 0;
let currentFoodFilter = "all";
let activeDayMap = null;
const DEFAULT_ARRIVAL_DATE = "2026-11-30";
const STORAGE_KEY_CHECKS = "cq2026_reservation_checks_v1";
const STORAGE_KEY_DATE = "cq2026_departure_date_v2";
const STORAGE_KEY_FONT = "cq2026_font_scale_v2";

function loadCheckedMap() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_CHECKS) || "{}");
  } catch {
    return {};
  }
}

function saveCheckedMap(map) {
  try {
    localStorage.setItem(STORAGE_KEY_CHECKS, JSON.stringify(map));
  } catch {
    // ignore
  }
}

let toastTimer = null;
function showToast(message) {
  const toastEl = document.getElementById("toast");
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

async function copyText(text, triggerBtn) {
  let success = false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      success = true;
    } catch {
      success = false;
    }
  }
  if (!success) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      success = document.execCommand("copy");
    } catch {
      success = false;
    }
    document.body.removeChild(textarea);
  }

  if (success) {
    showToast(isEn() ? `Copied: "${text}"` : `已复制：「${text}」`);
    if (triggerBtn && triggerBtn.classList.contains("copy-btn")) {
      const labelSpan = triggerBtn.querySelector(".btn-label");
      const original = triggerBtn.dataset.label || (isEn() ? "Copy Pin" : "复制定位");
      triggerBtn.classList.add("is-copied");
      if (labelSpan) {
        labelSpan.textContent = isEn() ? "Copied" : "已复制";
      } else {
        triggerBtn.innerHTML = `${lucideIcon("check", "icon-sm")}<span>${isEn() ? "Copied" : "已复制"}</span>`;
      }
      setTimeout(() => {
        triggerBtn.classList.remove("is-copied");
        const nextLabel = triggerBtn.dataset.label || original;
        if (labelSpan) {
          labelSpan.textContent = nextLabel;
        } else {
          triggerBtn.innerHTML = `${lucideIcon("copy", "icon-sm")}<span>${nextLabel}</span>`;
        }
      }, 1800);
    }
  } else {
    showToast(isEn() ? "Long press text to copy manually" : "请长按文字手动复制");
  }
}

function formatMonthDay(dateObj) {
  const m = dateObj.getMonth() + 1;
  const d = dateObj.getDate();
  if (isEn()) {
    const mons = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const wds = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return `${mons[dateObj.getMonth()]} ${d} (${wds[dateObj.getDay()]})`;
  }
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${m}月${d}日（${weekdays[dateObj.getDay()]}）`;
}

function computeBookingDate(departureStr, visitDayIndex, advanceDays) {
  if (!departureStr) return "";
  const [y, m, d] = departureStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + (visitDayIndex - 1) - advanceDays);
  return formatMonthDay(date);
}

/* ==========================================================================
   字号切换初始化
   ========================================================================== */
function initFontScale() {
  const validScales = ["large", "medium", "small"];
  const rawSaved = localStorage.getItem(STORAGE_KEY_FONT);
  const saved = validScales.includes(rawSaved) ? rawSaved : "large";
  applyFontScale(saved);

  document.querySelectorAll(".font-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const scale = validScales.includes(btn.dataset.scale) ? btn.dataset.scale : "large";
      applyFontScale(scale);
      try {
        localStorage.setItem(STORAGE_KEY_FONT, scale);
      } catch {
        // ignore
      }
      const names = isEn()
        ? { large: "Large font", medium: "Medium font", small: "Small font" }
        : { large: "大字号", medium: "中字号", small: "小字号" };
      showToast(isEn() ? `Switched to: ${names[scale]}` : `已切换为：${names[scale] || "大字号"}`);
    });
  });
}

function applyFontScale(scale) {
  document.documentElement.setAttribute("data-font-scale", scale);
  document.body.setAttribute("data-font-scale", scale);
  document.querySelectorAll(".font-btn").forEach((btn) => {
    const isActive = btn.dataset.scale === scale;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

/* ==========================================================================
   渲染每日底部高德实景路线图（清晰编号起点 1 → 2 → 3 + 沿真实马路/轨交连线）
   ========================================================================== */
const roadRouteCache = {};

async function fetchRoadSegmentGcj(stopA, stopB, profile = "driving") {
  const key = `${profile}:${stopA.lng},${stopA.lat}->${stopB.lng},${stopB.lat}`;
  if (roadRouteCache[key]) return roadRouteCache[key];

  try {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${stopA.lng},${stopA.lat};${stopB.lng},${stopB.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const coords = json && json.routes && json.routes[0] && json.routes[0].geometry && json.routes[0].geometry.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    const gcjLine = coords.map(([lng, lat]) => wgs84ToGcj02(lat, lng));
    roadRouteCache[key] = gcjLine;
    return gcjLine;
  } catch {
    return null;
  }
}

const STORAGE_KEY_HIDDEN_STOPS = "cq2026_hidden_stops_v1";

function loadHiddenStopsMap() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_HIDDEN_STOPS) || "{}");
  } catch {
    return {};
  }
}

function saveHiddenStopsMap(map) {
  try {
    localStorage.setItem(STORAGE_KEY_HIDDEN_STOPS, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function getHiddenStopsForDay(dayNum) {
  const map = loadHiddenStopsMap();
  const arr = map[String(dayNum)];
  return Array.isArray(arr) ? arr : [];
}

function hideStopForDay(dayNum, stopIdx) {
  const map = loadHiddenStopsMap();
  const key = String(dayNum);
  const current = Array.isArray(map[key]) ? map[key] : [];
  if (!current.includes(stopIdx)) {
    current.push(stopIdx);
    map[key] = current;
    saveHiddenStopsMap(map);
  }
}

function restoreLastStopForDay(dayNum) {
  const map = loadHiddenStopsMap();
  const key = String(dayNum);
  const current = Array.isArray(map[key]) ? map[key] : [];
  if (current.length > 0) {
    current.pop();
    map[key] = current;
    saveHiddenStopsMap(map);
  }
}

function restoreAllStopsForDay(dayNum) {
  const map = loadHiddenStopsMap();
  delete map[String(dayNum)];
  saveHiddenStopsMap(map);
}

function buildTeardropPinSvg(num, fillColor) {
  return `
    <svg class="map-teardrop-svg" viewBox="0 0 36 46" width="34" height="44" xmlns="http://www.w3.org/2000/svg">
      <path d="M18 44 C18 44 4 28.5 4 17.5 C4 9.5 10.3 3 18 3 C25.7 3 32 9.5 32 17.5 C32 28.5 18 44 18 44 Z" fill="${fillColor}" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" />
      <text x="18" y="22.5" text-anchor="middle" fill="#ffffff" font-size="14.5" font-weight="700" font-family="Inter, Noto Sans SC, sans-serif">${num}</text>
    </svg>
  `;
}

function renderDayRouteMap(dayData) {
  if (activeDayMap) {
    activeDayMap.remove();
    activeDayMap = null;
  }

  const mapEl = document.getElementById("dayRouteMap");
  if (!mapEl || !dayData.mapRoute || typeof L === "undefined") return;

  const { stops, segments } = dayData.mapRoute;
  const gcjPoints = stops.map((s) => wgs84ToGcj02(s.lat, s.lng));

  const map = L.map(mapEl, {
    scrollWheelZoom: true,
    zoomControl: true
  });
  activeDayMap = map;

  const amapTile = L.tileLayer(
    "https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=2&style=8&x={x}&y={y}&z={z}",
    {
      subdomains: ["1", "2", "3", "4"],
      maxZoom: 18,
      minZoom: 7,
      attribution: "地图底图 © 高德地图"
    }
  );

  let fallbackAdded = false;
  amapTile.on("tileerror", () => {
    if (!fallbackAdded) {
      fallbackAdded = true;
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "© OpenStreetMap"
      }).addTo(map);
    }
  });
  amapTile.addTo(map);

  const hiddenSet = new Set(getHiddenStopsForDay(dayData.day));

  for (let i = 0; i < gcjPoints.length - 1; i += 1) {
    if (hiddenSet.has(i) || hiddenSet.has(i + 1)) continue;
    const p1 = gcjPoints[i];
    const p2 = gcjPoints[i + 1];
    const seg = (segments && segments[i]) || { mode: "car" };
    const mode = seg.mode || "car";
    const isTransit = mode === "metro" || mode === "cable" || mode === "ferry";
    const segColor = isTransit ? "#18181b" : "#23476a";

    const outlineLine = L.polyline([p1, p2], {
      color: "#ffffff",
      weight: isTransit ? 8 : 7,
      opacity: 0.92,
      lineCap: "round",
      lineJoin: "round"
    }).addTo(map);

    const routeLine = L.polyline([p1, p2], {
      color: segColor,
      weight: isTransit ? 4.5 : 4,
      opacity: 0.92,
      dashArray: mode === "metro" ? "8 6" : isTransit ? "6 6" : null,
      lineCap: "round",
      lineJoin: "round"
    }).addTo(map);

    if (mode === "walk" || mode === "car") {
      const osrmProfile = mode === "walk" ? "foot" : "driving";
      fetchRoadSegmentGcj(stops[i], stops[i + 1], osrmProfile).then((roadCoords) => {
        if (activeDayMap !== map || !roadCoords) return;
        outlineLine.setLatLngs(roadCoords);
        routeLine.setLatLngs(roadCoords);
      });
    }
  }

  const markers = {};
  const visiblePoints = [];
  stops.forEach((stop, idx) => {
    if (hiddenSet.has(idx)) return;
    const pos = gcjPoints[idx];
    visiblePoints.push(pos);
    const isFirstVisible = visiblePoints.length === 1;
    const pinColor = isFirstVisible ? "#23476a" : "#18181b";

    const stopIcon = L.divIcon({
      className: "map-teardrop-wrap",
      html: buildTeardropPinSvg(idx + 1, pinColor),
      iconSize: [34, 44],
      iconAnchor: [17, 43],
      popupAnchor: [0, -38]
    });

    const popupHtml = `
      <div class="map-popup-title">${idx + 1}. ${stop.name}</div>
      <p class="map-popup-note">${stop.note}</p>
      ${stop.metro ? `<div class="map-popup-metro">${lucideIcon("train-front", "icon-sm")}<span>${stop.metro}</span></div>` : ""}
      <a class="map-popup-link" href="${buildAmapUrl(stop.query || stop.name)}" target="_blank" rel="noopener noreferrer">${lucideIcon("map-pin", "icon-sm")}<span>${isEn() ? "Open in Amap" : "在高德地图打开"}</span></a>
    `;

    const marker = L.marker(pos, { icon: stopIcon, zIndexOffset: isFirstVisible ? 700 : 500 + idx })
      .addTo(map)
      .bindPopup(popupHtml);
    markers[idx] = { marker, pos };
  });

  const fitTargets = visiblePoints.length ? visiblePoints : gcjPoints;
  const bounds = L.latLngBounds(fitTargets);
  const fitAll = () => {
    if (fitTargets.length === 1) {
      map.setView(fitTargets[0], 15);
    } else {
      map.fitBounds(bounds, { padding: [52, 52], maxZoom: 15 });
    }
  };
  fitAll();

  // 恢复全景视野按钮
  const resetBtn = document.getElementById("resetMapBoundsBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      map.closePopup();
      fitAll();
    });
  }

  // 点击下方图例快速定位到对应站点
  document.querySelectorAll(".map-legend-stop").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.stopIdx);
      const item = markers[idx];
      if (!item) return;
      map.flyTo(item.pos, Math.max(map.getZoom(), 15), { duration: 0.6 });
      item.marker.openPopup();
    });
  });
}

/* ==========================================================================
   渲染每日行程 Tabs 与内容
   ========================================================================== */
const STORAGE_KEY_HIDDEN_DAYS = "cq2026_hidden_days_v1";

function getHiddenDays() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY_HIDDEN_DAYS) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveHiddenDays(arr) {
  try {
    localStorage.setItem(STORAGE_KEY_HIDDEN_DAYS, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

function getVisibleDays() {
  const hiddenSet = new Set(getHiddenDays());
  return ITINERARY_DAYS.filter((d) => !hiddenSet.has(d.day));
}

function ensureValidCurrentDay() {
  const visible = getVisibleDays();
  if (visible.length === 0) {
    currentDay = null;
    return null;
  }
  if (!visible.some((d) => d.day === currentDay)) {
    currentDay = visible[0].day;
  }
  return currentDay;
}

function hideDayAndAdvance(dayId) {
  const hidden = getHiddenDays();
  if (!hidden.includes(dayId)) {
    hidden.push(dayId);
    saveHiddenDays(hidden);
  }
  ensureValidCurrentDay();
  renderDayTabs();
  renderDayPanel();
}

function restoreLastHiddenDay() {
  const hidden = getHiddenDays();
  if (!hidden.length) return;
  const restoredDay = hidden.pop();
  saveHiddenDays(hidden);
  currentDay = restoredDay;
  renderDayTabs();
  renderDayPanel();
}

function restoreAllHiddenDays() {
  saveHiddenDays([]);
  currentDay = ITINERARY_DAYS[0].day;
  renderDayTabs();
  renderDayPanel();
}

function splitDateLabel(label) {
  const m = label.match(/^(.+?)（(.+?)）$/);
  if (m) return { date: m[1], week: m[2] };
  return { date: label, week: "" };
}

function renderDayTabs() {
  ensureValidCurrentDay();
  const hidden = getHiddenDays();
  const visible = getVisibleDays();

  const restoreBar = document.getElementById("dayRestoreBar");
  if (restoreBar) {
    if (hidden.length > 0) {
      restoreBar.hidden = false;
      restoreBar.innerHTML = `
        <span>${lucideIcon("check-circle-2", "icon-sm")}<span>${
          isEn()
            ? `${hidden.length} finished day${hidden.length > 1 ? "s" : ""} hidden (saved across refresh)`
            : `已隐藏 ${hidden.length} 天已结束行程（刷新后保持记住）`
        }</span></span>
        <div class="map-restore-actions">
          <button type="button" class="map-restore-btn" id="restoreLastDayBtn">${lucideIcon("rotate-ccw", "icon-sm")}<span>${isEn() ? "Restore Last" : "恢复上一天"}</span></button>
          <button type="button" class="map-restore-btn is-all" id="restoreAllDaysBtn">${isEn() ? "Restore All" : "恢复全部天数"}</button>
        </div>
      `;
      const lastBtn = document.getElementById("restoreLastDayBtn");
      const allBtn = document.getElementById("restoreAllDaysBtn");
      if (lastBtn) {
        lastBtn.addEventListener("click", () => {
          restoreLastHiddenDay();
          showToast(isEn() ? "Restored last hidden day" : "已恢复上一天行程");
        });
      }
      if (allBtn) {
        allBtn.addEventListener("click", () => {
          restoreAllHiddenDays();
          showToast(isEn() ? "Restored all itinerary days" : "已恢复全部行程日期");
        });
      }
    } else {
      restoreBar.hidden = true;
      restoreBar.innerHTML = "";
    }
  }

  const container = document.getElementById("dayTabs");
  container.innerHTML = visible
    .map((item) => {
      const active = item.day === currentDay;
      const { date, week } = splitDateLabel(item.dateLabel);
      const dispDate = formatDateI18n(date);
      const dispWeek = formatWeekI18n(week);
      const subTag = item.dayTag
        ? `${dispWeek} · ${isEn() ? "Depart" : item.dayTag}`
        : `${dispWeek} · Day ${item.day}`;
      const dispShort = isEn() ? DAY_SHORT_TITLE_EN[item.day] || bilingualPlace(item.shortTitle) : item.shortTitle;
      return `
        <button
          type="button"
          role="tab"
          id="dayTab-${item.day}"
          aria-selected="${active ? "true" : "false"}"
          class="day-tab ${active ? "is-active" : ""}"
          data-day="${item.day}"
        >
          <span class="day-tab-date">${dispDate}</span>
          <span class="day-tab-week">${subTag}</span>
          <span class="day-tab-short">${dispShort}</span>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll(".day-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectDay(Number(btn.dataset.day));
    });
  });
}

function renderDayPanel() {
  ensureValidCurrentDay();
  const panel = document.getElementById("dayPanel");
  const pager = document.getElementById("dayPager");
  const visibleDays = getVisibleDays();

  if (visibleDays.length === 0) {
    if (activeDayMap) {
      activeDayMap.remove();
      activeDayMap = null;
    }
    if (pager) pager.hidden = true;
    panel.innerHTML = `
      <div class="all-days-done-card">
        <h3>${isEn() ? "All itinerary days are finished & hidden" : "本次重庆临时之旅的全部行程都已完成并隐藏"}</h3>
        <p>${isEn() ? "You can restore any day anytime with one tap." : "如果想回顾任何一天的安排，随时可以一键恢复。"}</p>
        <button type="button" class="copy-btn" id="restoreAllFromEmptyBtn">${lucideIcon("rotate-ccw", "icon-sm")}<span>${isEn() ? "Restore All Days" : "恢复全部行程日期"}</span></button>
      </div>
    `;
    const btn = document.getElementById("restoreAllFromEmptyBtn");
    if (btn) {
      btn.addEventListener("click", () => {
        restoreAllHiddenDays();
        showToast(isEn() ? "Restored all itinerary days" : "已恢复全部行程日期");
      });
    }
    return;
  }

  if (pager) pager.hidden = false;
  const data = ITINERARY_DAYS.find((d) => d.day === currentDay);
  if (!data) return;

  const routeHtml = data.route
    .map((step, idx) => {
      const arrow = idx < data.route.length - 1 ? `<span class="route-arrow" aria-hidden="true">${lucideIcon("arrow-right", "icon-sm")}</span>` : "";
      return `<span class="route-step">${bilingualPlace(step)}</span>${arrow}`;
    })
    .join("");

  const copyPinText = isEn() ? "Copy Pin" : "复制定位";
  const amapText = isEn() ? "Open Amap" : "高德地图";

  const driverHtml = data.driverPins
    .map(
      (pin, idx) => `
      <div class="driver-item">
        <div class="driver-item-content">
          <span class="driver-spot">${bilingualPlace(pin.spot)}</span>
          <div class="driver-pin">${lucideIcon("map-pin", "icon-sm")}<span>${isEn() ? "Pin: " : "定位「"}${bilingualPlace(pin.pin)}${isEn() ? "" : "」"}</span></div>
          <p class="driver-reason">${pin.reason}</p>
        </div>
        <div class="driver-btn-group">
          <a
            class="amap-btn amap-btn-primary"
            href="${buildAmapUrl(pin.mapQuery || pin.pin)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            ${lucideIcon("map-pin", "icon-sm")}<span>${amapText}</span>
          </a>
          <button
            type="button"
            class="copy-btn"
            id="copyPin-${data.day}-${idx}"
            data-copy="${pin.pin}"
            data-label="${copyPinText}"
          >
            ${lucideIcon("copy", "icon-sm")}<span class="btn-label">${copyPinText}</span>
          </button>
        </div>
      </div>
    `
    )
    .join("");

  const allPinsSummary = data.driverPins.map((p) => `${p.spot}：${p.pin}`).join("；");

  const dayItemsFromStore = activeItineraryItems
    .filter((it) => it.dayNumber === data.day)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const dayTimelineItems = activeItineraryItems.length
    ? dayItemsFromStore
    : extractStaticItineraryItems([data]);

  const timelineHtml = dayTimelineItems.length
    ? dayTimelineItems
        .map((step, idx) => {
          const tagsHtml = (step.tags || [])
            .map((t) => `<span class="tag tag-${t.type || "free"}">${t.text}</span>`)
            .join("");
          const metroHtml = step.metro
            ? `
              <div class="metro-box">
                <div class="metro-box-title">${lucideIcon("train-front", "icon-sm")}<span>${bilingualPlace(step.metro.title)}</span></div>
                <p class="metro-box-detail">${step.metro.detail}</p>
              </div>
            `
            : "";
          const tipHtml = step.tip ? `<div class="timeline-tip">${lucideIcon("lightbulb", "icon-sm")}<span>${step.tip}</span></div>` : "";
          const locHtml =
            step.locationName && !step.metro
              ? `<div class="timeline-tip">${lucideIcon("map-pin", "icon-sm")}<span><a href="${buildAmapUrl(step.mapQuery || step.locationName)}" target="_blank" rel="noopener noreferrer">${bilingualPlace(step.locationName)}</a></span></div>`
              : "";
          const editControlsHtml = isEditModeUnlocked
            ? `
              <div class="timeline-edit-actions">
                <button type="button" class="timeline-edit-btn" data-move-up="${step.id}" ${idx === 0 ? "disabled" : ""} title="${isEn() ? "Move Up" : "上移"}">
                  ${lucideIcon("arrow-up", "icon-sm")}
                </button>
                <button type="button" class="timeline-edit-btn" data-move-down="${step.id}" ${idx === dayTimelineItems.length - 1 ? "disabled" : ""} title="${isEn() ? "Move Down" : "下移"}">
                  ${lucideIcon("arrow-down", "icon-sm")}
                </button>
                <button type="button" class="timeline-edit-btn" data-edit-itin="${step.id}">
                  ${lucideIcon("pencil", "icon-sm")}<span>${isEn() ? "Edit" : "编辑"}</span>
                </button>
                <button type="button" class="timeline-edit-btn is-danger" data-del-itin="${step.id}">
                  ${lucideIcon("trash-2", "icon-sm")}<span>${isEn() ? "Del" : "删除"}</span>
                </button>
              </div>
            `
            : "";
          return `
            <article class="timeline-card ${step.isNature ? "is-nature" : ""}" data-itin-id="${step.id}">
              <div class="timeline-top">
                <span class="timeline-time">${step.time}</span>
                <div class="timeline-tags">${tagsHtml}</div>
              </div>
              <h4 class="timeline-title">${bilingualPlace(step.title)}</h4>
              <p class="timeline-desc">${step.desc}</p>
              ${metroHtml}
              ${locHtml}
              ${tipHtml}
              ${editControlsHtml}
            </article>
          `;
        })
        .join("")
    : `<p class="ledger-empty">${
        isEn()
          ? "No itinerary items for this day yet. Unlock Edit Mode to add one."
          : "这一天暂时没有行程项目，开启「编辑模式」即可新增。"
      }</p>`;

  const MEAL_DEFS = [
    { key: "breakfast", icon: "sunrise", label: isEn() ? "Breakfast 早餐" : "早餐" },
    { key: "lunch", icon: "sun", label: isEn() ? "Lunch 午餐" : "午餐" },
    { key: "dinner", icon: "moon", label: isEn() ? "Dinner 晚餐" : "晚餐" }
  ];

  const mealRowsHtml = MEAL_DEFS.map((m) => {
    const items = (data.dining && data.dining[m.key]) || [];
    const itemsHtml = items.length
      ? items
          .map(
            (d) => `
            <div class="dining-item">
              <div class="dining-item-head">
                <h4 class="dining-name">${lucideIcon("utensils", "icon-sm")}<span>${bilingualPlace(d.name)}</span></h4>
                ${
                  d.mapQuery
                    ? `<a class="amap-btn amap-btn-sm" href="${buildAmapUrl(d.mapQuery)}" target="_blank" rel="noopener noreferrer">${lucideIcon("map-pin", "icon-sm")}<span>${isEn() ? "Amap" : "高德搜店"}</span></a>`
                    : ""
                }
              </div>
              <p class="dining-detail">${d.detail}</p>
            </div>
          `
          )
          .join("")
      : `<p class="ledger-empty">${isEn() ? "No specific picks for this meal" : "该餐暂无特别推荐"}</p>`;

    return `
      <details class="meal-row-details">
        <summary class="meal-row-summary">
          <span class="meal-row-left">
            <span class="meal-tile-icon" aria-hidden="true">${lucideIcon(m.icon)}</span>
            <span class="meal-tile-label">${m.label}</span>
          </span>
          <span class="summary-right">
            <span class="meal-row-pill">${
              isEn() ? `${items.length} pick${items.length > 1 ? "s" : ""}` : `${items.length} 项推荐`
            }</span>
            ${lucideIcon("chevron-down", "accordion-chevron-svg")}
          </span>
        </summary>
        <div class="meal-row-body">
          <div class="dining-list-single">${itemsHtml}</div>
        </div>
      </details>
    `;
  }).join("");

  const mapRoute = data.mapRoute;
  const hiddenList = mapRoute ? getHiddenStopsForDay(data.day) : [];
  const hiddenSet = new Set(hiddenList);

  const visibleStops = mapRoute
    ? mapRoute.stops
        .map((stop, idx) => ({ stop, idx }))
        .filter(({ idx }) => !hiddenSet.has(idx))
    : [];

  const restoreBarHtml =
    hiddenList.length > 0
      ? `
        <div class="map-restore-bar">
          <span>${lucideIcon("check-circle-2", "icon-sm")}<span>${isEn() ? `${hiddenList.length} stop${hiddenList.length > 1 ? "s" : ""} hidden` : `已划走隐藏 ${hiddenList.length} 站`}</span></span>
          <div class="map-restore-actions">
            <button type="button" class="map-restore-btn" id="restoreLastStopBtn">${lucideIcon("rotate-ccw", "icon-sm")}<span>${isEn() ? "Undo" : "恢复上一站"}</span></button>
            <button type="button" class="map-restore-btn is-all" id="restoreAllStopsBtn">${isEn() ? "Restore All" : "恢复全部"}</button>
          </div>
        </div>
      `
      : "";

  const legendHtml = mapRoute
    ? visibleStops.length > 0
      ? visibleStops
          .map(({ stop, idx }, visPos) => {
            const isCurrentTop = visPos === 0;
            const badgeBg = isCurrentTop ? "#23476a" : "#18181b";
            return `
              <div class="map-legend-row" data-swipe-idx="${idx}">
                <div class="map-legend-card ${isCurrentTop ? "is-next-stop" : ""}">
                  <button type="button" class="map-legend-stop" data-stop-idx="${idx}">
                    <div class="legend-stop-main">
                      <span class="legend-num" style="background:${badgeBg};">${idx + 1}</span>
                      <div>
                        <span class="legend-name">${isCurrentTop ? `<span class="legend-next-tag">${isEn() ? "Next · " : "当前/下一站 · "}</span>` : ""}${bilingualPlace(stop.name)}</span>
                        <span class="legend-sub">${stop.metro ? `${bilingualPlace(stop.metro)} · ` : ""}${stop.note}</span>
                      </div>
                    </div>
                  </button>
                  <button type="button" class="stop-hide-btn" data-hide-idx="${idx}" title="${isEn() ? "Mark stop done & hide" : "此站已完成，点击隐藏"}" aria-label="${isEn() ? "Hide completed stop" : "此站已完成并隐藏"}">
                    ${lucideIcon("check", "icon-sm")}
                  </button>
                </div>
              </div>
            `;
          })
          .join("")
      : `<p class="ledger-empty">${isEn() ? "All stops completed & hidden. Tap Restore All above to view again." : "本日全部站点已完成并隐藏，点上方「恢复全部」可重新查看。"}</p>`
    : "";

  const mapSectionHtml = mapRoute
    ? `
      <section class="day-map-section" aria-label="${isEn() ? "Route Map" : "本日路线地图"}">
        <div class="day-map-head">
          <h4 class="day-map-title">${lucideIcon("map")}<span>${
            isEn()
              ? `Day ${data.day} Route Map (${visibleStops.length} / ${mapRoute.stops.length} stops left)`
              : `Day ${data.day} 实景路线图（剩余 ${visibleStops.length} / ${mapRoute.stops.length} 站）`
          }</span></h4>
          <div class="day-map-tools">
            <button type="button" class="map-reset-btn" id="resetMapBoundsBtn">${lucideIcon("refresh-cw", "icon-sm")}<span>${isEn() ? "Reset View" : "恢复全景视野"}</span></button>
          </div>
        </div>
        <div id="dayRouteMap" class="day-map-canvas" role="region" aria-label="${mapRoute.subtitle}"></div>
        <div class="map-legend">
          <p class="map-legend-hint">${lucideIcon("navigation", "icon-sm")}<span>${
            isEn()
              ? `Pins show stop numbers on the map; tap the check button or swipe left when done so the next stop moves to the top:`
              : `地图中倒立水滴仅标数字，详细站名见下方；某站结束后可<strong>点右侧完成勾选或向左划走</strong>，下一站会自动顶到最上方：`
          }</span></p>
          ${restoreBarHtml}
          <div class="map-legend-list">${legendHtml}</div>
        </div>
      </section>
    `
    : "";

  const dispDateLabel = formatDateLabelI18n(data.dateLabel);
  const dayBadgeLabel = data.dayTag
    ? `${isEn() ? "Departure" : data.dayTag} · ${dispDateLabel}`
    : `${isEn() ? `Day ${data.day}` : `第 ${data.day} 天`} · ${dispDateLabel}`;

  panel.innerHTML = `
    <div class="day-header">
      <div class="day-header-top">
        <span class="day-badge">${dayBadgeLabel}</span>
        <button type="button" class="hide-day-btn" id="hideCurrentDayBtn" title="${isEn() ? "Hide finished day" : "今日行程已结束，点击隐藏"}" aria-label="${isEn() ? "Hide today" : "隐藏今天已结束行程"}">${lucideIcon("check", "icon-sm")}</button>
      </div>
      <h3 class="day-title">${bilingualPlace(data.title)}</h3>
      <div class="route-trail" aria-label="${isEn() ? "Daily Route" : "当日路线"}">${routeHtml}</div>
    </div>

    <details class="driver-box-details" aria-label="${isEn() ? "Driver Navigation Pins" : "司机精准导航定位"}">
      <summary class="driver-box-summary">
        <span class="driver-box-title">${lucideIcon("car")}<span>${
          isEn() ? "Driver Navigation Pins (Amap / Copy)" : "司机精准导航定位（高德地图 / 一键复制）"
        }</span></span>
        <span class="summary-right">
          <span class="driver-summary-pill">${
            isEn() ? `${data.driverPins.length} pins` : `共 ${data.driverPins.length} 个`
          }</span>
          ${lucideIcon("chevron-down", "accordion-chevron-svg")}
        </span>
      </summary>
      <div class="driver-box-body">
        <div class="driver-body-toolbar">
          <button type="button" class="copy-all-btn" data-copy-all="${allPinsSummary}">
            ${lucideIcon("copy", "icon-sm")}<span>${isEn() ? "Copy All Pins for Driver" : "一键复制本日全部定位"}</span>
          </button>
        </div>
        <div class="driver-list">${driverHtml}</div>
      </div>
    </details>

    <div class="timeline-head-row">
      <h4 class="sub-heading">${lucideIcon("clock")}<span>${
        isEn() ? "Timeline, Metro & Highlights" : "时间线、地铁站指引与景点亮点"
      }</span></h4>
      ${
        isEditModeUnlocked
          ? `<button type="button" class="ledger-add-btn" id="addItinItemBtn">${lucideIcon("plus", "icon-sm")}<span>${
              isEn() ? "Add Item" : "新增行程项目"
            }</span></button>`
          : ""
      }
    </div>
    <div class="timeline">${timelineHtml}</div>

    <div class="day-dining">
      <h4 class="sub-heading">${lucideIcon("utensils-crossed")}<span>${
        isEn() ? "Daily Dining (Tap to expand)" : "本日餐饮推荐（点击展开）"
      }</span></h4>
      <div class="meal-rows-stack">${mealRowsHtml}</div>
    </div>

    ${mapSectionHtml}
  `;

  // PIN 编辑模式事件：新增 / 编辑 / 删除 / 上下排序
  const addItinBtn = panel.querySelector("#addItinItemBtn");
  if (addItinBtn) {
    addItinBtn.addEventListener("click", () => {
      const nextSortOrder =
        dayTimelineItems.reduce((mx, x) => Math.max(mx, Number(x.sortOrder) || 0), 0) + 1;
      openItineraryItemModal({
        dayNumber: data.day,
        item: null,
        nextSortOrder,
        isEn: isEn(),
        lucideIcon,
        onSave: async (newItem) => {
          try {
            activeItineraryItems = await saveItineraryItem({
              mode: activeTripMode,
              trip: activeTrip,
              currentItems: activeItineraryItems.length
                ? activeItineraryItems
                : extractStaticItineraryItems(ITINERARY_DAYS),
              item: newItem
            });
            renderDayPanel();
            showToast(isEn() ? "Itinerary item added" : "已新增行程项目");
          } catch (err) {
            showToast(isEn() ? `Save failed: ${err.message}` : `保存失败：${err.message}`);
          }
        }
      });
    });
  }

  panel.querySelectorAll("[data-edit-itin]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.editItin;
      const target = dayTimelineItems.find((x) => x.id === id);
      if (!target) return;
      openItineraryItemModal({
        dayNumber: data.day,
        item: target,
        nextSortOrder: target.sortOrder,
        isEn: isEn(),
        lucideIcon,
        onSave: async (updatedItem) => {
          try {
            activeItineraryItems = await saveItineraryItem({
              mode: activeTripMode,
              trip: activeTrip,
              currentItems: activeItineraryItems.length
                ? activeItineraryItems
                : extractStaticItineraryItems(ITINERARY_DAYS),
              item: updatedItem
            });
            renderDayPanel();
            showToast(isEn() ? "Itinerary item updated" : "已更新行程项目");
          } catch (err) {
            showToast(isEn() ? `Update failed: ${err.message}` : `更新失败：${err.message}`);
          }
        }
      });
    });
  });

  panel.querySelectorAll("[data-del-itin]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.delItin;
      try {
        activeItineraryItems = await deleteItineraryItem({
          mode: activeTripMode,
          trip: activeTrip,
          currentItems: activeItineraryItems.length
            ? activeItineraryItems
            : extractStaticItineraryItems(ITINERARY_DAYS),
          itemId: id
        });
        renderDayPanel();
        showToast(isEn() ? "Itinerary item deleted" : "已删除该行程项目");
      } catch (err) {
        showToast(isEn() ? `Delete failed: ${err.message}` : `删除失败：${err.message}`);
      }
    });
  });

  const handleReorder = async (itemId, direction) => {
    const ids = dayTimelineItems.map((x) => x.id);
    const idx = ids.indexOf(itemId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ids.length) return;
    [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
    try {
      activeItineraryItems = await reorderDayItineraryItems({
        mode: activeTripMode,
        trip: activeTrip,
        currentItems: activeItineraryItems.length
          ? activeItineraryItems
          : extractStaticItineraryItems(ITINERARY_DAYS),
        dayNumber: data.day,
        orderedIds: ids
      });
      renderDayPanel();
      showToast(isEn() ? "Order updated" : "已调整行程顺序");
    } catch (err) {
      showToast(isEn() ? `Reorder failed: ${err.message}` : `排序更新失败：${err.message}`);
    }
  };

  panel.querySelectorAll("[data-move-up]").forEach((btn) => {
    btn.addEventListener("click", () => handleReorder(btn.dataset.moveUp, -1));
  });
  panel.querySelectorAll("[data-move-down]").forEach((btn) => {
    btn.addEventListener("click", () => handleReorder(btn.dataset.moveDown, 1));
  });

  const hideDayBtn = panel.querySelector("#hideCurrentDayBtn");
  if (hideDayBtn) {
    hideDayBtn.addEventListener("click", () => {
      const { date } = splitDateLabel(data.dateLabel);
      hideDayAndAdvance(data.day);
      showToast(
        isEn()
          ? `Hidden ${formatDateI18n(date)} — next day will show automatically`
          : `已隐藏 ${date}，下次打开会直接显示下一天`
      );
    });
  }

  panel.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.dataset.copy, btn));
  });

  const copyAllBtn = panel.querySelector(".copy-all-btn");
  if (copyAllBtn) {
    copyAllBtn.addEventListener("click", () => copyText(copyAllBtn.dataset.copyAll));
  }

  // 站点隐藏（点击按钮或手机左滑）与恢复事件
  const handleHideStop = (idx) => {
    hideStopForDay(data.day, idx);
    renderDayPanel();
    showToast(isEn() ? `Stop #${idx + 1} hidden — next stop moved to top` : `已隐藏第 ${idx + 1} 站，下一站已移至最上方`);
  };

  panel.querySelectorAll(".stop-hide-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleHideStop(Number(btn.dataset.hideIdx)));
  });

  panel.querySelectorAll(".map-legend-row[data-swipe-idx]").forEach((row) => {
    let startX = 0;
    let startY = 0;
    row.addEventListener(
      "touchstart",
      (e) => {
        if (!e.touches[0]) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      },
      { passive: true }
    );
    row.addEventListener(
      "touchend",
      (e) => {
        if (!e.changedTouches[0]) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = Math.abs(e.changedTouches[0].clientY - startY);
        if (dx < -65 && dy < 45) {
          handleHideStop(Number(row.dataset.swipeIdx));
        }
      },
      { passive: true }
    );
  });

  const restoreLastBtn = panel.querySelector("#restoreLastStopBtn");
  if (restoreLastBtn) {
    restoreLastBtn.addEventListener("click", () => {
      restoreLastStopForDay(data.day);
      renderDayPanel();
      showToast(isEn() ? "Restored last hidden stop" : "已恢复上一站");
    });
  }

  const restoreAllBtn = panel.querySelector("#restoreAllStopsBtn");
  if (restoreAllBtn) {
    restoreAllBtn.addEventListener("click", () => {
      restoreAllStopsForDay(data.day);
      renderDayPanel();
      showToast(isEn() ? "Restored all stops for today" : "已恢复本日全部站点");
    });
  }

  const prevBtn = document.getElementById("prevDayBtn");
  const nextBtn = document.getElementById("nextDayBtn");
  const indicator = document.getElementById("pagerIndicator");
  const visIdx = visibleDays.findIndex((d) => d.day === currentDay);
  prevBtn.disabled = visIdx <= 0;
  nextBtn.disabled = visIdx < 0 || visIdx >= visibleDays.length - 1;
  const { date } = splitDateLabel(data.dateLabel);
  indicator.textContent = isEn()
    ? `${formatDateI18n(date)} (${visIdx + 1} / ${visibleDays.length})`
    : `${date}（剩余第 ${visIdx + 1} / ${visibleDays.length} 天）`;

  // 仅当「行程」面板处于可见状态时渲染 Leaflet 地图，避免隐藏容器宽高为 0
  const itinPanel = document.getElementById("panel-itinerary");
  if (itinPanel && !itinPanel.hidden) {
    renderDayRouteMap(data);
  }
}

function selectDay(dayNum, shouldScroll = false) {
  if (!ITINERARY_DAYS.some((d) => d.day === dayNum)) return;
  currentDay = dayNum;
  renderDayTabs();
  renderDayPanel();
  if (shouldScroll) {
    document.getElementById("itinerary").scrollIntoView({ behavior: "smooth" });
  }
}

/* ==========================================================================
   渲染预约清单与出发日倒计时计算
   ========================================================================== */
function renderReservations() {
  const container = document.getElementById("reservationGroups");
  const checkedMap = loadCheckedMap();
  const departureDate = document.getElementById("departureDateInput").value;

  let totalItems = 0;
  let checkedCount = 0;

  const resGroupTitlesEn = {
    "advance-1": { title: "Book 1 Day Ahead", badge: "Book on Day 1" },
    "advance-3": { title: "Book 3 Days Ahead", badge: "Book on Day 2" },
    "same-day": { title: "Same-Day Online Booking", badge: "Book on Day 6" }
  };

  const groupsHtml = RESERVATION_GROUPS.map((group) => {
    const gTitle = isEn() && resGroupTitlesEn[group.id] ? resGroupTitlesEn[group.id].title : group.title;
    const gBadge = isEn() && resGroupTitlesEn[group.id] ? resGroupTitlesEn[group.id].badge : group.badgeText;

    const itemsHtml = group.items
      .map((item) => {
        totalItems += 1;
        const isChecked = Boolean(checkedMap[item.id]);
        if (isChecked) checkedCount += 1;
        const calcDate = computeBookingDate(departureDate, item.visitDayIndex, item.advanceDays);
        const calcHtml = calcDate
          ? `<span class="res-calc-date">${lucideIcon("clock", "icon-sm")}<span>${isEn() ? "Book by: " : "建议预约日："}${calcDate}</span></span>`
          : "";

        return `
          <div class="res-item ${isChecked ? "is-checked" : ""}">
            <label class="res-check-label">
              <input
                type="checkbox"
                class="res-checkbox"
                data-res-id="${item.id}"
                ${isChecked ? "checked" : ""}
              />
              <div>
                <div class="res-item-name">${bilingualPlace(item.name)}</div>
                <div class="res-item-meta">${isEn() ? "WeChat Official Account: " : "微信公众号：「"}${item.account}${isEn() ? "" : "」"} · ${item.detail}</div>
                ${calcHtml}
              </div>
            </label>
            <button
              type="button"
              class="copy-account-btn"
              data-copy="${item.account}"
            >
              ${lucideIcon("copy", "icon-sm")}<span>${isEn() ? "Copy WeChat ID" : "复制公众号名"}</span>
            </button>
          </div>
        `;
      })
      .join("");

    return `
      <div class="res-group">
        <div class="res-group-header">
          <h3 class="res-group-title">${gTitle}</h3>
          <span class="res-timing-pill ${group.badgeClass}">${gBadge}</span>
        </div>
        <div class="res-items">${itemsHtml}</div>
      </div>
    `;
  }).join("");

  const freeGroupHtml = `
    <div class="res-group">
      <div class="res-group-header">
        <h3 class="res-group-title">${isEn() ? "No Booking Needed (Free Entry)" : "无需预约（免费直接逛）"}</h3>
        <span class="res-timing-pill timing-free">${isEn() ? "Walk-in" : "随到随逛"}</span>
      </div>
      <div class="free-spot-chips">
        ${FREE_SPOTS.map((spot) => `<span class="free-chip">${lucideIcon("check", "icon-sm")}<span>${bilingualPlace(spot)}</span></span>`).join("")}
      </div>
    </div>
  `;

  container.innerHTML = groupsHtml + freeGroupHtml;

  document.getElementById("reservationProgress").textContent = isEn()
    ? `Booked ${checkedCount} / ${totalItems}`
    : `已预约 ${checkedCount} / ${totalItems} 项`;

  container.querySelectorAll(".res-checkbox").forEach((cb) => {
    cb.addEventListener("change", () => {
      const map = loadCheckedMap();
      map[cb.dataset.resId] = cb.checked;
      saveCheckedMap(map);
      renderReservations();
    });
  });

  container.querySelectorAll(".copy-account-btn").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.dataset.copy));
  });
}

function initDepartureDate() {
  const input = document.getElementById("departureDateInput");
  const resetBtn = document.getElementById("clearDateBtn");
  const saved = localStorage.getItem(STORAGE_KEY_DATE) || DEFAULT_ARRIVAL_DATE;
  input.value = saved;
  resetBtn.hidden = input.value === DEFAULT_ARRIVAL_DATE;

  input.addEventListener("change", () => {
    try {
      localStorage.setItem(STORAGE_KEY_DATE, input.value);
    } catch {
      // ignore
    }
    resetBtn.hidden = input.value === DEFAULT_ARRIVAL_DATE;
    renderReservations();
  });

  resetBtn.addEventListener("click", () => {
    input.value = DEFAULT_ARRIVAL_DATE;
    resetBtn.hidden = true;
    try {
      localStorage.setItem(STORAGE_KEY_DATE, DEFAULT_ARRIVAL_DATE);
    } catch {
      // ignore
    }
    renderReservations();
  });
}

/* ==========================================================================
   渲染长辈友好美食指南（带高德地图链接）
   ========================================================================== */
function renderFoodGuide() {
  const grid = document.getElementById("foodGrid");
  const filtered =
    currentFoodFilter === "all"
      ? FOOD_ITEMS
      : FOOD_ITEMS.filter((item) => item.category === currentFoodFilter);

  grid.innerHTML = filtered
    .map((item) => {
      const isMild = item.category === "mild";
      return `
        <article class="food-card ${isMild ? "is-mild" : "is-spicy"}">
          <div class="food-card-top">
            <span class="food-badge ${isMild ? "badge-mild" : "badge-spicy"}">${lucideIcon(isMild ? "leaf" : "flame", "icon-sm")}<span>${item.badge}</span></span>
            <span class="food-area">${lucideIcon("map-pin", "icon-sm")}<span>${bilingualPlace(item.area)}</span></span>
          </div>
          <h3 class="food-name">${bilingualPlace(item.name)}</h3>
          <p class="food-dishes">${item.dishes}</p>
          <div class="food-card-footer">
            <a
              class="amap-btn amap-btn-sm"
              href="${buildAmapUrl(item.mapQuery || item.name)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              ${lucideIcon("map-pin", "icon-sm")}<span>${isEn() ? "Search in Amap" : "高德地图搜店"}</span>
            </a>
          </div>
        </article>
      `;
    })
    .join("");
}

function initFoodFilters() {
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentFoodFilter = btn.dataset.filter;
      document.querySelectorAll(".filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.filter === currentFoodFilter);
      });
      renderFoodGuide();
    });
  });
}

/* ==========================================================================
   渲染避坑与出行贴士折叠面板
   ========================================================================== */
function renderTipsAccordion() {
  const container = document.getElementById("tipsAccordion");
  container.innerHTML = TIPS_ACCORDION.map(
    (tip) => `
      <div class="accordion-item ${tip.defaultOpen ? "is-open" : ""}" data-tip-id="${tip.id}">
        <button
          type="button"
          class="accordion-trigger"
          aria-expanded="${tip.defaultOpen ? "true" : "false"}"
        >
          <span class="accordion-title-wrap">
            ${lucideIcon(tip.icon)}
            <span>${tip.title}</span>
          </span>
          ${lucideIcon("chevron-down", "accordion-chevron-svg")}
        </button>
        <div class="accordion-content">
          <ul class="tip-bullet-list">
            ${tip.bullets.map((b) => `<li>${b}</li>`).join("")}
          </ul>
        </div>
      </div>
    `
  ).join("");

  container.querySelectorAll(".accordion-trigger").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const item = trigger.closest(".accordion-item");
      const willOpen = !item.classList.contains("is-open");
      item.classList.toggle("is-open", willOpen);
      trigger.setAttribute("aria-expanded", String(willOpen));
      syncToggleAllTipsBtn();
    });
  });

  container.querySelectorAll(".inline-copy-chip").forEach((chip) => {
    chip.addEventListener("click", () => copyText(chip.dataset.copy));
  });

  const toggleAllBtn = document.getElementById("toggleAllTipsBtn");
  toggleAllBtn.addEventListener("click", () => {
    const items = [...container.querySelectorAll(".accordion-item")];
    const allOpen = items.every((el) => el.classList.contains("is-open"));
    items.forEach((el) => {
      el.classList.toggle("is-open", !allOpen);
      el.querySelector(".accordion-trigger").setAttribute("aria-expanded", String(!allOpen));
    });
    syncToggleAllTipsBtn();
  });

  syncToggleAllTipsBtn();
}

function syncToggleAllTipsBtn() {
  const container = document.getElementById("tipsAccordion");
  const toggleAllBtn = document.getElementById("toggleAllTipsBtn");
  const items = [...container.querySelectorAll(".accordion-item")];
  const allOpen = items.every((el) => el.classList.contains("is-open"));
  if (isEn()) {
    toggleAllBtn.textContent = allOpen ? "Collapse All" : "Expand All";
  } else {
    toggleAllBtn.textContent = allOpen ? "全部收起" : "全部展开";
  }
}

/* ==========================================================================
   一、底部 + 顶部 4 大类导航切换 & 左上角当前栏目指示（资讯 · 行程 · 行李 · 账本）
   ========================================================================== */
let currentMainTab = "info";
const VALID_TABS = ["info", "itinerary", "packing", "ledger"];
const TAB_LABELS = {
  zh: { info: "资讯", itinerary: "行程", packing: "行李", ledger: "账本" },
  en: { info: "Info", itinerary: "Itinerary", packing: "Packing", ledger: "Ledger" }
};

function getTabLabel(tabName) {
  const dict = TAB_LABELS[currentLang] || TAB_LABELS.zh;
  return dict[tabName] || dict.info;
}

function switchMainTab(tabName, updateHash = true) {
  if (!VALID_TABS.includes(tabName)) tabName = "info";
  currentMainTab = tabName;

  const pill = document.getElementById("currentTabPill");
  if (pill) {
    pill.textContent = getTabLabel(tabName);
    pill.className = `current-tab-pill tab-${tabName}`;
  }

  document.querySelectorAll(".mobile-nav-item, .desktop-tab-btn").forEach((btn) => {
    const isAct = btn.dataset.tab === tabName;
    btn.classList.toggle("is-active", isAct);
    if (btn.getAttribute("role") === "tab") {
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    }
  });

  const notFoundCard = document.getElementById("tripNotFoundCard");
  const isNotFound = notFoundCard && !notFoundCard.hidden;

  VALID_TABS.forEach((t) => {
    const panel = document.getElementById(`panel-${t}`);
    if (!panel) return;
    const isCurrent = !isNotFound && t === tabName;
    panel.hidden = !isCurrent;
    panel.classList.toggle("is-active", isCurrent);
  });

  if (!isNotFound && tabName === "itinerary") {
    const data = ITINERARY_DAYS.find((d) => d.day === currentDay);
    if (data) {
      setTimeout(() => {
        renderDayRouteMap(data);
        if (activeDayMap) activeDayMap.invalidateSize();
      }, 60);
    }
  }

  if (!isNotFound && tabName === "ledger") {
    refreshActiveTripData({ silent: true });
  }

  if (updateHash) {
    syncBrowserRoute(activeTripSlug, tabName);
  }
}

function initMainTabs(initialTab = "info") {
  document.querySelectorAll(".mobile-nav-item, .desktop-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchMainTab(btn.dataset.tab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  switchMainTab(VALID_TABS.includes(initialTab) ? initialTab : "info", false);
}

/* ==========================================================================
   二、行程沿途天气预报（按每天所在地点自动切换：槟城/海口/重庆/龚滩/仙女山）
   ========================================================================== */
const WEATHER_HOURS = ["06:00", "08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00", "22:00", "24:00"];

const WEATHER_LOCATIONS = [
  { key: "penang", name: "槟城", lat: 5.4141, lng: 100.3288 },
  { key: "haikou", name: "海口", lat: 19.9349, lng: 110.4590 },
  { key: "chongqing", name: "重庆", lat: 29.5630, lng: 106.5516 },
  { key: "gongtan", name: "龚滩", lat: 28.9028, lng: 108.3489 },
  { key: "wulong", name: "仙女山", lat: 29.4905, lng: 107.7410 }
];

const WEATHER_LOC_MAP = Object.fromEntries(WEATHER_LOCATIONS.map((l) => [l.key, l]));

function getNextIsoDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function mapWmoWeather(code, hour = "12:00") {
  const hr = parseInt(hour.slice(0, 2), 10);
  const isNight = hr >= 20 || hr <= 6;
  if (code === 0) return { icon: isNight ? "moon" : "sun", cond: "晴", type: "sunny" };
  if (code <= 2) return { icon: isNight ? "cloud" : "cloud-sun", cond: "多云", type: "cloudy" };
  if (code === 3 || code === 45 || code === 48) return { icon: "cloud", cond: "阴", type: "cloudy" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { icon: "cloud-rain", cond: "雨", type: "rain" };
  if (code >= 95) return { icon: "cloud-lightning", cond: "雷雨", type: "rain" };
  return { icon: "cloud", cond: "阴", type: "cloudy" };
}

function buildFallbackDay(iso, date, week, locationLabel, slotLocs, temps, codes) {
  return {
    iso,
    date,
    week,
    locationLabel,
    slotLocs,
    slots: WEATHER_HOURS.map((hour, i) => {
      const mapped = mapWmoWeather(codes[i], hour);
      const locKey = slotLocs[i];
      return {
        hour,
        temp: temps[i],
        locKey,
        locName: (WEATHER_LOC_MAP[locKey] && WEATHER_LOC_MAP[locKey].name) || "",
        ...mapped
      };
    })
  };
}

const ALL_CQ = Array(10).fill("chongqing");

const TRIP_WEATHER_FALLBACK = [
  buildFallbackDay(
    "2026-11-29", "11月29日", "周日", "槟城 → 海口",
    ["penang", "penang", "penang", "penang", "penang", "penang", "penang", "penang", "haikou", "haikou"],
    [26, 27, 29, 31, 31, 30, 29, 28, 22, 21],
    [2, 2, 1, 1, 2, 61, 2, 2, 2, 2]
  ),
  buildFallbackDay(
    "2026-11-30", "11月30日", "周一", "海口 → 重庆",
    ["haikou", "haikou", "haikou", "haikou", "chongqing", "chongqing", "chongqing", "chongqing", "chongqing", "chongqing"],
    [20, 21, 23, 24, 14, 14, 13, 12, 11, 10],
    [2, 2, 1, 1, 3, 2, 3, 3, 3, 3]
  ),
  buildFallbackDay(
    "2026-12-01", "12月1日", "周二", "重庆市区",
    ALL_CQ,
    [9, 9, 10, 12, 13, 12, 11, 10, 9, 8],
    [3, 3, 61, 61, 61, 61, 3, 3, 3, 3]
  ),
  buildFallbackDay(
    "2026-12-02", "12月2日", "周三", "重庆 → 龚滩古镇",
    ["chongqing", "chongqing", "gongtan", "gongtan", "gongtan", "gongtan", "gongtan", "gongtan", "gongtan", "gongtan"],
    [9, 9, 10, 12, 13, 13, 11, 10, 9, 8],
    [3, 3, 2, 2, 2, 3, 3, 3, 3, 3]
  ),
  buildFallbackDay(
    "2026-12-03", "12月3日", "周四", "龚滩 → 仙女山·天生三桥 → 重庆",
    ["gongtan", "gongtan", "wulong", "wulong", "wulong", "wulong", "wulong", "chongqing", "chongqing", "chongqing"],
    [8, 9, 5, 7, 8, 7, 5, 11, 10, 9],
    [2, 2, 2, 1, 1, 2, 3, 3, 3, 3]
  ),
  buildFallbackDay(
    "2026-12-04", "12月4日", "周五", "重庆市区",
    ALL_CQ,
    [9, 10, 12, 15, 17, 16, 14, 12, 10, 9],
    [2, 1, 0, 0, 0, 0, 1, 2, 2, 2]
  ),
  buildFallbackDay(
    "2026-12-05", "12月5日", "周六", "重庆市区",
    ALL_CQ,
    [9, 9, 10, 12, 13, 12, 11, 10, 9, 8],
    [61, 61, 61, 61, 3, 3, 3, 3, 3, 3]
  ),
  buildFallbackDay(
    "2026-12-06", "12月6日", "周日", "重庆 → 海口 → 槟城",
    ["chongqing", "chongqing", "chongqing", "haikou", "haikou", "haikou", "penang", "penang", "penang", "penang"],
    [8, 9, 11, 23, 24, 23, 29, 28, 27, 26],
    [2, 2, 1, 1, 1, 2, 2, 2, 2, 2]
  )
];

function buildTempCurveSvg(slots) {
  const width = 680;
  const height = 46;
  const colW = width / slots.length;
  const temps = slots.map((s) => s.temp);
  const minT = Math.min(...temps);
  const maxT = Math.max(...temps);
  const span = Math.max(maxT - minT, 4);

  const yTop = 21;
  const yBottom = 38;

  const pts = slots.map((s, idx) => {
    const x = colW * (idx + 0.5);
    const ratio = (s.temp - minT) / span;
    const y = yBottom - ratio * (yBottom - yTop);
    return { x, y, temp: s.temp };
  });

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const dotsAndLabels = pts
    .map(
      (p) => `
      <text x="${p.x.toFixed(1)}" y="${(p.y - 9).toFixed(1)}" text-anchor="middle" fill="#18181b" font-size="13" font-weight="600" font-family="Inter, Noto Sans SC, sans-serif">${p.temp}°</text>
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="#ffffff" stroke="#23476a" stroke-width="1.8" />
    `
    )
    .join("");

  return `
    <svg class="weather-curve-svg" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${d}" fill="none" stroke="#23476a" stroke-width="1.75" stroke-linecap="round" />
      ${dotsAndLabels}
    </svg>
  `;
}

let latestWeatherList = TRIP_WEATHER_FALLBACK;
let latestWeatherMode = "fallback";

function getWeatherBadgeText(mode) {
  if (isEn()) {
    if (mode === "live_all") return "Live Multi-City Forecast";
    if (mode === "live_partial") return "Live Forecast (Partial)";
    return "Reference Forecast";
  }
  if (mode === "live_all") return "各行程地实时预报";
  if (mode === "live_partial") return "部分已更新实时预报";
  return "行程地点参考天气";
}

function renderWeatherCards(list = latestWeatherList, mode = latestWeatherMode) {
  latestWeatherList = list;
  latestWeatherMode = mode;

  const container = document.getElementById("weatherGrid");
  const badge = document.getElementById("weatherSourceBadge");
  if (!container) return;

  if (badge) badge.textContent = getWeatherBadgeText(mode);

  container.innerHTML = list
    .map((day) => {
      const temps = day.slots.map((s) => s.temp);
      const minT = Math.min(...temps);
      const maxT = Math.max(...temps);
      const hasRain = day.slots.some((s) => s.type === "rain");
      const hasSunny = day.slots.some((s) => s.type === "sunny");
      const rowClass = hasRain ? "is-rain" : hasSunny ? "is-sunny" : "is-cloudy";
      const isMultiCity = new Set(day.slotLocs).size > 1;

      const hoursRow = day.slots
        .map((s) => `<span class="weather-hour-label">${s.hour}</span>`)
        .join("");

      const cityRowHtml = isMultiCity
        ? `<div class="weather-grid-10">${day.slots
            .map((s) => {
              const cityTxt = isEn() ? WEATHER_LOC_SHORT_EN[s.locKey] || s.locName : s.locName;
              return `<span class="weather-slot-city">${cityTxt}</span>`;
            })
            .join("")}</div>`
        : "";

      const iconsRow = day.slots
        .map((s) => {
          const condTxt = isEn() ? WEATHER_COND_EN[s.cond] || s.cond : s.cond;
          return `<span class="weather-hour-icon is-${s.type}" aria-label="${condTxt}">${lucideIcon(s.icon)}</span>`;
        })
        .join("");

      const curveSvg = buildTempCurveSvg(day.slots);

      const condRow = day.slots
        .map((s) => {
          const condTxt = isEn() ? WEATHER_COND_EN[s.cond] || s.cond : s.cond;
          return `<span class="weather-cond-cell"><span class="weather-cond-pill is-${s.type}">${condTxt}</span></span>`;
        })
        .join("");

      const dispDate = formatDateI18n(day.date);
      const dispWeek = formatWeekI18n(day.week);
      const dispLoc = isEn() ? WEATHER_DAY_LOC_EN[day.iso] || bilingualPlace(day.locationLabel) : day.locationLabel;
      const scrollHint = isEn() ? "Swipe left/right for 06:00 – 24:00" : "左右滑动查看 06:00 – 24:00";

      return `
        <article class="weather-day-row ${rowClass}">
          <div class="weather-row-head">
            <div class="weather-row-date-wrap">
              <span class="weather-row-date">${dispDate}</span>
              <span class="weather-row-week">${dispWeek}</span>
              <span class="weather-row-loc">${lucideIcon("map-pin", "icon-sm")}<span>${dispLoc}</span></span>
            </div>
            <div class="weather-row-meta">
              <span class="weather-row-range">${minT}° ~ ${maxT}°C</span>
            </div>
          </div>
          <div class="weather-scroll-wrap">
            <div class="weather-track">
              <div class="weather-grid-10">${hoursRow}</div>
              ${cityRowHtml}
              <div class="weather-grid-10">${iconsRow}</div>
              ${curveSvg}
              <div class="weather-grid-10">${condRow}</div>
            </div>
          </div>
          <span class="weather-scroll-hint">${scrollHint}</span>
        </article>
      `;
    })
    .join("");
}

async function loadChongqingWeather() {
  renderWeatherCards(TRIP_WEATHER_FALLBACK, "fallback");

  try {
    const lats = WEATHER_LOCATIONS.map((l) => l.lat).join(",");
    const lngs = WEATHER_LOCATIONS.map((l) => l.lng).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&hourly=temperature_2m,weathercode&timezone=Asia%2FShanghai&forecast_days=16`;
    const res = await fetch(url);
    if (!res.ok) return;
    const json = await res.json();
    const results = Array.isArray(json) ? json : [json];

    const byLocAndTime = {};
    WEATHER_LOCATIONS.forEach((loc, locIdx) => {
      const locData = results[locIdx];
      if (!locData || !locData.hourly || !locData.hourly.time) return;
      const map = {};
      locData.hourly.time.forEach((t, idx) => {
        map[t] = {
          temp: Math.round(locData.hourly.temperature_2m[idx]),
          code: locData.hourly.weathercode[idx]
        };
      });
      byLocAndTime[loc.key] = map;
    });

    let matchedDays = 0;
    const merged = TRIP_WEATHER_FALLBACK.map((day) => {
      const nextIso = getNextIsoDate(day.iso);
      let anyLive = false;
      const liveSlots = WEATHER_HOURS.map((hour, i) => {
        const locKey = day.slotLocs[i];
        const locMap = byLocAndTime[locKey];
        const entry =
          locMap &&
          (hour === "24:00"
            ? locMap[`${nextIso}T00:00`] || locMap[`${day.iso}T23:00`]
            : locMap[`${day.iso}T${hour}`]);
        if (!entry) return day.slots[i];
        anyLive = true;
        const mapped = mapWmoWeather(entry.code, hour);
        return {
          hour,
          temp: entry.temp,
          locKey,
          locName: (WEATHER_LOC_MAP[locKey] && WEATHER_LOC_MAP[locKey].name) || "",
          ...mapped
        };
      });

      if (anyLive) {
        matchedDays += 1;
        return { ...day, slots: liveSlots };
      }
      return day;
    });

    if (matchedDays > 0) {
      const mode = matchedDays === TRIP_WEATHER_FALLBACK.length ? "live_all" : "live_partial";
      renderWeatherCards(merged, mode);
    }
  } catch {
    // 离线或接口不可达时静默保留参考天气
  }
}

/* ==========================================================================
   三、第三格：必带行李清单（带可爱物件 SVG 图案）
   ========================================================================== */
const STORAGE_KEY_PACKING_CHECKS = "cq2026_packing_checks_v1";
const STORAGE_KEY_PACKING_CUSTOM = "cq2026_packing_custom_v1";
let currentPackingFilter = "all";

const PACKING_ICON_NAMES = {
  passport: "file-text",
  idcard: "credit-card",
  phone: "smartphone",
  wallet: "wallet",
  coat: "shirt",
  sweater: "shirt",
  scarf: "shirt",
  sneakers: "footprints",
  socks: "footprints",
  powerbank: "battery-charging",
  charger: "plug",
  umbrella: "umbrella",
  medicine: "pill",
  thermos: "cup-soda",
  toiletries: "sparkles",
  backpack: "backpack",
  custom: "package"
};

const PACKING_GROUP_ICONS = {
  docs: "file-text",
  clothes: "shirt",
  tech: "battery-charging",
  daily: "umbrella",
  custom: "sparkles"
};

const PACKING_CATEGORIES = [
  {
    id: "docs",
    title: "重要证件与随身财物",
    items: [
      { id: "p-passport", icon: "passport", name: "护照 & 往返机票行程单", note: "确认护照有效期超过 6 个月，建议打印纸质行程单备用" },
      { id: "p-idcard", icon: "idcard", name: "身份证 / 长辈优待证件", note: "70岁以上长辈游武隆等景点可享优待，务必随身带好" },
      { id: "p-phone", icon: "phone", name: "手机 & 漫游 / 中国流量卡", note: "提前开通漫游或备好 eSIM/流量卡，装好高德地图与微信" },
      { id: "p-wallet", icon: "wallet", name: "支付宝 / 微信支付 & 少量现金", note: "绑定好马来西亚银行卡，另备少量人民币现金应急" }
    ]
  },
  {
    id: "clothes",
    title: "保暖衣物与鞋袜（重庆 8–15℃）",
    items: [
      { id: "p-coat", icon: "coat", name: "保暖寒衣 / 防风羽绒服", note: "重庆初冬湿冷、武隆山区风大更冷，必须带厚外套" },
      { id: "p-sweater", icon: "sweater", name: "保暖内衣 & 针织毛衣", note: "洋葱式叠穿，室内有空调脱穿方便" },
      { id: "p-scarf", icon: "scarf", name: "围巾 & 保暖毛线帽", note: "夜游洪崖洞、南岸江边及武隆仙女山防风护颈" },
      { id: "p-sneakers", icon: "sneakers", name: "防滑舒适平底运动鞋", note: "山城坡道台阶多，切勿穿硬底鞋或易打滑的鞋子" },
      { id: "p-socks", icon: "socks", name: "换洗衣物 & 保暖厚袜子", note: "连住 6 晚，多备几双厚袜子防脚凉" }
    ]
  },
  {
    id: "tech",
    title: "电子设备与电源",
    items: [
      { id: "p-powerbank", icon: "powerbank", name: "充电宝（务必随身登机）", note: "拍照导航耗电快；充电宝不可托运，需随身携带" },
      { id: "p-charger", icon: "charger", name: "手机充电线 & 转换插头", note: "中国常用两脚扁插/三脚斜插，备好马来西亚转接头" }
    ]
  },
  {
    id: "daily",
    title: "随身日用与常备药品",
    items: [
      { id: "p-umbrella", icon: "umbrella", name: "轻便折叠雨伞", note: "山城多雾偶有小雨，随身放包里最安心" },
      { id: "p-medicine", icon: "medicine", name: "肠胃药、消食片与个人常备药", note: "重庆偏麻辣，备好肠胃药、感冒药及长辈日常用药" },
      { id: "p-thermos", icon: "thermos", name: "轻便保温杯", note: "初冬随时喝口热水暖胃，机场安检前倒空即可" },
      { id: "p-toiletries", icon: "toiletries", name: "润唇膏、护手霜与纸巾湿巾", note: "冬天偏干护手保湿，随身带小包纸巾很实用" },
      { id: "p-backpack", icon: "backpack", name: "轻便双肩包 / 斜挎包", note: "解放双手方便搀扶长辈和随时拍照" }
    ]
  }
];

function loadPackingChecks() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_PACKING_CHECKS) || "{}");
  } catch {
    return {};
  }
}

function savePackingChecks(map) {
  try {
    localStorage.setItem(STORAGE_KEY_PACKING_CHECKS, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadCustomPackingItems() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_PACKING_CUSTOM) || "[]");
  } catch {
    return [];
  }
}

function saveCustomPackingItems(list) {
  try {
    localStorage.setItem(STORAGE_KEY_PACKING_CUSTOM, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderPackingList() {
  const container = document.getElementById("packingGroups");
  if (!container) return;

  const checks = loadPackingChecks();
  const customItems = loadCustomPackingItems();

  const allGroups = [
    ...PACKING_CATEGORIES,
    ...(customItems.length > 0
      ? [{ id: "custom", title: "家人自定义行李", items: customItems }]
      : [])
  ];

  let totalCount = 0;
  let packedCount = 0;
  allGroups.forEach((g) => {
    g.items.forEach((it) => {
      totalCount += 1;
      if (checks[it.id]) packedCount += 1;
    });
  });

  const pct = totalCount ? Math.round((packedCount / totalCount) * 100) : 0;
  const progressText = document.getElementById("packingProgressText");
  const progressFill = document.getElementById("packingProgressFill");
  const hubSub = document.getElementById("hubPackingSub");

  if (progressText) {
    progressText.textContent = isEn()
      ? `Packed ${packedCount} / ${totalCount} items (${pct}%)`
      : `已打包 ${packedCount} / ${totalCount} 件（${pct}%）`;
  }
  if (progressFill) progressFill.style.width = `${pct}%`;
  if (hubSub) {
    hubSub.textContent = isEn() ? `Packed ${packedCount} / ${totalCount}` : `已打包 ${packedCount} / ${totalCount} 件`;
  }

  const html = allGroups
    .map((group) => {
      const filtered = group.items.filter((it) => {
        const isDone = Boolean(checks[it.id]);
        if (currentPackingFilter === "todo") return !isDone;
        if (currentPackingFilter === "done") return isDone;
        return true;
      });
      if (filtered.length === 0) return "";

      const groupDone = group.items.filter((it) => Boolean(checks[it.id])).length;
      const gTitle = isEn() && PACKING_CAT_TITLE_EN[group.id] ? PACKING_CAT_TITLE_EN[group.id] : group.title;
      const gIcon = PACKING_GROUP_ICONS[group.id] || "package";
      const itemsHtml = filtered
        .map((it) => {
          const isDone = Boolean(checks[it.id]);
          const iconName = PACKING_ICON_NAMES[it.icon] || "package";
          const delBtn = it.isCustom
            ? `<button type="button" class="packing-del-btn" data-del-pack="${it.id}" aria-label="${isEn() ? "Delete custom item" : "删除自定义行李"}">${lucideIcon("x", "icon-sm")}</button>`
            : "";
          return `
            <label class="packing-item ${isDone ? "is-packed" : ""}">
              <input type="checkbox" class="packing-checkbox" data-pack-id="${it.id}" ${isDone ? "checked" : ""} />
              <span class="packing-svg-wrap" aria-hidden="true">${lucideIcon(iconName, "icon-md")}</span>
              <span class="packing-item-body">
                <div class="packing-item-name">${escapeHtml(it.name)}</div>
                ${it.note ? `<div class="packing-item-note">${escapeHtml(it.note)}</div>` : ""}
              </span>
              ${delBtn}
            </label>
          `;
        })
        .join("");

      return `
        <section class="packing-group">
          <div class="packing-group-head">
            <h3 class="packing-group-title">${lucideIcon(gIcon)}<span>${gTitle}</span></h3>
            <span class="packing-group-count">${groupDone} / ${group.items.length}</span>
          </div>
          <div class="packing-grid">${itemsHtml}</div>
        </section>
      `;
    })
    .join("");

  container.innerHTML =
    html ||
    `<div class="packing-group"><p class="ledger-empty">${isEn() ? "No packing items under this filter." : "当前筛选下没有行李项目。"}</p></div>`;

  container.querySelectorAll(".packing-checkbox").forEach((cb) => {
    cb.addEventListener("change", () => {
      const map = loadPackingChecks();
      map[cb.dataset.packId] = cb.checked;
      savePackingChecks(map);
      renderPackingList();
    });
  });

  container.querySelectorAll(".packing-del-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.dataset.delPack;
      const next = loadCustomPackingItems().filter((x) => x.id !== id);
      saveCustomPackingItems(next);
      const map = loadPackingChecks();
      delete map[id];
      savePackingChecks(map);
      renderPackingList();
      showToast(isEn() ? "Removed packing item" : "已删除该行李项目");
    });
  });
}

function initPackingChecklist() {
  document.querySelectorAll(".packing-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentPackingFilter = btn.dataset.packFilter;
      document.querySelectorAll(".packing-filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.packFilter === currentPackingFilter);
      });
      renderPackingList();
    });
  });

  const form = document.getElementById("packingAddForm");
  const input = document.getElementById("packingNewInput");
  if (form && input) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) return;
      const list = loadCustomPackingItems();
      list.push({
        id: `custom-${Date.now()}`,
        icon: "custom",
        name,
        note: "自定义添加",
        isCustom: true
      });
      saveCustomPackingItems(list);
      input.value = "";
      renderPackingList();
      showToast(`已添加行李：「${name}」`);
    });
  }

  renderPackingList();
}

/* ==========================================================================
   四、第四格：云端共享旅行记账本（实时云端同步 + 总数/每位 + 拍照加入账单）
   ========================================================================== */
const CLOUD_LEDGER_URL = "https://api.npoint.io/03e4b7aaeec55fd80394";
const STORAGE_KEY_LEDGER = "cq2026_ledger_entries_v2";
const STORAGE_KEY_RATE = "cq2026_exchange_rate_v1";
const STORAGE_KEY_HIDDEN_LEDGER_GROUPS = "cq2026_hidden_ledger_groups_v1";

const LEDGER_GROUPS = [
  { id: "pre", shortLabel: "出发前", title: "出发前费用（航班 · 住宿 · 保险及其他）", isPre: true },
  { id: "day0", shortLabel: "11/29", title: "出发日 · 11月29日（周日）海口转机" },
  { id: "day1", shortLabel: "11/30", title: "Day 1 · 11月30日（周一）解放碑 · 洪崖洞 · 千厮门大桥" },
  { id: "day2", shortLabel: "12/1", title: "Day 2 · 12月1日（周二）朝天门市场 · 广场 · 游船" },
  { id: "day3", shortLabel: "12/2", title: "Day 3 · 12月2日（周三）龚滩古镇与乌江画廊" },
  { id: "day4", shortLabel: "12/3", title: "Day 4 · 12月3日（周四）仙女山·天生三桥返渝" },
  { id: "day5", shortLabel: "12/4", title: "Day 5 · 12月4日（周五）石灰市菜市场 · 解放碑 · 李子坝 · 观音桥" },
  { id: "day6", shortLabel: "12/5", title: "Day 6 · 12月5日（周六）白象居 · 长江索道 · 下浩里 · 长嘉汇" },
  { id: "day7", shortLabel: "12/6", title: "Day 7 · 12月6日（周日）机场回家" }
];

function loadHiddenLedgerGroups() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY_HIDDEN_LEDGER_GROUPS) || "[]");
    const validIds = new Set(LEDGER_GROUPS.map((g) => g.id));
    return Array.isArray(arr) ? arr.filter((id) => validIds.has(id)) : [];
  } catch {
    return [];
  }
}

function saveHiddenLedgerGroups(arr) {
  try {
    localStorage.setItem(STORAGE_KEY_HIDDEN_LEDGER_GROUPS, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

function hideLedgerGroup(groupId) {
  const hidden = loadHiddenLedgerGroups();
  if (!hidden.includes(groupId)) {
    hidden.push(groupId);
    saveHiddenLedgerGroups(hidden);
  }
  renderLedger();
}

function restoreLedgerGroup(groupId) {
  const hidden = loadHiddenLedgerGroups().filter((id) => id !== groupId);
  saveHiddenLedgerGroups(hidden);
  renderLedger();
}

function restoreAllLedgerGroups() {
  saveHiddenLedgerGroups([]);
  renderLedger();
}

const EXPENSE_CAT_ICONS = {
  food: "utensils",
  transport: "car",
  ticket: "ticket",
  shopping: "shopping-bag",
  stay: "home",
  flight: "plane",
  insurance: "shield-check",
  other: "package"
};

const DEFAULT_EXCHANGE_RATE = 1.59;
const DEFAULT_POOL_PER_PERSON_MYR = 1000;
const DEFAULT_PEOPLE = 6;
const STORAGE_KEY_POOL = "cq2026_pool_per_person_myr_v1";

const DEFAULT_LEDGER_ENTRIES = [
  {
    id: "pre-flight",
    section: "pre",
    title: "往返机票（6人 · 海南航空 PEN ⇄ CKG）",
    amount: 8934,
    unitAmount: 1489,
    splitMode: "total",
    headcount: 6,
    currency: "MYR",
    category: "flight",
    usePool: false,
    note: "6人往返机票总计",
    photo: ""
  },
  {
    id: "pre-stay",
    section: "pre",
    title: "重庆住宿（湖广·富山江景美宿 6晚）",
    amount: 1968.9,
    unitAmount: 328.15,
    splitMode: "total",
    headcount: 6,
    currency: "MYR",
    category: "stay",
    usePool: false,
    note: "三居室整套民宿 11/30–12/6（6晚总计）",
    photo: ""
  },
  {
    id: "pre-insurance",
    section: "pre",
    title: "全家旅行保险",
    amount: 267.6,
    unitAmount: 44.6,
    splitMode: "per_person",
    headcount: 6,
    currency: "MYR",
    category: "insurance",
    usePool: false,
    note: "每位 RM 44.60 × 6 位",
    photo: ""
  },
  {
    id: "pre-charter",
    section: "pre",
    title: "包车费用（2天1夜 · 龚滩古镇 & 武隆）",
    amount: 2531,
    unitAmount: 421.83,
    splitMode: "total",
    headcount: 6,
    currency: "CNY",
    category: "transport",
    usePool: true,
    note: "12/2–12/3 两天一夜包车总计（从公费扣除）",
    photo: ""
  },
  {
    id: "pre-gongtan-stay",
    section: "pre",
    title: "龚滩古镇住宿（12月2日 1晚）",
    amount: 535.93,
    unitAmount: 89.32,
    splitMode: "total",
    headcount: 6,
    currency: "CNY",
    category: "stay",
    usePool: true,
    note: "12月2日龚滩古镇夜宿房费（从公费扣除）",
    photo: ""
  }
];

let ledgerEntriesCache = [];
let poolPerPersonMyrCache = DEFAULT_POOL_PER_PERSON_MYR;
let pendingReceiptDataUrl = "";
let selectedExpenseCat = "food";
let selectedSplitMode = "total";
let selectedUsePool = true;
let isSyncingCloud = false;

function isEntryFromPool(entry) {
  if (typeof entry.usePool === "boolean") return entry.usePool;
  if (entry.section !== "pre") return true;
  if (entry.id === "pre-charter" || entry.id === "pre-gongtan-stay") return true;
  if (entry.currency === "CNY") return true;
  return false;
}

function setCloudSyncStatus(state, message) {
  const bar = document.getElementById("cloudSyncBar");
  const text = document.getElementById("cloudSyncText");
  if (!bar || !text) return;
  bar.classList.remove("is-ok", "is-error");
  if (state === "ok") bar.classList.add("is-ok");
  if (state === "error") bar.classList.add("is-error");
  text.textContent = message;
}

function loadLocalLedgerCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LEDGER);
    if (!raw) return [...DEFAULT_LEDGER_ENTRIES];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_LEDGER_ENTRIES];
  } catch {
    return [...DEFAULT_LEDGER_ENTRIES];
  }
}

function saveLocalLedgerCache(entries) {
  ledgerEntriesCache = entries;
  try {
    localStorage.setItem(STORAGE_KEY_LEDGER, JSON.stringify(entries));
  } catch {
    // 忽略本机缓存容量限制，云端仍可正常保存
  }
}

function getPoolPerPersonMyr() {
  return Number.isFinite(poolPerPersonMyrCache) && poolPerPersonMyrCache >= 0
    ? poolPerPersonMyrCache
    : DEFAULT_POOL_PER_PERSON_MYR;
}

function saveLocalPoolCache(val) {
  poolPerPersonMyrCache = Number.isFinite(val) && val >= 0 ? val : DEFAULT_POOL_PER_PERSON_MYR;
  try {
    localStorage.setItem(STORAGE_KEY_POOL, String(poolPerPersonMyrCache));
  } catch {
    // ignore
  }
}

function formatSyncTime() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

async function refreshActiveTripData({ silent = false } = {}) {
  if (!silent) {
    setCloudSyncStatus(
      "syncing",
      isEn() ? "Syncing trip & expenses..." : "正在同步最新行程与共享账本..."
    );
  }
  try {
    const bundle = await loadTripBundle(activeTripSlug, ITINERARY_DAYS);
    if (bundle.notFound) return ledgerEntriesCache;

    activeTripMode = bundle.mode;
    activeTrip = bundle.trip;
    activeMembers = bundle.members;
    activeItineraryItems = bundle.itineraryItems;
    ledgerEntriesCache = bundle.expenses;

    if (Number.isFinite(Number(activeTrip.exchange_rate)) && Number(activeTrip.exchange_rate) > 0) {
      const rateInput = document.getElementById("exchangeRateInput");
      if (rateInput && document.activeElement !== rateInput) {
        rateInput.value = String(activeTrip.exchange_rate);
      }
    }
    if (
      Number.isFinite(Number(activeTrip.public_fund_per_person)) &&
      Number(activeTrip.public_fund_per_person) >= 0
    ) {
      saveLocalPoolCache(Number(activeTrip.public_fund_per_person));
      const poolInput = document.getElementById("poolPerPersonInput");
      if (poolInput && document.activeElement !== poolInput) {
        poolInput.value = String(poolPerPersonMyrCache);
      }
    }

    syncTripHeaderUI();
    renderMemberHeaderPill({
      members: activeMembers,
      currentMemberId,
      isEn: isEn(),
      lucideIcon
    });
    renderDayPanel();
    renderLedger();
    updateCloudSyncBanner();
    return ledgerEntriesCache;
  } catch (err) {
    console.warn("[TripSync] refresh failed:", err);
    setCloudSyncStatus(
      "error",
      isEn()
        ? "Offline — showing local cache (tap Sync to retry)"
        : "暂时无法连接云端，当前显示本地缓存（点刷新重试）"
    );
    return ledgerEntriesCache;
  }
}

function updateCloudSyncBanner() {
  if (activeTripMode === "supabase") {
    setCloudSyncStatus(
      "ok",
      isEn()
        ? `Supabase live synced (${formatSyncTime()} · realtime enabled)`
        : `Supabase 云端已同步（${formatSyncTime()} · 多人实时更新）`
    );
  } else {
    setCloudSyncStatus(
      "ok",
      isEn()
        ? `Local preset showcase mode (${formatSyncTime()} · changes saved in browser)`
        : `本地预设展示模式（${formatSyncTime()} · 修改已保存在本机浏览器，配置 .env 后自动切换 Supabase 云端）`
    );
  }
}

function getActivePeopleCount() {
  return Math.max(1, (activeMembers && activeMembers.length) || DEFAULT_PEOPLE);
}

function getExchangeRate() {
  const input = document.getElementById("exchangeRateInput");
  const val = parseFloat(input && input.value);
  return Number.isFinite(val) && val > 0 ? val : Number(activeTrip?.exchange_rate) || DEFAULT_EXCHANGE_RATE;
}

function formatMoney(currency, amount) {
  const n = Number(amount) || 0;
  const sign = n < 0 ? "-" : "";
  const code = String(currency || "CNY").toUpperCase();
  const formatted = Math.abs(n).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (code === "MYR") return `${sign}RM ${formatted}`;
  if (code === "CNY") return `${sign}¥ ${formatted}`;
  if (code === "TWD") return `${sign}NT$ ${formatted}`;
  if (code === "JPY") return `${sign}JPY ${formatted}`;
  if (code === "USD") return `${sign}$ ${formatted}`;
  return `${sign}${code} ${formatted}`;
}

function renderLedger() {
  const entries = ledgerEntriesCache;
  const rate = getExchangeRate();
  const people = getActivePeopleCount();
  const poolPerPersonMyr = getPoolPerPersonMyr();
  const poolTotalMyr = poolPerPersonMyr * people;
  const poolTotalCny = poolTotalMyr * rate;

  // 渲染「我的个人花费 / 全团总花费 / 谁该付给谁」结算卡片
  renderSettlementPanel({
    entries,
    members: activeMembers,
    currentMemberId,
    exchangeRate: rate,
    isEn: isEn(),
    lucideIcon,
    isFromPoolFn: isEntryFromPool,
    onSwitchMember: () => openCurrentMemberPicker(true)
  });

  let totalCny = 0;
  let totalMyr = 0;
  let combinedMyr = 0;
  let preCny = 0;
  let preMyr = 0;
  let dailyCny = 0;
  let dailyMyr = 0;
  let poolSpentCny = 0;

  entries.forEach((e) => {
    const amt = Number(e.amount) || 0;
    const curr = String(e.currency || "CNY").toUpperCase();
    const amtMyr = toHomeCurrencyMyr(amt, curr, rate);
    combinedMyr += amtMyr;

    if (curr === "MYR") {
      totalMyr += amt;
      if (e.section === "pre") preMyr += amt;
      else dailyMyr += amt;
    } else if (curr === "CNY") {
      totalCny += amt;
      if (e.section === "pre") preCny += amt;
      else dailyCny += amt;
    } else {
      // 其他外币折算到每日/出发前人民币显示
      const eqCny = amtMyr * rate;
      totalCny += eqCny;
      if (e.section === "pre") preCny += eqCny;
      else dailyCny += eqCny;
    }

    if (isEntryFromPool(e) && amt > 0) {
      poolSpentCny += amtMyr * rate;
    }
  });

  const poolRemainingCny = poolTotalCny - poolSpentCny;
  const poolRemainingPerPersonCny = poolRemainingCny / people;
  const poolRemainingPerPersonMyr = poolRemainingPerPersonCny / rate;
  const poolPct = poolTotalCny > 0 ? Math.max(0, Math.min(100, (poolRemainingCny / poolTotalCny) * 100)) : 0;

  const perPersonMyr = combinedMyr / people;

  const setElText = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  // 更新公费卡片
  const poolCard = document.getElementById("poolCard");
  if (poolCard) {
    poolCard.classList.toggle("is-over", poolRemainingCny < 0);
  }
  setElText("poolRemainingCny", formatMoney("CNY", poolRemainingCny));
  if (poolRemainingCny >= 0) {
    setElText(
      "poolRemainingSub",
      isEn()
        ? `Per person: ${formatMoney("CNY", poolRemainingPerPersonCny)} (~${formatMoney("MYR", poolRemainingPerPersonMyr)})`
        : `人均剩余 ${formatMoney("CNY", poolRemainingPerPersonCny)} / 位（约 ${formatMoney("MYR", poolRemainingPerPersonMyr)}）`
    );
  } else {
    const deficitPerPersonCny = Math.abs(poolRemainingPerPersonCny);
    const deficitPerPersonMyr = deficitPerPersonCny / rate;
    setElText(
      "poolRemainingSub",
      isEn()
        ? `Over budget: top up ${formatMoney("CNY", deficitPerPersonCny)} / person (~${formatMoney("MYR", deficitPerPersonMyr)})`
        : `已超出公费：每人需补 ${formatMoney("CNY", deficitPerPersonCny)}（约 ${formatMoney("MYR", deficitPerPersonMyr)}）`
    );
  }

  const fillEl = document.getElementById("poolProgressFill");
  if (fillEl) fillEl.style.width = `${poolPct.toFixed(1)}%`;

  setElText("poolTotalCnyVal", formatMoney("CNY", poolTotalCny));
  setElText(
    "poolTotalMetaVal",
    isEn()
      ? `${formatMoney("MYR", poolTotalMyr)} (${formatMoney("MYR", poolPerPersonMyr)}/pax) · ${formatMoney("CNY", poolTotalCny / people)}/pax`
      : `${formatMoney("MYR", poolTotalMyr)}（${formatMoney("MYR", poolPerPersonMyr)}/位）· 人均 ${formatMoney("CNY", poolTotalCny / people)}`
  );
  setElText("poolSpentCnyVal", formatMoney("CNY", poolSpentCny));
  setElText(
    "poolSpentPerPersonVal",
    isEn()
      ? `Deducted ${formatMoney("CNY", poolSpentCny / people)} / pax`
      : `人均已扣 ${formatMoney("CNY", poolSpentCny / people)} / 位`
  );
  setElText("poolRateEcho", String(rate));

  // 更新总账卡片（每项都显示人均）
  setElText("totalCnyVal", formatMoney("CNY", totalCny));
  setElText(
    "totalCnyPerPersonVal",
    isEn() ? `${formatMoney("CNY", totalCny / people)} / pax` : `人均 ${formatMoney("CNY", totalCny / people)} / 位`
  );
  setElText("totalMyrVal", formatMoney("MYR", totalMyr));
  setElText(
    "totalMyrPerPersonVal",
    isEn() ? `${formatMoney("MYR", totalMyr / people)} / pax` : `人均 ${formatMoney("MYR", totalMyr / people)} / 位`
  );
  setElText("totalCombinedVal", formatMoney("MYR", combinedMyr));
  setElText(
    "totalPerPersonVal",
    isEn()
      ? `${people} pax · ~${formatMoney("MYR", perPersonMyr)}/pax (~${formatMoney("CNY", perPersonMyr * rate)})`
      : `${people} 人人均约 ${formatMoney("MYR", perPersonMyr)}（约 ${formatMoney("CNY", perPersonMyr * rate)}）`
  );
  setElText(
    "preTripSubStat",
    isEn()
      ? `¥${preCny.toFixed(0)} (¥${(preCny / people).toFixed(0)}/pax) / RM${preMyr.toFixed(0)} (RM${(preMyr / people).toFixed(0)}/pax)`
      : `¥${preCny.toFixed(0)}(人均¥${(preCny / people).toFixed(0)}) / RM${preMyr.toFixed(0)}(人均RM${(preMyr / people).toFixed(0)})`
  );
  setElText(
    "dailySubStat",
    isEn()
      ? `¥${dailyCny.toFixed(0)} (¥${(dailyCny / people).toFixed(0)}/pax) / RM${dailyMyr.toFixed(0)} (RM${(dailyMyr / people).toFixed(0)}/pax)`
      : `¥${dailyCny.toFixed(0)}(人均¥${(dailyCny / people).toFixed(0)}) / RM${dailyMyr.toFixed(0)}(人均RM${(dailyMyr / people).toFixed(0)})`
  );

  const getGroupShort = (g) => (isEn() && LEDGER_GROUP_EN[g.id] ? LEDGER_GROUP_EN[g.id].shortLabel : g.shortLabel);
  const getGroupTitle = (g) => (isEn() && LEDGER_GROUP_EN[g.id] ? LEDGER_GROUP_EN[g.id].title : g.title);

  const hiddenGroups = loadHiddenLedgerGroups();
  const restoreBar = document.getElementById("ledgerRestoreBar");
  if (restoreBar) {
    if (hiddenGroups.length === 0) {
      restoreBar.hidden = true;
      restoreBar.innerHTML = "";
    } else {
      restoreBar.hidden = false;
      const hiddenChipsHtml = hiddenGroups
        .map((gid) => {
          const g = LEDGER_GROUPS.find((x) => x.id === gid);
          const lbl = g ? getGroupShort(g) : gid;
          return `<button type="button" class="stop-restore-btn" data-restore-ledger="${gid}">${isEn() ? `Show ${lbl}` : `恢复 ${lbl}`}</button>`;
        })
        .join("");
      restoreBar.innerHTML = `
        <span>${lucideIcon("check-circle-2", "icon-sm")}<span>${
          isEn()
            ? `${hiddenGroups.length} day${hiddenGroups.length > 1 ? "s" : ""} hidden (still counted in totals & Public Fund)`
            : `已隐藏 ${hiddenGroups.length} 栏账单（仍计入总账与公费余额，刷新后保持记住）`
        }</span></span>
        <div class="stop-restore-btns">
          ${hiddenChipsHtml}
          <button type="button" class="stop-restore-btn is-all" id="restoreAllLedgerBtn">${isEn() ? "Restore All" : "恢复全部"}</button>
        </div>
      `;
      restoreBar.querySelectorAll("[data-restore-ledger]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const gid = btn.dataset.restoreLedger;
          const g = LEDGER_GROUPS.find((x) => x.id === gid);
          const lbl = g ? getGroupShort(g) : gid;
          restoreLedgerGroup(gid);
          showToast(isEn() ? `Restored "${lbl}"` : `已恢复「${lbl}」账单栏`);
        });
      });
      const restoreAllBtn = restoreBar.querySelector("#restoreAllLedgerBtn");
      if (restoreAllBtn) {
        restoreAllBtn.addEventListener("click", () => {
          restoreAllLedgerGroups();
          showToast(isEn() ? "Restored all ledger days" : "已恢复全部账单栏");
        });
      }
    }
  }

  const container = document.getElementById("ledgerSections");
  if (!container) return;

  const visibleGroups = LEDGER_GROUPS.filter((g) => !hiddenGroups.includes(g.id));

  if (visibleGroups.length === 0) {
    container.innerHTML = `
      <div class="ledger-group all-days-done-card">
        <h3>${isEn() ? "All ledger days are hidden" : "所有日期账单栏已隐藏"}</h3>
        <p class="section-desc">${
          isEn()
            ? "All expenses remain counted in the totals and Public Fund above. Tap below to restore anytime."
            : "所有支出均已完整计入上方总账与公费余额，点击下方按钮可随时重新展开查看。"
        }</p>
        <button type="button" class="ledger-add-btn" id="restoreAllLedgerEmptyBtn">${lucideIcon("rotate-ccw", "icon-sm")}<span>${isEn() ? "Restore All Days" : "恢复全部账单栏"}</span></button>
      </div>
    `;
    const emptyRestoreBtn = container.querySelector("#restoreAllLedgerEmptyBtn");
    if (emptyRestoreBtn) {
      emptyRestoreBtn.addEventListener("click", () => {
        restoreAllLedgerGroups();
        showToast(isEn() ? "Restored all ledger days" : "已恢复全部账单栏");
      });
    }
    return;
  }

  container.innerHTML = visibleGroups.map((group) => {
    const list = entries.filter((e) => e.section === group.id);
    let gCny = 0;
    let gMyr = 0;
    let gPoolCny = 0;
    list.forEach((e) => {
      const amt = Number(e.amount) || 0;
      if (e.currency === "MYR") gMyr += amt;
      else gCny += amt;
      if (isEntryFromPool(e) && amt > 0) {
        gPoolCny += e.currency === "MYR" ? amt * rate : amt;
      }
    });

    const subParts = [];
    if (gCny > 0) {
      subParts.push(
        isEn()
          ? `${formatMoney("CNY", gCny)} (${formatMoney("CNY", gCny / people)}/pax)`
          : `${formatMoney("CNY", gCny)}（人均 ${formatMoney("CNY", gCny / people)}）`
      );
    }
    if (gMyr > 0) {
      subParts.push(
        isEn()
          ? `${formatMoney("MYR", gMyr)} (${formatMoney("MYR", gMyr / people)}/pax)`
          : `${formatMoney("MYR", gMyr)}（人均 ${formatMoney("MYR", gMyr / people)}）`
      );
    }
    const poolPart = gPoolCny > 0
      ? isEn()
        ? ` · Pool ${formatMoney("CNY", gPoolCny)}`
        : ` · 扣公费 ${formatMoney("CNY", gPoolCny)}`
      : "";
    const subText = subParts.length
      ? `${isEn() ? "Subtotal: " : "小计："}${subParts.join(" + ")}${poolPart}`
      : isEn()
      ? "No expenses yet"
      : "暂无已填金额";

    const itemsHtml = list.length
      ? list
          .map((item) => {
            const amt = Number(item.amount) || 0;
            const splitCount =
              Array.isArray(item.splitAmong) && item.splitAmong.length
                ? item.splitAmong.length
                : Math.max(1, Number(item.headcount) || people);
            const hc = splitCount;
            const perHead =
              item.splitMode === "per_person" && Number(item.unitAmount) > 0
                ? Number(item.unitAmount)
                : amt / hc;
            const fromPool = isEntryFromPool(item);
            const iconName = EXPENSE_CAT_ICONS[item.category] || "package";
            const payerMember = activeMembers.find((m) => m.id === item.paidBy);
            const payerName = payerMember ? getMemberDisplayName(payerMember, isEn()) : "";
            const photoBtn = item.photo
              ? `<button type="button" class="expense-thumb-btn" data-view-photo="${item.id}" title="${isEn() ? "View receipt photo" : "点击查看账单照片"}"><img src="${item.photo}" alt="${isEn() ? "Receipt" : "账单照片"}" /></button>`
              : "";

            let badgesHtml = "";
            if (amt > 0) {
              const perPersonTag = `<span class="expense-split-badge">${
                isEn()
                  ? `${formatMoney(item.currency, perHead)}/pax (${hc}p)`
                  : `人均 ${formatMoney(item.currency, perHead)}/位（${hc}人）`
              }</span>`;
              const payerTag =
                !fromPool && payerName
                  ? `<span class="expense-pool-badge is-self">${lucideIcon("user", "icon-sm")}<span>${
                      isEn() ? `Paid by ${payerName}` : `${payerName} 垫付`
                    }</span></span>`
                  : "";
              const poolTag = fromPool
                ? `<span class="expense-pool-badge is-pool">${lucideIcon("landmark", "icon-sm")}<span>${isEn() ? "Public Fund" : "扣公费"}${item.currency === "MYR" ? ` ${formatMoney("CNY", amt * rate)}` : ""}</span></span>`
                : payerTag || `<span class="expense-pool-badge is-self">${lucideIcon("user", "icon-sm")}<span>${isEn() ? "Separate" : "各自另付"}</span></span>`;
              badgesHtml = `<div class="expense-badges-row">${perPersonTag}${poolTag}</div>`;
            }

            return `
              <div class="expense-item ${fromPool ? "is-from-pool" : ""}">
                <div class="expense-left">
                  <span class="expense-cat-icon" aria-hidden="true">${lucideIcon(iconName)}</span>
                  <div class="expense-info">
                    <div class="expense-title">${escapeHtml(item.title)}</div>
                    ${item.note ? `<div class="expense-note">${escapeHtml(item.note)}</div>` : ""}
                  </div>
                </div>
                <div class="expense-right">
                  ${photoBtn}
                  <div class="expense-amount-wrap">
                    <span class="expense-amount ${amt === 0 ? "is-zero" : ""}">
                      ${amt === 0 ? (isEn() ? "Pending" : "待填金额") : formatMoney(item.currency, amt)}
                    </span>
                    ${badgesHtml}
                  </div>
                  <button type="button" class="expense-op-btn" data-edit-exp="${item.id}">${isEn() ? "Edit" : "编辑"}</button>
                  <button type="button" class="expense-op-btn is-del" data-del-exp="${item.id}">${isEn() ? "Del" : "删"}</button>
                </div>
              </div>
            `;
          })
          .join("")
      : `<p class="ledger-empty">${
          isEn()
            ? `No expenses yet — tap "Add Expense" or "Receipt" above.`
            : `当天还没有记账，点上方「加入开销」或「拍照记账」。`
        }</p>`;

    const gTitle = getGroupTitle(group);
    const gShort = getGroupShort(group);

    return `
      <section class="ledger-group ${group.isPre ? "is-pre" : ""}">
        <div class="ledger-group-head">
          <div class="ledger-group-top">
            <div class="ledger-group-title-wrap">
              <h3 class="ledger-group-title">${gTitle}</h3>
              <span class="ledger-group-subtotal">${subText}</span>
            </div>
            <button type="button" class="ledger-hide-btn" data-hide-ledger="${group.id}" title="${isEn() ? "Day finished — tap to hide" : "该日账单已结束，点击隐藏"}" aria-label="${isEn() ? `Hide ${gShort}` : `隐藏 ${gShort} 账单栏`}">${lucideIcon("check", "icon-sm")}</button>
          </div>
          <div class="ledger-group-actions">
            <button type="button" class="ledger-add-btn" data-add-sec="${group.id}">${lucideIcon("plus", "icon-sm")}<span>${isEn() ? "Add Expense" : "加入开销"}</span></button>
            <button type="button" class="ledger-cam-btn" data-cam-sec="${group.id}">${lucideIcon("camera", "icon-sm")}<span>${isEn() ? "Receipt" : "拍照记账"}</span></button>
          </div>
        </div>
        <div class="ledger-list">${itemsHtml}</div>
      </section>
    `;
  }).join("");

  container.querySelectorAll("[data-hide-ledger]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const gid = btn.dataset.hideLedger;
      const g = LEDGER_GROUPS.find((x) => x.id === gid);
      const lbl = g ? getGroupShort(g) : gid;
      hideLedgerGroup(gid);
      showToast(
        isEn()
          ? `Hidden "${lbl}" — still counted in totals & Public Fund`
          : `已隐藏「${lbl}」，金额仍计入总账与公费`
      );
    });
  });

  container.querySelectorAll("[data-add-sec]").forEach((btn) => {
    btn.addEventListener("click", () => openExpenseModal({ section: btn.dataset.addSec }));
  });

  container.querySelectorAll("[data-cam-sec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openExpenseModal({ section: btn.dataset.camSec, triggerCamera: true });
    });
  });

  container.querySelectorAll("[data-edit-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = ledgerEntriesCache.find((x) => x.id === btn.dataset.editExp);
      if (target) openExpenseModal({ entry: target });
    });
  });

  container.querySelectorAll("[data-del-exp]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.delExp;
      try {
        ledgerEntriesCache = await deleteExpenseRecord({
          mode: activeTripMode,
          trip: activeTrip,
          currentExpenses: ledgerEntriesCache,
          expenseId: id
        });
        renderLedger();
        updateCloudSyncBanner();
        showToast(isEn() ? "Expense deleted" : "已删除该笔支出记录");
      } catch (err) {
        showToast(isEn() ? `Delete failed: ${err.message}` : `删除失败：${err.message}`);
      }
    });
  });

  container.querySelectorAll("[data-view-photo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = ledgerEntriesCache.find((x) => x.id === btn.dataset.viewPhoto);
      if (target && target.photo) {
        openLightbox(target.photo, `${target.title}（${formatMoney(target.currency, target.amount)}）`);
      }
    });
  });
}

function setSelectedExpenseCat(cat) {
  selectedExpenseCat = cat || "food";
  document.querySelectorAll("#expenseCategoryGrid .cat-chip").forEach((chip) => {
    chip.classList.toggle("is-active", chip.dataset.cat === selectedExpenseCat);
  });
}

function updatePoolModeUI() {
  document.querySelectorAll("#poolModeToggle .pool-mode-btn").forEach((btn) => {
    const isPoolBtn = btn.dataset.pool === "true";
    btn.classList.toggle("is-active", isPoolBtn === selectedUsePool);
  });
}

function updateSplitModeUI() {
  document.querySelectorAll("#splitModeToggle .split-mode-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.split === selectedSplitMode);
  });

  const labelEl = document.getElementById("expenseAmountLabel");
  const amtInput = document.getElementById("expenseAmountInput");
  const hcInput = document.getElementById("expenseHeadcountInput");
  const currSelect = document.getElementById("expenseCurrencySelect");
  const preview = document.getElementById("perPersonPreview");

  const val = parseFloat(amtInput && amtInput.value) || 0;
  const hc = Math.max(1, parseInt(hcInput && hcInput.value, 10) || DEFAULT_PEOPLE);
  const curr = (currSelect && currSelect.value) || "CNY";

  if (selectedSplitMode === "per_person") {
    if (labelEl) labelEl.textContent = isEn() ? "Amount / Person" : "每位金额";
    const total = val * hc;
    if (preview) {
      preview.textContent = isEn()
        ? `Total: ${formatMoney(curr, total)} (${formatMoney(curr, val)} × ${hc} ppl)`
        : `总金额：${formatMoney(curr, total)}（人均 ${formatMoney(curr, val)} × ${hc} 位）`;
    }
  } else {
    if (labelEl) labelEl.textContent = isEn() ? "Total Amount" : "总金额";
    const perHead = val / hc;
    if (preview) {
      preview.textContent = isEn()
        ? `Split ${hc} ppl · Per person: ${formatMoney(curr, perHead)}`
        : `分摊 ${hc} 位 · 人均：${formatMoney(curr, perHead)} / 位`;
    }
  }
}

function updateReceiptPreview(dataUrl) {
  pendingReceiptDataUrl = dataUrl || "";
  const box = document.getElementById("receiptPreviewBox");
  const img = document.getElementById("receiptPreviewImg");
  if (!box || !img) return;
  if (pendingReceiptDataUrl) {
    img.src = pendingReceiptDataUrl;
    box.hidden = false;
  } else {
    img.removeAttribute("src");
    box.hidden = true;
  }
}

function openExpenseModal({ section = "day1", entry = null, triggerCamera = false } = {}) {
  const modal = document.getElementById("expenseModal");
  if (!modal) return;

  const titleEl = document.getElementById("expenseModalTitle");
  const idInput = document.getElementById("expenseIdInput");
  const secSelect = document.getElementById("expenseSectionSelect");
  const nameInput = document.getElementById("expenseTitleInput");
  const currSelect = document.getElementById("expenseCurrencySelect");
  const amtInput = document.getElementById("expenseAmountInput");
  const hcInput = document.getElementById("expenseHeadcountInput");
  const noteInput = document.getElementById("expenseNoteInput");
  const allMemberIds = activeMembers.map((m) => m.id);
  const people = getActivePeopleCount();

  if (entry) {
    titleEl.innerHTML = `${lucideIcon("pencil", "icon-sm")}<span>${isEn() ? "Edit Expense" : "编辑开销记录"}</span>`;
    idInput.value = entry.id;
    secSelect.value = entry.section;
    nameInput.value = entry.title;
    currSelect.value = entry.currency || "CNY";
    selectedSplitMode = entry.splitMode === "per_person" ? "per_person" : "total";
    selectedUsePool = isEntryFromPool(entry);
    const splitList = Array.isArray(entry.splitAmong) && entry.splitAmong.length ? entry.splitAmong : allMemberIds;
    hcInput.value = String(splitList.length || entry.headcount || people);
    if (selectedSplitMode === "per_person") {
      amtInput.value = entry.unitAmount ? String(entry.unitAmount) : "";
    } else {
      amtInput.value = entry.amount ? String(entry.amount) : "";
    }
    noteInput.value = entry.note || "";
    setSelectedExpenseCat(entry.category || "other");
    updateReceiptPreview(entry.photo || "");
    populateExpenseMemberControls({
      members: activeMembers,
      selectedPaidBy: entry.paidBy || currentMemberId || allMemberIds[0],
      selectedSplitAmong: splitList,
      isEn: isEn(),
      onSplitChange: (ids) => {
        if (ids.length > 0) hcInput.value = String(ids.length);
        updateSplitModeUI();
      }
    });
  } else {
    titleEl.innerHTML = triggerCamera
      ? `${lucideIcon("camera", "icon-sm")}<span>${isEn() ? "Add Receipt Expense" : "拍照加入账单"}</span>`
      : `${lucideIcon("plus", "icon-sm")}<span>${isEn() ? "Add Expense" : "加入一笔开销"}</span>`;
    idInput.value = "";
    secSelect.value = section;
    nameInput.value = "";
    currSelect.value = activeTrip?.default_currency || "CNY";
    selectedSplitMode = "total";
    selectedUsePool = false;
    hcInput.value = String(people);
    amtInput.value = "";
    noteInput.value = "";
    setSelectedExpenseCat(section === "pre" ? "ticket" : "food");
    updateReceiptPreview("");
    populateExpenseMemberControls({
      members: activeMembers,
      selectedPaidBy: currentMemberId || allMemberIds[0],
      selectedSplitAmong: allMemberIds,
      isEn: isEn(),
      onSplitChange: (ids) => {
        if (ids.length > 0) hcInput.value = String(ids.length);
        updateSplitModeUI();
      }
    });
  }

  updatePoolModeUI();
  updateSplitModeUI();
  modal.hidden = false;

  if (triggerCamera) {
    const camInput = document.getElementById("expenseCameraInput");
    if (camInput) {
      setTimeout(() => camInput.click(), 80);
    }
  } else {
    setTimeout(() => nameInput.focus(), 60);
  }
}

function closeExpenseModal() {
  const modal = document.getElementById("expenseModal");
  if (modal) modal.hidden = true;
  const camInput = document.getElementById("expenseCameraInput");
  const albInput = document.getElementById("expenseAlbumInput");
  if (camInput) camInput.value = "";
  if (albInput) albInput.value = "";
}

function compressImageFile(file, maxWidth = 640, quality = 0.62) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleReceiptFile(file) {
  if (!file) return;
  try {
    const dataUrl = await compressImageFile(file);
    updateReceiptPreview(dataUrl);
    showToast(isEn() ? "Receipt photo ready" : "账单照片已压缩准备好");
  } catch {
    showToast(isEn() ? "Failed to load image, please retry" : "图片读取失败，请重试");
  }
}

function openLightbox(src, caption) {
  const lb = document.getElementById("photoLightbox");
  const img = document.getElementById("lightboxImg");
  const cap = document.getElementById("lightboxCaption");
  if (!lb || !img) return;
  img.src = src;
  if (cap) cap.textContent = caption || "";
  lb.hidden = false;
}

function closeLightbox() {
  const lb = document.getElementById("photoLightbox");
  if (lb) lb.hidden = true;
}

function exportLedgerSummary() {
  const entries = ledgerEntriesCache;
  const rate = getExchangeRate();
  const people = getActivePeopleCount();
  const poolTotalMyr = getPoolPerPersonMyr() * people;
  const poolTotalCny = poolTotalMyr * rate;

  let totalCny = 0;
  let totalMyr = 0;
  let combinedMyr = 0;
  let poolSpentCny = 0;

  const lines = [`【${activeTrip?.title || "重庆临时之旅"} · 共享账本与公费汇总】`];
  LEDGER_GROUPS.forEach((group) => {
    const list = entries.filter((e) => e.section === group.id && (Number(e.amount) || 0) > 0);
    if (!list.length) return;
    lines.push(`\n${group.title}`);
    list.forEach((it) => {
      const amt = Number(it.amount) || 0;
      const hc = Math.max(1, (it.splitAmong && it.splitAmong.length) || Number(it.headcount) || people);
      const perHead = amt / hc;
      const amtMyr = toHomeCurrencyMyr(amt, it.currency, rate);
      combinedMyr += amtMyr;
      if (it.currency === "MYR") totalMyr += amt;
      else if (it.currency === "CNY") totalCny += amt;
      else totalCny += amtMyr * rate;
      const fromPool = isEntryFromPool(it);
      if (fromPool) poolSpentCny += amtMyr * rate;
      const payer = activeMembers.find((m) => m.id === it.paidBy);
      const poolFlag = fromPool ? " [扣公费]" : payer ? ` [${payer.name}垫付]` : "";
      const notePart = it.note ? `（${it.note}）` : "";
      lines.push(
        `- ${it.title}：${formatMoney(it.currency, amt)}（人均 ${formatMoney(it.currency, perHead)}）${poolFlag}${notePart}`
      );
    });
  });

  const poolRemain = poolTotalCny - poolSpentCny;

  lines.push(`\n【公费账户】（${formatMoney("MYR", poolTotalMyr)} × ${rate} = ${formatMoney("CNY", poolTotalCny)}）`);
  lines.push(`- 公费已扣：${formatMoney("CNY", poolSpentCny)}（人均 ${formatMoney("CNY", poolSpentCny / people)}）`);
  lines.push(`- 公费剩余：${formatMoney("CNY", poolRemain)}（人均 ${formatMoney("CNY", poolRemain / people)}）`);
  lines.push(`\n【全程总计】`);
  lines.push(`- 人民币支出：${formatMoney("CNY", totalCny)}（人均 ${formatMoney("CNY", totalCny / people)}）`);
  lines.push(`- 马币支出：${formatMoney("MYR", totalMyr)}（人均 ${formatMoney("MYR", totalMyr / people)}）`);
  lines.push(`- 折合总计：${formatMoney("MYR", combinedMyr)}（${people}人均约 ${formatMoney("MYR", combinedMyr / people)}）`);

  copyText(lines.join("\n"));
}

function initLedger() {
  const rateInput = document.getElementById("exchangeRateInput");
  if (rateInput) {
    rateInput.addEventListener("change", async () => {
      const val = parseFloat(rateInput.value);
      if (!Number.isFinite(val) || val <= 0) return;
      try {
        activeTrip = await updateTripSettings({
          mode: activeTripMode,
          trip: activeTrip,
          patch: { exchange_rate: val }
        });
        renderLedger();
        showToast(isEn() ? "Exchange rate saved" : "汇率已更新保存");
      } catch (err) {
        showToast(isEn() ? `Save failed: ${err.message}` : `汇率保存失败：${err.message}`);
      }
    });
  }

  // 公费入金编辑区
  const togglePoolBtn = document.getElementById("togglePoolEditBtn");
  const poolEditBox = document.getElementById("poolEditBox");
  const poolInput = document.getElementById("poolPerPersonInput");
  const poolPreview = document.getElementById("poolEditTotalPreview");
  const savePoolBtn = document.getElementById("savePoolConfigBtn");

  const syncPoolEditPreview = () => {
    const val = parseFloat(poolInput && poolInput.value) || 0;
    if (poolPreview) poolPreview.textContent = formatMoney("MYR", val * getActivePeopleCount());
  };

  if (poolInput) {
    poolInput.value = String(getPoolPerPersonMyr());
    syncPoolEditPreview();
    poolInput.addEventListener("input", syncPoolEditPreview);
  }

  if (togglePoolBtn && poolEditBox) {
    togglePoolBtn.addEventListener("click", () => {
      poolEditBox.hidden = !poolEditBox.hidden;
      if (!poolEditBox.hidden && poolInput) {
        poolInput.value = String(getPoolPerPersonMyr());
        syncPoolEditPreview();
      }
    });
  }

  if (savePoolBtn && poolInput) {
    savePoolBtn.addEventListener("click", async () => {
      const val = parseFloat(poolInput.value);
      if (!Number.isFinite(val) || val < 0) {
        showToast(isEn() ? "Please enter a valid deposit amount" : "请输入有效的每人公费金额");
        return;
      }
      try {
        saveLocalPoolCache(val);
        activeTrip = await updateTripSettings({
          mode: activeTripMode,
          trip: activeTrip,
          patch: { public_fund_per_person: val }
        });
        renderLedger();
        showToast(isEn() ? "Public fund updated" : "公费总额已更新保存");
        if (poolEditBox) poolEditBox.hidden = true;
      } catch (err) {
        showToast(isEn() ? `Save failed: ${err.message}` : `保存失败：${err.message}`);
      }
    });
  }

  // 分摊成员快捷按钮（全选 / 仅自己）
  const splitAllBtn = document.getElementById("splitSelectAllBtn");
  const splitMeBtn = document.getElementById("splitOnlyMeBtn");
  if (splitAllBtn) {
    splitAllBtn.addEventListener("click", () => {
      document.querySelectorAll("#expenseSplitAmongGrid .split-member-cb").forEach((cb) => {
        cb.checked = true;
        cb.closest(".split-member-chip")?.classList.add("is-checked");
      });
      const hcInput = document.getElementById("expenseHeadcountInput");
      if (hcInput) hcInput.value = String(getActivePeopleCount());
      updateSplitModeUI();
    });
  }
  if (splitMeBtn) {
    splitMeBtn.addEventListener("click", () => {
      const targetId =
        currentMemberId ||
        document.getElementById("expensePaidBySelect")?.value ||
        activeMembers[0]?.id;
      document.querySelectorAll("#expenseSplitAmongGrid .split-member-cb").forEach((cb) => {
        const match = cb.value === targetId;
        cb.checked = match;
        cb.closest(".split-member-chip")?.classList.toggle("is-checked", match);
      });
      const hcInput = document.getElementById("expenseHeadcountInput");
      if (hcInput) hcInput.value = "1";
      updateSplitModeUI();
    });
  }

  document.querySelectorAll("#poolModeToggle .pool-mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedUsePool = btn.dataset.pool === "true";
      updatePoolModeUI();
    });
  });

  document.querySelectorAll("#splitModeToggle .split-mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedSplitMode = btn.dataset.split;
      updateSplitModeUI();
    });
  });

  ["expenseAmountInput", "expenseHeadcountInput", "expenseCurrencySelect"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", updateSplitModeUI);
    if (el) el.addEventListener("change", updateSplitModeUI);
  });

  document.querySelectorAll("#expenseCategoryGrid .cat-chip").forEach((chip) => {
    chip.addEventListener("click", () => setSelectedExpenseCat(chip.dataset.cat));
  });

  const camInput = document.getElementById("expenseCameraInput");
  const albInput = document.getElementById("expenseAlbumInput");
  if (camInput) camInput.addEventListener("change", () => handleReceiptFile(camInput.files[0]));
  if (albInput) albInput.addEventListener("change", () => handleReceiptFile(albInput.files[0]));

  const removeReceiptBtn = document.getElementById("removeReceiptBtn");
  if (removeReceiptBtn) removeReceiptBtn.addEventListener("click", () => updateReceiptPreview(""));

  const closeBtn = document.getElementById("closeExpenseModalBtn");
  const cancelBtn = document.getElementById("cancelExpenseBtn");
  const modal = document.getElementById("expenseModal");
  if (closeBtn) closeBtn.addEventListener("click", closeExpenseModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeExpenseModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeExpenseModal();
    });
  }

  const form = document.getElementById("expenseForm");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("expenseIdInput").value;
      const section = document.getElementById("expenseSectionSelect").value;
      const title = document.getElementById("expenseTitleInput").value.trim();
      const currency = document.getElementById("expenseCurrencySelect").value;
      const rawAmount = parseFloat(document.getElementById("expenseAmountInput").value);
      const paidBy =
        document.getElementById("expensePaidBySelect")?.value ||
        currentMemberId ||
        activeMembers[0]?.id ||
        "";
      const checkedSplit = getCheckedSplitAmongIds();
      const splitAmong = checkedSplit.length ? checkedSplit : activeMembers.map((m) => m.id);
      const headcount = Math.max(1, splitAmong.length);
      const note = document.getElementById("expenseNoteInput").value.trim();

      if (!title || !Number.isFinite(rawAmount) || rawAmount < 0) {
        showToast(isEn() ? "Please enter item name and valid amount" : "请填写消费项目与有效金额");
        return;
      }

      const totalAmount =
        selectedSplitMode === "per_person"
          ? Math.round(rawAmount * headcount * 100) / 100
          : Math.round(rawAmount * 100) / 100;

      const unitAmount =
        selectedSplitMode === "per_person"
          ? Math.round(rawAmount * 100) / 100
          : Math.round((totalAmount / headcount) * 100) / 100;

      const record = {
        id: id || "",
        section,
        title,
        amount: totalAmount,
        unitAmount,
        splitMode: selectedSplitMode,
        headcount,
        currency,
        category: selectedExpenseCat,
        paidBy,
        splitAmong,
        usePool: selectedUsePool,
        note,
        photo: pendingReceiptDataUrl
      };

      const saveBtn = document.getElementById("saveExpenseBtn");
      const saveLabel = saveBtn && saveBtn.querySelector(".btn-label");
      if (saveBtn) {
        saveBtn.disabled = true;
        if (saveLabel) saveLabel.textContent = isEn() ? "Saving..." : "正在保存...";
      }

      try {
        ledgerEntriesCache = await saveExpenseRecord({
          mode: activeTripMode,
          trip: activeTrip,
          members: activeMembers,
          currentExpenses: ledgerEntriesCache,
          record
        });
        renderLedger();
        updateCloudSyncBanner();
        const hidden = loadHiddenLedgerGroups();
        if (hidden.includes(section)) {
          restoreLedgerGroup(section);
        }
        closeExpenseModal();
        showToast(
          id
            ? isEn()
              ? "Expense updated"
              : "已更新支出记录"
            : isEn()
            ? "Added to trip ledger"
            : "已记入共享账本"
        );
      } catch (err) {
        showToast(isEn() ? `Save failed: ${err.message}` : `保存失败：${err.message}`);
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          if (saveLabel) saveLabel.textContent = isEn() ? "Save & Sync" : "保存并上传云端";
        }
      }
    });
  }

  const quickAddBtn = document.getElementById("quickAddExpenseBtn");
  if (quickAddBtn) {
    quickAddBtn.addEventListener("click", () => {
      const targetSec = Number.isInteger(currentDay) && currentDay >= 0 && currentDay <= 7 ? `day${currentDay}` : "day1";
      openExpenseModal({ section: targetSec });
    });
  }

  const refreshBtn = document.getElementById("refreshCloudLedgerBtn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", async () => {
      await refreshActiveTripData({ silent: false });
      showToast(isEn() ? "Synced latest trip & ledger" : "已同步最新行程与账本");
    });
  }

  const exportBtn = document.getElementById("exportLedgerBtn");
  if (exportBtn) exportBtn.addEventListener("click", exportLedgerSummary);

  const closeLb = document.getElementById("closeLightboxBtn");
  const lb = document.getElementById("photoLightbox");
  if (closeLb) closeLb.addEventListener("click", closeLightbox);
  if (lb) {
    lb.addEventListener("click", (e) => {
      if (e.target === lb) closeLightbox();
    });
  }
}

/* ==========================================================================
   多行程路由状态条、免注册团员身分选择器与 4 码 PIN 编辑模式控制
   ========================================================================== */
function syncTripHeaderUI() {
  const tripTitle = activeTrip
    ? isEn()
      ? activeTrip.title_en || activeTrip.title
      : activeTrip.title || I18N_UI.zh.brandText
    : I18N_UI.zh.brandText;

  const brandText = document.getElementById("brandText");
  if (brandText) {
    brandText.textContent = tripTitle;
  }

  const heroTitle = document.getElementById("heroTripTitle");
  if (heroTitle) {
    heroTitle.textContent = tripTitle;
  }

  const heroSub = document.getElementById("heroTripSub");
  if (heroSub && activeTrip) {
    const people = getActivePeopleCount();
    if (activeTrip.subtitle || activeTrip.subtitle_en) {
      heroSub.textContent = isEn()
        ? activeTrip.subtitle_en || `Nov 29 – Dec 6 · 8 Days · ${people} Travelers`
        : activeTrip.subtitle || `11月29日 – 12月6日 · 8 天 7 晚 · ${people} 人同行`;
    }
  }

  const slugBadge = document.getElementById("tripSlugBadge");
  if (slugBadge) {
    slugBadge.textContent = `/trip/${activeTripSlug}`;
  }

  const modeEl = document.getElementById("tripDataModeText");
  if (modeEl) {
    if (activeTripMode === "supabase") {
      modeEl.textContent = isEn() ? "Supabase Realtime Cloud" : "Supabase 实时云端模式";
    } else {
      modeEl.textContent = isEn() ? "Local Preset Showcase Mode" : "本地预设展示模式";
    }
  }

  const dateSpan = document.getElementById("tripDateSpan");
  if (dateSpan && activeTrip) {
    if (activeTrip.start_date && activeTrip.end_date) {
      dateSpan.textContent = `${activeTrip.start_date} – ${activeTrip.end_date}`;
    }
  }
}

function syncEditModeUI() {
  const banner = document.getElementById("editModeBanner");
  const toggleBtn = document.getElementById("toggleEditModeBtn");
  if (banner) {
    banner.hidden = !isEditModeUnlocked;
  }
  if (toggleBtn) {
    toggleBtn.classList.toggle("is-unlocked", isEditModeUnlocked);
    toggleBtn.innerHTML = isEditModeUnlocked
      ? `${lucideIcon("unlock", "icon-sm")}<span>${isEn() ? "Edit Mode On" : "编辑模式已开启"}</span>`
      : `${lucideIcon("lock", "icon-sm")}<span>${isEn() ? "Edit Mode" : "编辑模式"}</span>`;
  }
}

function openCurrentMemberPicker(allowClose = false) {
  openMemberPickerModal({
    trip: activeTrip,
    members: activeMembers,
    currentMemberId,
    isEn: isEn(),
    lucideIcon,
    allowClose,
    onSelect: (chosenId) => {
      currentMemberId = chosenId;
      saveMemberId(activeTripSlug, chosenId);
      renderMemberHeaderPill({
        members: activeMembers,
        currentMemberId,
        isEn: isEn(),
        lucideIcon
      });
      renderLedger();
      const m = activeMembers.find((x) => x.id === chosenId);
      const name = getMemberDisplayName(m, isEn());
      showToast(isEn() ? `Switched to ${name}` : `已切换当前身分：${name}`);
    }
  });
}

async function bootstrapTrip(slug, initialTab = "info") {
  activeTripSlug = slug || DEFAULT_TRIP_SLUG;
  unsubscribeTripRealtime();
  unsubscribeTripRealtime = () => {};

  const notFoundCard = document.getElementById("tripNotFoundCard");
  const bundle = await loadTripBundle(activeTripSlug, ITINERARY_DAYS);

  if (bundle.notFound) {
    activeTripMode = bundle.mode || "local";
    if (notFoundCard) {
      notFoundCard.hidden = false;
      const tEl = document.getElementById("tripNotFoundTitle");
      const dEl = document.getElementById("tripNotFoundDesc");
      if (tEl) tEl.textContent = isEn() ? `Trip Not Found: ${activeTripSlug}` : `未找到行程：${activeTripSlug}`;
      if (dEl) {
        dEl.textContent = isEn()
          ? "This trip slug does not exist yet (or Supabase is not configured). Open the Chongqing demo trip below."
          : "找不到该行程代码（或尚未配置 Supabase 云端数据库）。你可以点击下方按钮返回重庆示例行程。";
      }
    }
    VALID_TABS.forEach((t) => {
      const p = document.getElementById(`panel-${t}`);
      if (p) {
        p.hidden = true;
        p.classList.remove("is-active");
      }
    });
    syncTripHeaderUI();
    return;
  }

  if (notFoundCard) notFoundCard.hidden = true;

  activeTripMode = bundle.mode;
  activeTrip = bundle.trip;
  activeMembers = bundle.members;
  activeItineraryItems = bundle.itineraryItems;
  ledgerEntriesCache = bundle.expenses;

  if (Number.isFinite(Number(activeTrip.exchange_rate)) && Number(activeTrip.exchange_rate) > 0) {
    const rateInput = document.getElementById("exchangeRateInput");
    if (rateInput) rateInput.value = String(activeTrip.exchange_rate);
  }
  if (
    Number.isFinite(Number(activeTrip.public_fund_per_person)) &&
    Number(activeTrip.public_fund_per_person) >= 0
  ) {
    saveLocalPoolCache(Number(activeTrip.public_fund_per_person));
    const poolInput = document.getElementById("poolPerPersonInput");
    if (poolInput) poolInput.value = String(poolPerPersonMyrCache);
  }

  isEditModeUnlocked = isPinUnlockedInSession(activeTripSlug);
  syncTripHeaderUI();
  syncEditModeUI();

  // 免注册团员身分识别（未选过则自动弹出「你是谁？」）
  const savedMember = getSavedMemberId(activeTripSlug);
  const validSaved = activeMembers.some((m) => m.id === savedMember);
  currentMemberId = validSaved ? savedMember : "";

  renderMemberHeaderPill({
    members: activeMembers,
    currentMemberId,
    isEn: isEn(),
    lucideIcon
  });

  renderDayTabs();
  renderDayPanel();
  renderLedger();
  updateCloudSyncBanner();
  switchMainTab(initialTab, false);

  if (!currentMemberId) {
    openCurrentMemberPicker(false);
  }

  // Supabase Realtime 实时监听
  unsubscribeTripRealtime = subscribeTripRealtime({
    mode: activeTripMode,
    tripId: activeTrip.id,
    onChange: () => {
      refreshActiveTripData({ silent: true });
    }
  });
}

function initMultiTripControls() {
  const memberBtn = document.getElementById("currentMemberBtn");
  if (memberBtn) {
    memberBtn.addEventListener("click", () => openCurrentMemberPicker(Boolean(currentMemberId)));
  }

  // 偏好设置弹窗（收纳字号、中英文与云端同步状态）
  const openSettingsBtn = document.getElementById("openSettingsBtn");
  const closeSettingsBtn = document.getElementById("closeSettingsModalBtn");
  const settingsModal = document.getElementById("settingsModal");
  if (openSettingsBtn && settingsModal) {
    openSettingsBtn.addEventListener("click", () => {
      settingsModal.hidden = false;
    });
  }
  if (closeSettingsBtn && settingsModal) {
    closeSettingsBtn.addEventListener("click", () => {
      settingsModal.hidden = true;
    });
  }
  if (settingsModal) {
    settingsModal.addEventListener("click", (e) => {
      if (e.target === settingsModal) settingsModal.hidden = true;
    });
  }

  // 封面卡快捷跳转按钮
  document.querySelectorAll("[data-hero-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchMainTab(btn.dataset.heroJump);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  const closeMemberBtn = document.getElementById("closeMemberPickerBtn");
  const memberModal = document.getElementById("memberPickerModal");
  if (closeMemberBtn) {
    closeMemberBtn.addEventListener("click", () => {
      if (currentMemberId) closeMemberPickerModal();
    });
  }
  if (memberModal) {
    memberModal.addEventListener("click", (e) => {
      if (e.target === memberModal && currentMemberId) closeMemberPickerModal();
    });
  }

  const openDefaultBtn = document.getElementById("openDefaultTripBtn");
  if (openDefaultBtn) {
    openDefaultBtn.addEventListener("click", () => {
      syncBrowserRoute(DEFAULT_TRIP_SLUG, "info");
      bootstrapTrip(DEFAULT_TRIP_SLUG, "info");
    });
  }

  // PIN 编辑模式开启/退出
  const toggleEditBtn = document.getElementById("toggleEditModeBtn");
  const exitEditBtn = document.getElementById("exitEditModeBtn");
  const closePinBtn = document.getElementById("closePinModalBtn");
  const pinModal = document.getElementById("pinModal");

  const lockEditMode = () => {
    isEditModeUnlocked = false;
    setPinUnlockedInSession(activeTripSlug, false);
    syncEditModeUI();
    renderDayPanel();
    showToast(isEn() ? "Edit Mode locked" : "已退出编辑模式");
  };

  if (toggleEditBtn) {
    toggleEditBtn.addEventListener("click", () => {
      if (isEditModeUnlocked) {
        lockEditMode();
        return;
      }
      openPinModal({
        mode: activeTripMode,
        isEn: isEn(),
        lucideIcon,
        onVerify: async (pin) => {
          const ok = await verifyTripPin({ mode: activeTripMode, trip: activeTrip, pin });
          if (ok) {
            isEditModeUnlocked = true;
            setPinUnlockedInSession(activeTripSlug, true);
            syncEditModeUI();
            renderDayPanel();
            showToast(isEn() ? "Edit Mode unlocked" : "验证成功，已开启编辑模式");
          }
          return ok;
        }
      });
    });
  }

  if (exitEditBtn) exitEditBtn.addEventListener("click", lockEditMode);
  if (closePinBtn) closePinBtn.addEventListener("click", closePinModal);
  if (pinModal) {
    pinModal.addEventListener("click", (e) => {
      if (e.target === pinModal) closePinModal();
    });
  }

  const closeItinBtn = document.getElementById("closeItinModalBtn");
  const itinModal = document.getElementById("itineraryItemModal");
  if (closeItinBtn) closeItinBtn.addEventListener("click", closeItineraryItemModal);
  if (itinModal) {
    itinModal.addEventListener("click", (e) => {
      if (e.target === itinModal) closeItineraryItemModal();
    });
  }

  // 监听 URL hash / 浏览器前进后退切换行程或 Tab
  const onRouteChange = () => {
    const parsed = parseTripRoute(window.location.pathname, window.location.hash);
    if (parsed.slug !== activeTripSlug) {
      bootstrapTrip(parsed.slug, parsed.tab || "info");
    } else if (parsed.tab && parsed.tab !== currentMainTab) {
      switchMainTab(parsed.tab, false);
    }
  };
  window.addEventListener("hashchange", onRouteChange);
  window.addEventListener("popstate", onRouteChange);
}

/* ==========================================================================
   语言切换控制（中文 / English）
   ========================================================================== */
function setLanguage(lang, { rerender = true, announce = false } = {}) {
  currentLang = lang === "en" ? "en" : "zh";
  try {
    localStorage.setItem(STORAGE_KEY_LANG, currentLang);
  } catch {
    // ignore
  }

  applyStaticI18n();

  const langBtn = document.getElementById("langToggleBtn");
  if (langBtn) {
    langBtn.setAttribute("aria-pressed", currentLang === "en" ? "true" : "false");
  }

  const pill = document.getElementById("currentTabPill");
  if (pill) {
    pill.textContent = getTabLabel(currentMainTab);
  }

  if (rerender) {
    syncTripHeaderUI();
    syncEditModeUI();
    renderMemberHeaderPill({
      members: activeMembers,
      currentMemberId,
      isEn: isEn(),
      lucideIcon
    });
    renderWeatherCards();
    renderDayTabs();
    renderDayPanel();
    renderReservations();
    renderFoodGuide();
    syncToggleAllTipsBtn();
    renderPackingList();
    renderLedger();
    updateSplitModeUI();
    updateCloudSyncBanner();
  }

  if (announce) {
    showToast(currentLang === "en" ? "Switched to English" : "已切换为中文");
  }
}

function initLanguageToggle() {
  let saved = "zh";
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LANG);
    if (raw === "en" || raw === "zh") saved = raw;
  } catch {
    // ignore
  }

  setLanguage(saved, { rerender: false, announce: false });

  const langBtn = document.getElementById("langToggleBtn");
  if (langBtn) {
    langBtn.addEventListener("click", () => {
      const next = currentLang === "en" ? "zh" : "en";
      setLanguage(next, { rerender: true, announce: true });
    });
  }
}

/* ==========================================================================
   启动初始化
   ========================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  hydrateLucideIcons(document);
  initLanguageToggle();
  initFontScale();

  const initialRoute = parseTripRoute(window.location.pathname, window.location.hash);
  activeTripSlug = initialRoute.slug;

  initMainTabs(initialRoute.tab);
  loadChongqingWeather();

  document.getElementById("prevDayBtn").addEventListener("click", () => {
    const visible = getVisibleDays();
    const idx = visible.findIndex((d) => d.day === currentDay);
    if (idx > 0) selectDay(visible[idx - 1].day, true);
  });
  document.getElementById("nextDayBtn").addEventListener("click", () => {
    const visible = getVisibleDays();
    const idx = visible.findIndex((d) => d.day === currentDay);
    if (idx >= 0 && idx < visible.length - 1) selectDay(visible[idx + 1].day, true);
  });

  // 航班与住宿区复制按钮
  document.querySelectorAll("#flights [data-copy], #stay [data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.dataset.copy, btn));
  });

  initDepartureDate();
  renderReservations();
  initFoodFilters();
  renderFoodGuide();
  renderTipsAccordion();

  initPackingChecklist();
  initLedger();
  initMultiTripControls();

  bootstrapTrip(initialRoute.slug, initialRoute.tab);
});


