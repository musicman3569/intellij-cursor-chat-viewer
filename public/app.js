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

  // --- Filter toggles (tools / reasoning) on every page ---
  const toolsBox = document.getElementById("include-tools");
  const reasoningBox = document.getElementById("include-reasoning");
  if (!toolsBox && !reasoningBox) return;

  function setQueryParam(url, name, on) {
    try {
      const u = new URL(url, window.location.origin);
      if (on) u.searchParams.set(name, "1");
      else u.searchParams.delete(name);
      if (url.startsWith("http")) return u.toString();
      return u.pathname + (u.search ? u.search : "") + (u.hash ? u.hash : "");
    } catch {
      return url;
    }
  }

  function applyState() {
    const tools = !!(toolsBox && toolsBox.checked);
    const reasoning = !!(reasoningBox && reasoningBox.checked);
    document.body.classList.toggle("tools-hidden", !tools);
    document.body.classList.toggle("reasoning-hidden", !reasoning);
    document
      .querySelectorAll("a[data-export-link], a[data-chat-link]")
      .forEach((a) => {
        let href = a.getAttribute("href") || "";
        href = setQueryParam(href, "tools", tools);
        href = setQueryParam(href, "reasoning", reasoning);
        a.setAttribute("href", href);
      });
    const here = new URL(window.location.href);
    if (tools) here.searchParams.set("tools", "1");
    else here.searchParams.delete("tools");
    if (reasoning) here.searchParams.set("reasoning", "1");
    else here.searchParams.delete("reasoning");
    const newPath =
      here.pathname + (here.search ? here.search : "") + (here.hash ? here.hash : "");
    window.history.replaceState(null, "", newPath);
  }

  if (toolsBox) toolsBox.addEventListener("change", applyState);
  if (reasoningBox) reasoningBox.addEventListener("change", applyState);
})();
