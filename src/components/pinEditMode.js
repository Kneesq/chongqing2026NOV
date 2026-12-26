/**
 * 4-digit PIN Edit Mode Controller + Itinerary Item Editor Modal
 */

function pinSessionKey(slug) {
  return `cq_pin_unlocked_${slug || "chongqing-2026-nov"}`;
}

export function isPinUnlockedInSession(slug) {
  try {
    return sessionStorage.getItem(pinSessionKey(slug)) === "1";
  } catch {
    return false;
  }
}

export function setPinUnlockedInSession(slug, unlocked) {
  try {
    if (unlocked) sessionStorage.setItem(pinSessionKey(slug), "1");
    else sessionStorage.removeItem(pinSessionKey(slug));
  } catch {
    // ignore
  }
}

export function openPinModal({ mode, isEn, lucideIcon, onVerify }) {
  const modal = document.getElementById("pinModal");
  const titleEl = document.getElementById("pinModalTitle");
  const descEl = document.getElementById("pinModalDesc");
  const hintEl = document.getElementById("pinDemoHint");
  const inputEl = document.getElementById("pinCodeInput");
  const errEl = document.getElementById("pinErrorMsg");
  const formEl = document.getElementById("pinVerifyForm");
  if (!modal || !inputEl || !formEl) return;

  if (titleEl) {
    titleEl.innerHTML = `${lucideIcon("lock", "icon-sm")}<span>${
      isEn ? "Unlock Edit Mode (4-Digit PIN)" : "开启行程编辑模式（4 码 PIN）"
    }</span>`;
  }
  if (descEl) {
    descEl.textContent = isEn
      ? "Enter the 4-digit trip organizer PIN to add, edit, reorder, or delete itinerary items."
      : "请输入本团 4 位数字 PIN 码，验证通过后即可直接新增、修改、排序或删除行程项目。";
  }
  if (hintEl) {
    if (mode !== "supabase") {
      hintEl.hidden = false;
      hintEl.textContent = isEn ? "Demo mode default PIN: 2026" : "本地演示模式默认 PIN：2026";
    } else {
      hintEl.hidden = true;
    }
  }
  if (errEl) {
    errEl.hidden = true;
    errEl.textContent = "";
  }
  inputEl.value = "";
  modal.hidden = false;
  setTimeout(() => inputEl.focus(), 60);

  // Replace submit handler cleanly
  const nextForm = formEl.cloneNode(true);
  formEl.parentNode.replaceChild(nextForm, formEl);
  const nextInput = nextForm.querySelector("#pinCodeInput");
  const nextErr = nextForm.querySelector("#pinErrorMsg");
  const cancelBtn = nextForm.querySelector("#cancelPinBtn");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      modal.hidden = true;
    });
  }

  nextForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = (nextInput.value || "").trim();
    if (!/^\d{4}$/.test(pin)) {
      if (nextErr) {
        nextErr.textContent = isEn ? "Please enter a 4-digit numeric PIN." : "请输入 4 位数字 PIN 码。";
        nextErr.hidden = false;
      }
      return;
    }
    const ok = await onVerify(pin);
    if (ok) {
      modal.hidden = true;
    } else if (nextErr) {
      nextErr.textContent = isEn ? "Incorrect PIN. Please try again." : "PIN 码不正确，请重新输入。";
      nextErr.hidden = false;
      nextInput.select();
    }
  });
}

export function closePinModal() {
  const modal = document.getElementById("pinModal");
  if (modal) modal.hidden = true;
}

export function openItineraryItemModal({
  dayNumber,
  item = null,
  nextSortOrder = 1,
  isEn,
  lucideIcon,
  onSave
}) {
  const modal = document.getElementById("itineraryItemModal");
  const titleEl = document.getElementById("itinModalTitle");
  const formEl = document.getElementById("itineraryItemForm");
  if (!modal || !formEl) return;

  const isEdit = Boolean(item && item.id);
  if (titleEl) {
    titleEl.innerHTML = `${lucideIcon(isEdit ? "pencil" : "plus", "icon-sm")}<span>${
      isEdit
        ? isEn
          ? "Edit Itinerary Item"
          : "编辑行程项目"
        : isEn
        ? "Add Itinerary Item"
        : "新增行程项目"
    }</span>`;
  }

  // Clone form to avoid stacking listeners
  const nextForm = formEl.cloneNode(true);
  formEl.parentNode.replaceChild(nextForm, formEl);

  const timeInput = nextForm.querySelector("#itinTimeInput");
  const titleInput = nextForm.querySelector("#itinTitleInput");
  const descInput = nextForm.querySelector("#itinDescInput");
  const locInput = nextForm.querySelector("#itinLocInput");
  const tagsInput = nextForm.querySelector("#itinTagsInput");
  const tipInput = nextForm.querySelector("#itinTipInput");
  const cancelBtn = nextForm.querySelector("#cancelItinModalBtn");

  timeInput.value = item?.time || "";
  titleInput.value = item?.title || "";
  descInput.value = item?.desc || "";
  locInput.value = item?.locationName || item?.mapQuery || "";
  tagsInput.value = Array.isArray(item?.tags) ? item.tags.map((t) => t.text).join(", ") : "";
  tipInput.value = item?.tip || "";

  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      modal.hidden = true;
    });
  }

  nextForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    if (!title) return;

    const tags = tagsInput.value
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text) => ({ text, type: "free" }));

    const loc = locInput.value.trim();
    await onSave({
      id: item?.id || "",
      dayNumber,
      time: timeInput.value.trim() || (isEn ? "Flexible" : "自由安排"),
      title,
      desc: descInput.value.trim(),
      locationName: loc,
      mapQuery: loc,
      tags,
      metro: item?.metro || null,
      tip: tipInput.value.trim(),
      isNature: Boolean(item?.isNature),
      sortOrder: item?.sortOrder || nextSortOrder
    });
    modal.hidden = true;
  });

  modal.hidden = false;
  setTimeout(() => titleInput.focus(), 60);
}

export function closeItineraryItemModal() {
  const modal = document.getElementById("itineraryItemModal");
  if (modal) modal.hidden = true;
}
