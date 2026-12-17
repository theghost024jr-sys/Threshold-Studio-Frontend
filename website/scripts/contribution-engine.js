import { createEngineInterface, resolveEngineEndpoint } from "./engine-interface.js";

export async function confirmContributionEngine(stage, root = document.body) {
  const engine = createEngineInterface({
    endpoint: resolveEngineEndpoint(root?.dataset?.engineEndpoint),
    root,
  });
  const response = await engine.activateNode(
    stage.topologyId,
    new Set([stage.topologyId])
  );
  if (response.type !== "accepted" || response.responded !== true) return null;
  const snapshot = await engine.tick();
  const node = snapshot?.nodes?.[stage.topologyId];
  const transition = node?.transition;
  if (
    !transition
    || !transition.transitionId
    || !Array.isArray(transition.sourceEventIds)
    || transition.sourceEventIds.length === 0
  ) {
    return null;
  }
  return { ...transition, nodeId: stage.topologyId };
}
