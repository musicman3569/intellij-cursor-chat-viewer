(function () {
  const input = document.getElementById("search");
  const countEl = document.getElementById("search-count");
  if (!input) return;

  const rows = Array.from(document.querySelectorAll("tr.chat-row"));
  const workspaces = Array.from(document.querySelectorAll("details.workspace"));

  function applyFilter(query) {
    const q = query.trim().toLowerCase();
    let visibleTotal = 0;

    for (const ws of workspaces) {
      const wsRows = Array.from(ws.querySelectorAll("tr.chat-row"));
      let visibleInWs = 0;
      for (const row of wsRows) {
        const hay = row.getAttribute("data-search") || "";
        const matches = q === "" || hay.includes(q);
        row.classList.toggle("hidden", !matches);
        if (matches) visibleInWs += 1;
      }
      ws.style.display = visibleInWs === 0 && q !== "" ? "none" : "";
      if (q !== "") ws.open = visibleInWs > 0;
      visibleTotal += visibleInWs;
    }

    if (countEl) {
      countEl.textContent = q
        ? `${visibleTotal} of ${rows.length}`
        : `${rows.length} total`;
    }
  }

  input.addEventListener("input", (e) => applyFilter(e.target.value));
  applyFilter("");
})();
