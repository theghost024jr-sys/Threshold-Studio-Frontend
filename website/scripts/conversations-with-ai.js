// Reading modes for the Conversations With AI archive.
// Presentation only: the full document is always in the markup, and without
// JavaScript both registers remain visible.
(() => {
  const buttons = document.querySelectorAll("[data-archive-mode]");

  if (document.querySelector(".cwa-discovery")) {
    const redirectLegacyStory = () => {
      if (location.hash === "#kaelen-story" || location.hash === "#kaelen-receipts") {
        location.replace(`/naming-of-kaelen.html${location.hash}`);
      }
    };
    redirectLegacyStory();
    window.addEventListener("hashchange", redirectLegacyStory);
  }

  const setMode = (mode) => {
    document.body.dataset.archiveView = mode;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.archiveMode === mode));
    }
  };

  for (const button of buttons) {
    button.addEventListener("click", () => setMode(button.dataset.archiveMode));
  }

  for (const link of document.querySelectorAll('a[href="#kaelen-story"], a[href="#kaelen-receipts"]')) {
    link.addEventListener("click", () => {
      const target = link.getAttribute("href") === "#kaelen-story" ? "story" : "receipts";
      if (document.body.dataset.archiveView !== "both" && document.body.dataset.archiveView !== target) {
        setMode("both");
      }
    });
  }

  const discovery = document.querySelector(".cwa-discovery");
  const search = document.querySelector("#cwa-search");
  const filters = document.querySelectorAll("[data-archive-filter]");
  const cards = document.querySelectorAll("[data-archive-card]");
  const empty = document.querySelector(".cwa-empty");
  if (!discovery || !search || !filters.length || !cards.length || !empty) return;

  let category = "all";
  const updateCards = () => {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    for (const card of cards) {
      const matchesCategory = category === "all" || card.dataset.category === category;
      const matchesSearch = card.textContent.toLowerCase().includes(query);
      card.hidden = !matchesCategory || !matchesSearch;
      if (!card.hidden) visible += 1;
    }
    empty.hidden = visible > 0;
  };
  for (const filter of filters) {
    filter.addEventListener("click", () => {
      category = filter.dataset.archiveFilter;
      for (const button of filters) {
        button.setAttribute("aria-pressed", String(button === filter));
      }
      updateCards();
    });
  }
  search.addEventListener("input", updateCards);
  discovery.hidden = false;
})();
