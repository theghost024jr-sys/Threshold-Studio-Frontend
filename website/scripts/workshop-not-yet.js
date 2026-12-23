export const RELATIONSHIPS = Object.freeze({
  "-1": Object.freeze({
    key: "fragment",
    name: "Fragment",
    text: "Free of obligation, available to mean differently.",
    consequence: "Later pages are not required to inherit this message.",
    drawer: "The drawer loosens. Prior arrangements separate."
  }),
  "0": Object.freeze({
    key: "invitation",
    name: "Invitation",
    text: "Related, but not yet consequential.",
    consequence: "The next page may encounter this. It does not inherit an obligation.",
    drawer: "No turn selected yet. The hinge is listening."
  }),
  "1": Object.freeze({
    key: "promise",
    name: "Promise",
    text: "This message is now accountable to what follows.",
    consequence: "The next page must acknowledge this message—not obey or preserve it.",
    drawer: "The hinge tightens just enough to remember how it was approached."
  })
});

export function relationshipForTurn(value) {
  const normalized = String(Number(value));
  return RELATIONSHIPS[normalized] ?? RELATIONSHIPS["0"];
}

function connectInstrument(root = document) {
  const workshop = root.querySelector(".workshop");
  const turn = root.querySelector("#relationship-turn");
  if (!workshop || !turn) return;

  const name = root.querySelector("#relation-name");
  const text = root.querySelector("#relation-text");
  const consequence = root.querySelector("#relation-consequence");
  const status = root.querySelector("#turn-status");
  const drawer = root.querySelector("#drawer-memory");

  function render() {
    const relation = relationshipForTurn(turn.value);
    workshop.dataset.relation = relation.key;
    name.textContent = relation.name;
    text.textContent = relation.text;
    consequence.textContent = relation.consequence;
    drawer.textContent = relation.drawer;
    status.value = relation.name;
    status.textContent = relation.name;
  }

  turn.addEventListener("input", render);
  turn.addEventListener("change", render);
  render();
}

if (typeof document !== "undefined") {
  connectInstrument();
}
