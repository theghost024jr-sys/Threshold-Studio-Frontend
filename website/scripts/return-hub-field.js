const field = document.querySelector("[data-return-field]");
const arrival = document.querySelector(".return-arrival");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (field && arrival) {
  let scheduled = false;

  const updateApproach = () => {
    scheduled = false;
    if (reducedMotion.matches) return;
    const distance = arrival.offsetHeight - window.innerHeight;
    const progress = distance > 0
      ? Math.max(0, Math.min(1, -arrival.getBoundingClientRect().top / distance))
      : 1;
    arrival.style.setProperty("--travel", progress);
  };

  const scheduleApproach = () => {
    if (!scheduled && !reducedMotion.matches) {
      scheduled = true;
      window.requestAnimationFrame(updateApproach);
    }
  };

  const configureMotion = () => {
    if (reducedMotion.matches) {
      arrival.removeAttribute("data-spatial-ready");
      arrival.style.removeProperty("--travel");
      field.style.removeProperty("--field-x");
      field.style.removeProperty("--field-y");
      return;
    }
    arrival.setAttribute("data-spatial-ready", "");
    updateApproach();
  };

  configureMotion();
  reducedMotion.addEventListener("change", configureMotion);
  window.addEventListener("scroll", scheduleApproach, { passive: true });
  window.addEventListener("resize", scheduleApproach, { passive: true });

  field.addEventListener("pointermove", (event) => {
    if (reducedMotion.matches || event.pointerType === "touch") return;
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
