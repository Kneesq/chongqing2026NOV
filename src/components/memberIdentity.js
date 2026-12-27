/**
 * Zero-registration Member Identity Picker ("你是誰？ / Who are you?")
 * Stores selected member ID per trip slug in localStorage.
 */

function memberStorageKey(slug) {
  return `cq_selected_member_${slug || "chongqing-2026-nov"}`;
}

export function getSavedMemberId(slug) {
  try {
    return localStorage.getItem(memberStorageKey(slug)) || "";
  } catch {
    return "";
  }
}

export function saveMemberId(slug, memberId) {
  try {
    if (memberId) localStorage.setItem(memberStorageKey(slug), memberId);
    else localStorage.removeItem(memberStorageKey(slug));
  } catch {
    // ignore
  }
}

export function getMemberDisplayName(member, isEn) {
  if (!member) return isEn ? "Guest" : "未选择";
  return isEn ? member.display_name_en || member.name : member.name;
}

export function renderMemberHeaderPill({ members, currentMemberId, isEn }) {
  const btn = document.getElementById("currentMemberBtn");
  if (!btn) return;
  const active = (members || []).find((m) => m.id === currentMemberId);
  const label = active
    ? getMemberDisplayName(active, isEn)
    : isEn
    ? "Who are you?"
    : "选择身分";
  btn.innerHTML = `<span class="member-dot" aria-hidden="true"></span><span class="member-pill-name">${label}</span>`;
  btn.title = isEn ? "Switch trip member identity" : "切换当前团员身分";
}

export function openMemberPickerModal({
  trip,
  members,
  currentMemberId,
  isEn,
  lucideIcon,
  allowClose = false,
  onSelect
}) {
  const modal = document.getElementById("memberPickerModal");
  const listEl = document.getElementById("memberPickerList");
  const titleEl = document.getElementById("memberPickerTitle");
  const descEl = document.getElementById("memberPickerDesc");
  const closeBtn = document.getElementById("closeMemberPickerBtn");

  if (!modal || !listEl) return;

  if (titleEl) {
    titleEl.innerHTML = `${lucideIcon("users", "icon-sm")}<span>${
      isEn ? "Who are you?" : "你是哪一位团员？"
    }</span>`;
  }
  if (descEl) {
    const tripTitle = isEn ? trip?.title_en || trip?.title || "Trip" : trip?.title || "本次行程";
    descEl.textContent = isEn
      ? `Select your name in "${tripTitle}" for personal spending & split-bill tracking. No login required.`
      : `请点选你在「${tripTitle}」中的名字，用于统计个人花销与分账结算（免注册，随时可切换）。`;
  }
  if (closeBtn) {
    closeBtn.hidden = !allowClose;
  }

  listEl.innerHTML = (members || [])
    .map((m) => {
      const isCurrent = m.id === currentMemberId;
      const dispName = getMemberDisplayName(m, isEn);
      const roleLabel =
        m.role === "organizer"
          ? isEn
            ? "Organizer"
            : "团长"
          : isEn
          ? "Member"
          : "团员";
      return `
        <button
          type="button"
          class="member-pick-card ${isCurrent ? "is-selected" : ""}"
          data-pick-member="${m.id}"
        >
          <span class="member-pick-left">
            <span class="member-pick-avatar">${lucideIcon("user", "icon-sm")}</span>
            <span class="member-pick-name">${dispName}</span>
          </span>
          <span class="member-pick-right">
            <span class="ui-badge-mini">${roleLabel}</span>
            ${isCurrent ? lucideIcon("check", "icon-sm") : ""}
          </span>
        </button>
      `;
    })
    .join("");

  listEl.querySelectorAll("[data-pick-member]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosenId = btn.dataset.pickMember;
      modal.hidden = true;
      if (typeof onSelect === "function") onSelect(chosenId);
    });
  });

  modal.hidden = false;
}

export function closeMemberPickerModal() {
  const modal = document.getElementById("memberPickerModal");
  if (modal) modal.hidden = true;
}
