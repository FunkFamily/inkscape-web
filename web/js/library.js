/* Shared document library for the Docker stack. The editor still works without it. */
(function (global) {
  const TOKEN_KEY = "inkscape-web-library-token";

  function tokenInput() {
    return document.getElementById("library-token");
  }

  function currentToken() {
    const typed = tokenInput() && tokenInput().value.trim();
    if (typed) return typed;
    try {
      return sessionStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function rememberToken(value) {
    try {
      if (value) sessionStorage.setItem(TOKEN_KEY, value);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* sessionStorage may be blocked */
    }
  }

  async function api(path, options) {
    const token = currentToken();
    const headers = Object.assign({}, (options && options.headers) || {});
    if (token) headers.Authorization = "Bearer " + token;
    const res = await fetch(path, Object.assign({}, options, { headers }));
    return res;
  }

  async function listDocuments() {
    const res = await api("/api/documents");
    if (res.status === 404) throw new Error("Shared drawings need the Docker stack.");
    if (res.status === 401) throw new Error("Enter the MCP token to open shared drawings.");
    if (!res.ok) throw new Error("Could not list shared drawings.");
    const body = await res.json();
    return body.documents || [];
  }

  async function loadDocument(name) {
    const res = await api("/api/documents/" + encodeURIComponent(name));
    if (!res.ok) throw new Error("Could not open " + name + ".");
    return res.text();
  }

  async function saveDocument(name, svg) {
    const res = await api("/api/documents/" + encodeURIComponent(name), {
      method: "PUT",
      headers: { "Content-Type": "image/svg+xml" },
      body: svg,
    });
    if (!res.ok) throw new Error("Could not save " + name + ".");
  }

  function renderList(names, onOpen) {
    const list = document.getElementById("library-list");
    list.innerHTML = "";
    names.forEach((name) => {
      const item = document.createElement("li");
      item.textContent = name;
      item.tabIndex = 0;
      item.addEventListener("click", () => onOpen(name));
      item.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter") onOpen(name);
      });
      list.appendChild(item);
    });
  }

  global.InkLibrary = {
    currentToken,
    rememberToken,
    listDocuments,
    loadDocument,
    saveDocument,
    renderList,
    TOKEN_KEY,
  };
})(window);
