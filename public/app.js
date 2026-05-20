(function () {
  // --- Search filter (only on index page) ---
  const input = document.getElementById("search");
  const countEl = document.getElementById("search-count");
  if (input) {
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
  }

  // --- Tools toggle (on every page) ---
  const checkbox = document.getElementById("include-tools");
  if (!checkbox) return;

  function setToolsParam(url, include) {
    try {
      const u = new URL(url, window.location.origin);
      if (include) u.searchParams.set("tools", "1");
      else u.searchParams.delete("tools");
      // Return path + search + hash; preserve absolute vs. relative as written.
      if (url.startsWith("http")) return u.toString();
      return u.pathname + (u.search ? u.search : "") + (u.hash ? u.hash : "");
    } catch {
      return url;
    }
  }

  function applyToolsState(include) {
    document.body.classList.toggle("tools-hidden", !include);
    document
      .querySelectorAll("a[data-export-link], a[data-chat-link]")
      .forEach((a) => {
        a.setAttribute("href", setToolsParam(a.getAttribute("href") || "", include));
      });
    const here = new URL(window.location.href);
    if (include) here.searchParams.set("tools", "1");
    else here.searchParams.delete("tools");
    const newPath =
      here.pathname + (here.search ? here.search : "") + (here.hash ? here.hash : "");
    window.history.replaceState(null, "", newPath);
  }

  checkbox.addEventListener("change", (e) => applyToolsState(e.target.checked));
})();
