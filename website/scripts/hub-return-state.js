import { confirmJourneyTransition } from "./journey-authority.js";

const reading = document.querySelector("[data-hub-return-reading]");
const continuation = document.querySelector("[data-hub-return-continuation]");
const field = document.querySelector("[data-return-field]");
const seamsByOrigin = new Map([
  ["Ocean", ["/portal/deepwater", "Continue into Deepwater"]],
  ["Deepwater", ["/portal/first-door", "Let the First Door open"]],
  ["First Door", ["/portal/motion", "Enter the Motion Field"]],
  ["Mirage", ["/portal/motion", "Enter the Motion Field"]],
  ["Shore", ["/portal/ocean", "Face the Ocean"]],
  ["Ruins", ["/portal/quiet-grove", "Find the Quiet Grove"]],
  ["Quiet Grove", ["/portal/motion", "Resume through Motion"]],
  ["Spiral Grove", ["/portal/quiet-grove", "Find the Quiet Grove"]],
  ["Doug", ["/portal/motion", "Follow the cleared vector"]],
]);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readReturnState() {
  try {
    const stored = sessionStorage.getItem("threshold-return-state");
    const state = stored ? JSON.parse(stored) : null;
    if (!["origin", "value", "detail"].every((key) =>
      typeof state?.[key] === "string" && state[key].trim()
    )) {
      return null;
    }
    const submissionId = UUID_PATTERN.test(state.submissionId || "")
      ? state.submissionId
      : crypto.randomUUID();
    if (submissionId !== state.submissionId) {
      sessionStorage.setItem("threshold-return-state", JSON.stringify({
        ...state,
        submissionId
      }));
    }
    return {
      origin: state.origin.trim(),
      value: state.value.trim(),
      detail: state.detail.trim(),
      submissionId,
      ...(typeof state.engineNodeId === "string"
        ? { engineNodeId: state.engineNodeId }
        : {}),
      ...(typeof state.engineTransitionId === "string"
        ? { engineTransitionId: state.engineTransitionId }
        : {}),
      ...(Array.isArray(state.engineSourceEventIds)
        ? { engineSourceEventIds: state.engineSourceEventIds.filter((id) => typeof id === "string") }
        : {})
    };
  } catch (error) {
    console.warn("Threshold Return state could not be restored.", error);
    return null;
  }
}

function hideContinuation() {
  if (!continuation) return;
  continuation.hidden = true;
  continuation.removeAttribute("href");
}

function showContinuation(origin) {
  if (!continuation) return;
  const seam = seamsByOrigin.get(origin);
  if (!seam) {
    hideContinuation();
    return;
  }
  const [href, label] = seam;
  continuation.href = href;
  continuation.textContent = `Suggested passage: ${label}`;
  continuation.hidden = false;
}

async function initializeReturnHub() {
  if (!reading) return;
  hideContinuation();

  const state = readReturnState();
  if (state) {
    if (state.origin === "Seed Return") {
      if (
        !state.engineTransitionId
        || !Array.isArray(state.engineSourceEventIds)
        || state.engineSourceEventIds.length === 0
      ) {
        throw new Error("Seed Return evidence lacks Engine transition provenance");
      }
      const authoritative = await confirmJourneyTransition(
        state.engineNodeId || state.value,
        state.engineTransitionId
      );
      if (
        !authoritative
        || authoritative.transitionId !== state.engineTransitionId
        || JSON.stringify(authoritative.sourceEventIds)
          !== JSON.stringify(state.engineSourceEventIds)
      ) {
        throw new Error("Seed Return Engine provenance could not be confirmed");
      }
    }
    reading.textContent = `Unvalidated session evidence from ${state.origin}: ${state.value}. ${state.detail} Awaiting confirmation.`;
    const response = await fetch("/api/return-hub/commit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({
        submissionId: state.submissionId,
        engineTransitionId: state.engineTransitionId,
        engineSourceEventIds: state.engineSourceEventIds
      })
    });
    if (!response.ok) {
      throw new Error(`Return Hub commit unavailable (${response.status})`);
    }
    const payload = await response.json();
    if (payload?.state?.submissionId !== state.submissionId
      || payload.state.status !== "awaiting_validation") {
      throw new Error("Return Hub commit did not confirm this session's evidence");
    }
    reading.textContent = "A receipt was recorded for this session. Its signal details remain unvalidated.";
    field?.setAttribute("data-receipt-confirmed", "true");
    showContinuation(state.origin);
    return;
  }

  const response = await fetch("/api/return-hub/state", {
    credentials: "same-origin",
    cache: "no-store"
  });
  if (!response.ok) {
    throw new Error(`Return Hub state unavailable (${response.status})`);
  }
  const payload = await response.json();
  if (!payload?.state) {
    reading.textContent = "No return evidence is recorded for this session. New signals remain pending until confirmed.";
    return;
  }
  if (!UUID_PATTERN.test(payload.state.submissionId || "")
    || payload.state.status !== "awaiting_validation") {
    throw new Error("Return Hub returned an unsupported state");
  }
  reading.textContent = "A return receipt is recorded for this session. Its detail is unavailable in this tab, and it remains awaiting validation.";
  field?.setAttribute("data-receipt-confirmed", "true");
}

export const returnHubReady = initializeReturnHub().catch((error) => {
  console.error("Threshold Return Hub could not confirm session state.", error);
  hideContinuation();
  if (reading) {
    const state = readReturnState();
    reading.textContent = state
      ? `Unvalidated session evidence from ${state.origin}: ${state.value}. ${state.detail} D1 confirmation failed; no return state was advanced.`
      : "Return state could not be confirmed. No continuation is available.";
  }
});
