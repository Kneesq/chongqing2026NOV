/**
 * Multi-currency expense settlement engine.
 * Converts supported currencies into MYR (home currency) and CNY (destination currency),
 * calculates each member's personal spending, group totals, and minimum-transfer
 * "Who Owes Whom" settlement pairs for personal out-of-pocket expenses.
 */

// Approximate fallback multipliers to MYR for additional currencies (CNY uses dynamic trip rate)
const EXTRA_TO_MYR = {
  MYR: 1,
  USD: 4.45,
  TWD: 0.138,
  JPY: 0.0295
};

export function toHomeCurrencyMyr(amount, currency, cnyPerMyr = 1.59) {
  const n = Number(amount) || 0;
  const rate = Number(cnyPerMyr) > 0 ? Number(cnyPerMyr) : 1.59;
  const code = String(currency || "CNY").toUpperCase();
  if (code === "MYR") return n;
  if (code === "CNY") return n / rate;
  return n * (EXTRA_TO_MYR[code] || 1 / rate);
}

export function computeExpenseSettlement({
  entries = [],
  members = [],
  exchangeRate = 1.59,
  isFromPoolFn = (e) => Boolean(e.usePool ?? e.use_pool)
} = {}) {
  const rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 1.59;
  const memberList = Array.isArray(members) ? members : [];
  const memberIds = memberList.map((m) => m.id);
  const memberMap = new Map(memberList.map((m) => [m.id, m]));

  const statsById = new Map();
  memberList.forEach((m) => {
    statsById.set(m.id, {
      id: m.id,
      name: m.name,
      displayNameEn: m.displayNameEn || m.display_name_en || m.name,
      personalShareMyr: 0,      // Total true cost for this person (personal + pool share)
      paidOutOfPocketMyr: 0,    // Total paid out-of-pocket (non-pool)
      outOfPocketShareMyr: 0,   // Their share of non-pool expenses
      netBalanceMyr: 0          // paidOutOfPocketMyr - outOfPocketShareMyr (>0 owed to them, <0 they owe)
    });
  });

  let groupTotalCny = 0;
  let groupTotalMyr = 0;
  let groupCombinedMyr = 0;
  let poolSpentCny = 0;

  entries.forEach((entry) => {
    const amt = Number(entry.amount) || 0;
    if (amt <= 0) return;

    const curr = String(entry.currency || "CNY").toUpperCase();
    const amtMyr = toHomeCurrencyMyr(amt, curr, rate);
    groupCombinedMyr += amtMyr;

    if (curr === "MYR") groupTotalMyr += amt;
    else if (curr === "CNY") groupTotalCny += amt;

    const fromPool = Boolean(isFromPoolFn(entry));
    if (fromPool) {
      poolSpentCny += amtMyr * rate;
    }

    // Determine split participants (fallback to all members if empty)
    const rawSplit = Array.isArray(entry.splitAmong)
      ? entry.splitAmong
      : Array.isArray(entry.split_among)
      ? entry.split_among
      : [];
    const validSplit = rawSplit.filter((id) => statsById.has(id));
    const participants = validSplit.length > 0 ? validSplit : memberIds;

    if (participants.length === 0) return;

    const perPersonMyr = amtMyr / participants.length;
    participants.forEach((pid) => {
      const st = statsById.get(pid);
      if (!st) return;
      st.personalShareMyr += perPersonMyr;
      if (!fromPool) {
        st.outOfPocketShareMyr += perPersonMyr;
      }
    });

    if (!fromPool) {
      const payerId = entry.paidBy || entry.paid_by;
      const resolvedPayer = payerId && statsById.has(payerId) ? payerId : memberIds[0];
      if (resolvedPayer && statsById.has(resolvedPayer)) {
        statsById.get(resolvedPayer).paidOutOfPocketMyr += amtMyr;
      }
    }
  });

  const debtors = [];
  const creditors = [];

  const memberStats = memberList.map((m) => {
    const st = statsById.get(m.id);
    const net = Math.round((st.paidOutOfPocketMyr - st.outOfPocketShareMyr) * 100) / 100;
    st.netBalanceMyr = net;
    st.personalShareCny = st.personalShareMyr * rate;
    st.paidOutOfPocketCny = st.paidOutOfPocketMyr * rate;
    st.netBalanceCny = net * rate;

    if (net < -0.01) {
      debtors.push({ id: m.id, amount: Math.abs(net) });
    } else if (net > 0.01) {
      creditors.push({ id: m.id, amount: net });
    }
    return st;
  });

  // Sort largest balances first for minimal transfer count
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di];
    const c = creditors[ci];
    const pay = Math.round(Math.min(d.amount, c.amount) * 100) / 100;
    if (pay >= 0.01) {
      const fromM = memberMap.get(d.id);
      const toM = memberMap.get(c.id);
      transfers.push({
        fromId: d.id,
        fromName: fromM ? fromM.name : d.id,
        fromNameEn: fromM ? fromM.displayNameEn || fromM.display_name_en || fromM.name : d.id,
        toId: c.id,
        toName: toM ? toM.name : c.id,
        toNameEn: toM ? toM.displayNameEn || toM.display_name_en || toM.name : c.id,
        amountMyr: pay,
        amountCny: Math.round(pay * rate * 100) / 100
      });
    }
    d.amount = Math.round((d.amount - pay) * 100) / 100;
    c.amount = Math.round((c.amount - pay) * 100) / 100;
    if (d.amount < 0.01) di += 1;
    if (c.amount < 0.01) ci += 1;
  }

  return {
    rate,
    groupTotalCny,
    groupTotalMyr,
    groupCombinedMyr,
    groupCombinedCny: groupCombinedMyr * rate,
    poolSpentCny,
    memberStats,
    statsById,
    transfers
  };
}
