const field = document.querySelector("[data-return-field]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (field && !reducedMotion.matches) {
  field.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const bounds = field.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;
    field.style.setProperty("--field-x", `${Math.max(0, Math.min(100, x))}%`);
    field.style.setProperty("--field-y", `${Math.max(0, Math.min(100, y))}%`);
  }, { passive: true });

  field.addEventListener("pointerleave", () => {
    field.style.removeProperty("--field-x");
    field.style.removeProperty("--field-y");
  });
}
