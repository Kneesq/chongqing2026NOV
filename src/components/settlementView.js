import { computeExpenseSettlement } from "../lib/settlement.js";
import { getMemberDisplayName } from "./memberIdentity.js";

function fmt(currency, amount) {
  const n = Number(amount) || 0;
  const sign = n < 0 ? "-" : "";
  const formatted = Math.abs(n).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (currency === "MYR") return `${sign}RM ${formatted}`;
  if (currency === "CNY") return `${sign}¥ ${formatted}`;
  return `${sign}${currency} ${formatted}`;
}

/**
 * Renders the "My Personal Spending / Group Total / Who Owes Whom" card
 * into #settlementCard inside the Ledger / Expenses panel.
 */
export function renderSettlementPanel({
  entries,
  members,
  currentMemberId,
  exchangeRate,
  isEn,
  lucideIcon,
  isFromPoolFn,
  onSwitchMember
}) {
  const container = document.getElementById("settlementCard");
  if (!container) return;

  const result = computeExpenseSettlement({
    entries,
    members,
    exchangeRate,
    isFromPoolFn
  });

  const activeMember = (members || []).find((m) => m.id === currentMemberId) || (members || [])[0];
  const myStat = activeMember ? result.statsById.get(activeMember.id) : null;
  const activeName = getMemberDisplayName(activeMember, isEn);

  const myShareMyr = myStat ? myStat.personalShareMyr : 0;
  const myShareCny = myStat ? myStat.personalShareCny : 0;
  const myPaidMyr = myStat ? myStat.paidOutOfPocketMyr : 0;
  const myNetMyr = myStat ? myStat.netBalanceMyr : 0;

  let myNetLabel = isEn ? "Settled (RM 0.00)" : "已结清（RM 0.00）";
  let myNetClass = "is-settled";
  if (myNetMyr > 0.01) {
    myNetLabel = isEn
      ? `Owed to you +${fmt("MYR", myNetMyr)}`
      : `应收回 +${fmt("MYR", myNetMyr)}`;
    myNetClass = "is-credit";
  } else if (myNetMyr < -0.01) {
    myNetLabel = isEn
      ? `You owe ${fmt("MYR", Math.abs(myNetMyr))}`
      : `待支付 ${fmt("MYR", Math.abs(myNetMyr))}`;
    myNetClass = "is-debt";
  }

  const transfersHtml = result.transfers.length
    ? result.transfers
        .map((t) => {
          const fromDisp = isEn ? t.fromNameEn : t.fromName;
          const toDisp = isEn ? t.toNameEn : t.toName;
          const isMyDebt = activeMember && t.fromId === activeMember.id;
          const isMyCredit = activeMember && t.toId === activeMember.id;
          const rowClass = isMyDebt ? "is-my-debt" : isMyCredit ? "is-my-credit" : "";
          return `
            <div class="settlement-transfer-row ${rowClass}">
              <div class="settlement-parties">
                <span class="settlement-person ${isMyDebt ? "is-debtor" : ""}">${fromDisp}</span>
                <span class="settlement-arrow">${lucideIcon("arrow-right", "icon-sm")}</span>
                <span class="settlement-person is-creditor">${toDisp}</span>
              </div>
              <div class="settlement-amount tabular-nums">
                <strong>${fmt("MYR", t.amountMyr)}</strong>
                <span>≈ ${fmt("CNY", t.amountCny)}</span>
              </div>
            </div>
          `;
        })
        .join("")
    : `<p class="ledger-empty is-settled-msg">${
        isEn
          ? "All personal out-of-pocket expenses are settled."
          : "目前所有个人代垫款项均已结清，无需互相转账。"
      }</p>`;

  container.innerHTML = `
    <div class="settlement-head">
      <div>
        <h3 class="pool-title">
          ${lucideIcon("users")}
          <span>${isEn ? `My Spending & Who Owes Whom` : `我的个人花费与「谁该付给谁」`}</span>
        </h3>
      </div>
      <button type="button" class="copy-soft-btn amap-btn-sm" id="settlementSwitchMemberBtn">
        ${lucideIcon("user", "icon-sm")}
        <span>${activeName} · ${isEn ? "Switch" : "切换身分"}</span>
      </button>
    </div>

    <div class="settlement-kpi-grid">
      <div class="settlement-kpi-box is-money-accent">
        <span class="ledger-total-label">${isEn ? `My Personal Share (${activeName})` : `我的个人花费（${activeName}）`}</span>
        <strong class="ledger-total-amount tabular-nums" id="myPersonalShareVal">${fmt("MYR", myShareMyr)}</strong>
        <span class="ledger-total-sub tabular-nums">≈ ${fmt("CNY", myShareCny)} · ${isEn ? "Out-of-pocket paid" : "个人已代垫"} ${fmt("MYR", myPaidMyr)}</span>
      </div>
      <div class="settlement-kpi-box">
        <span class="ledger-total-label">${isEn ? "Group Combined Total" : "全团总花费（约合）"}</span>
        <strong class="ledger-total-amount tabular-nums" id="groupCombinedTotalVal">${fmt("MYR", result.groupCombinedMyr)}</strong>
        <span class="ledger-total-sub tabular-nums">≈ ${fmt("CNY", result.groupCombinedCny)} · <strong class="settlement-net-pill ${myNetClass}">${myNetLabel}</strong></span>
      </div>
    </div>

    <div class="settlement-transfers-wrap">
      <div class="settlement-subhead">
        ${lucideIcon("receipt", "icon-sm")}
        <span>${isEn ? "Who Owes Whom (Personal Advances Settlement)" : "谁该付给谁（个人代垫极简结清方案）"}</span>
      </div>
      <div class="settlement-transfer-list" id="settlementTransferList">
        ${transfersHtml}
      </div>
    </div>
  `;

  const switchBtn = container.querySelector("#settlementSwitchMemberBtn");
  if (switchBtn && typeof onSwitchMember === "function") {
    switchBtn.addEventListener("click", onSwitchMember);
  }
}

