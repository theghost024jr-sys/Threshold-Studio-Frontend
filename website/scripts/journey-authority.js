export function journeyReceiptFromEngineState(state, chamber) {
  const nodeId = state?.node?.id || state?.nodeId;
  const transition = state?.node?.transition || state?.transition;
  if (
    !state
    || nodeId !== chamber
    || (state.node && state.node.active !== true)
    || typeof transition?.transitionId !== "string"
    || !Array.isArray(transition?.sourceEventIds)
    || transition.sourceEventIds.length === 0
  ) {
    return null;
  }
  return {
    chamber,
    transitionId: transition.transitionId,
    sourceEventIds: [...transition.sourceEventIds],
    sequence: state.sequence,
    topologyVersion: state.topologyVersion,
    worldTick: state.worldstate?.tickId || null
  };
}

export async function confirmJourneyTransition(chamber, transitionId, {
  fetchImpl = fetch
} = {}) {
  const search = new URLSearchParams({ transition_id: transitionId });
  const response = await fetchImpl(
    `/api/engine/state/${encodeURIComponent(chamber)}?${search}`,
    { cache: "no-store" }
  );
  if (!response.ok) return null;
  return journeyReceiptFromEngineState(await response.json(), chamber);
}
