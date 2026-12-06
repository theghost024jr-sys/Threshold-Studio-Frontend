const earth = document.querySelector("[data-seed-earth]");
const message = document.querySelector("[data-seed-message]");
const tend = document.querySelector("[data-seed-tend]");
const reset = document.querySelector("[data-seed-reset]");
const stages = [
  "A seed rests below the surface.",
  "A little water finds the seed.",
  "A root begins to reach.",
  "A first green reaches into the light."
];
let stage = 0;

function render() {
  earth.dataset.stage = String(stage);
  message.textContent = stages[stage];
  tend.hidden = stage === stages.length - 1;
  reset.hidden = stage !== stages.length - 1;
}

tend.addEventListener("click", () => {
  stage = Math.min(stage + 1, stages.length - 1);
  render();
  if (tend.hidden) reset.focus();
});

reset.addEventListener("click", () => {
  stage = 0;
  render();
  tend.focus();
});