/**
 * Populates the Payer (`paid_by`) select and Split Participants (`split_among`) checkboxes
 * inside the Expense modal.
 */
export function populateExpenseMemberControls({
  members,
  selectedPaidBy,
  selectedSplitAmong,
  isEn,
  onSplitChange
}) {
  const payerSelect = document.getElementById("expensePaidBySelect");
  const splitGrid = document.getElementById("expenseSplitAmongGrid");
  if (!payerSelect || !splitGrid) return;

  const list = members || [];
  payerSelect.innerHTML = list
    .map((m) => {
      const disp = getMemberDisplayName(m, isEn);
      return `<option value="${m.id}">${disp}</option>`;
    })
    .join("");

  if (selectedPaidBy && list.some((m) => m.id === selectedPaidBy)) {
    payerSelect.value = selectedPaidBy;
  } else if (list[0]) {
    payerSelect.value = list[0].id;
  }

  const splitSet = new Set(
    Array.isArray(selectedSplitAmong) && selectedSplitAmong.length
      ? selectedSplitAmong
      : list.map((m) => m.id)
  );

  splitGrid.innerHTML = list
    .map((m) => {
      const checked = splitSet.has(m.id);
      const disp = getMemberDisplayName(m, isEn);
      return `
        <label class="split-member-chip ${checked ? "is-checked" : ""}">
          <input type="checkbox" class="split-member-cb" value="${m.id}" ${checked ? "checked" : ""} />
          <span>${disp}</span>
        </label>
      `;
    })
    .join("");

  splitGrid.querySelectorAll(".split-member-cb").forEach((cb) => {
    cb.addEventListener("change", () => {
      cb.closest(".split-member-chip")?.classList.toggle("is-checked", cb.checked);
      if (typeof onSplitChange === "function") onSplitChange(getCheckedSplitAmongIds());
    });
  });
}

export function getCheckedSplitAmongIds() {
  return [...document.querySelectorAll("#expenseSplitAmongGrid .split-member-cb:checked")].map(
    (cb) => cb.value
  );
}
