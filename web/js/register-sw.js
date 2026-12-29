/* SPDX-License-Identifier: GPL-3.0-or-later */
(function () {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* Offline install is optional. The editor still runs without it. */
    });
  });
})();
