export const RETURN_STATE_STORAGE_KEY = "threshold-return-state";

export function seedReturnEvidence(before, after, {
  submissionId,
  updatedAt = Date.now()
} = {}) {
  const chamber = before?.seed?.chamber;
  if (
    typeof chamber !== "string"
    || !chamber
    || after?.seed !== null
    || !Array.isArray(after?.returnedSeeds)
    || !after.returnedSeeds.includes(chamber)
    || typeof submissionId !== "string"
    || !submissionId
  ) {
    return null;
  }
  return {
    origin: "Seed Return",
    value: chamber,
    detail: "A Seed reached the Hub with its acquisition and return lineage intact. Its contribution remains awaiting validation.",
    submissionId,
    updatedAt,
    ...(typeof before.seed.engineNodeId === "string"
      ? { engineNodeId: before.seed.engineNodeId }
      : {}),
    ...(typeof before.seed.transitionId === "string"
      ? { engineTransitionId: before.seed.transitionId }
      : {}),
    ...(Array.isArray(before.seed.sourceEventIds)
      ? { engineSourceEventIds: [...before.seed.sourceEventIds] }
      : {})
  };
}

export function bridgeSeedReturnEvidence(before, after, {
  storage = sessionStorage,
  createSubmissionId = () => crypto.randomUUID(),
  now = () => Date.now()
} = {}) {
  const evidence = seedReturnEvidence(before, after, {
    submissionId: createSubmissionId(),
    updatedAt: now()
  });
  if (!evidence) return null;
  try {
    storage.setItem(RETURN_STATE_STORAGE_KEY, JSON.stringify(evidence));
    return evidence;
  } catch (error) {
    console.warn("Seed return could not be handed to the Return Hub receipt channel.", error);
    return null;
  }
}
