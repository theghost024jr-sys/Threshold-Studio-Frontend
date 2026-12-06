const threads = document.querySelectorAll(".loom__thread");
const reading = document.querySelector("[data-loom-reading]");

threads.forEach((thread, index) => {
  thread.addEventListener("click", () => {
    const gathered = thread.getAttribute("aria-pressed") !== "true";
    thread.setAttribute("aria-pressed", String(gathered));
    thread.setAttribute("aria-label", `${gathered ? "Release" : "Gather"} a drop on thread ${index + 1}`);

    const count = document.querySelectorAll('.loom__thread[aria-pressed="true"]').length;
    reading.textContent = count === 0 ? "No drops held yet." : `${count} ${count === 1 ? "drop" : "drops"} held in the threads.`;
  });
});
