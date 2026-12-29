/* Check Spelling dialog. Follows Inkscape share/ui/dialog-spellcheck.ui.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("spellcheck", `
    <p id="spell-banner"><b>Press Start</b> to check spelling</p>
    <div class="spell-row">
      <div>
        <p class="hint">Suggestions</p>
        <ul id="spell-suggestions"></ul>
      </div>
      <div class="spell-actions">
        <button type="button" id="spell-accept" title="Accept the chosen suggestion">Accept</button>
        <button type="button" id="spell-ignore-once" title="Ignore this word only once">Ignore once</button>
        <button type="button" id="spell-ignore" title="Ignore this word in this session">Ignore</button>
        <button type="button" id="spell-add" title="Add this word to the chosen dictionary">Add</button>
      </div>
    </div>
    <label>Language
      <select id="spell-lang"><option value="en">English</option></select>
    </label>
    <button type="button" id="spell-prefs" title="Preferences">Preferences</button>
    <div class="layer-actions">
      <button type="button" id="spell-stop" title="Stop the check">Stop</button>
      <button type="button" id="spell-start" title="Start the check">Start</button>
    </div>
  `);

  D.ready(() => {
    let words = new Set();
    let user = new Set(JSON.parse(localStorage.getItem("inkscape-web-spell-user") || "[]"));
    let session = new Set();
    let queue = [];
    let current = null;
    let running = false;

    const wordsReady = D.loadText("share/en-words.txt").then((text) => {
      words = new Set(text.split(/\n/).map((w) => w.trim().toLowerCase()).filter(Boolean));
    });

    function known(word) {
      const w = word.toLowerCase();
      return words.has(w) || user.has(w) || session.has(w);
    }

    function suggestions(word) {
      const w = word.toLowerCase();
      const out = [];
      words.forEach((cand) => {
        if (out.length >= 12) return;
        if (Math.abs(cand.length - w.length) > 2) return;
        let diff = 0;
        const n = Math.max(cand.length, w.length);
        for (let i = 0; i < n; i++) if (cand[i] !== w[i]) diff++;
        if (diff <= 2) out.push(cand);
      });
      return out;
    }

    function collect() {
      const hits = [];
      const objs = D.selectedObjects().length ? D.selectedObjects() : [];
      const source = objs.length ? objs : [];
      const walk = (list) => {
        list.forEach((obj) => {
          if (obj.type === "text" && obj.text) {
            String(obj.text).split(/[^A-Za-z']+/).filter(Boolean).forEach((word) => {
              hits.push({ id: obj.id, word, text: obj.text });
            });
          }
          if (obj.children) walk(obj.children);
        });
      };
      if (source.length) walk(source);
      else {
        (D.editor().scene.layers || []).forEach((layer) => walk(layer.children || []));
      }
      return hits.filter((h) => !known(h.word));
    }

    function showCurrent() {
      const banner = document.getElementById("spell-banner");
      const list = document.getElementById("spell-suggestions");
      list.replaceChildren();
      if (!current) {
        banner.innerHTML = "<b>Finished</b>, nothing suspicious found";
        return;
      }
      banner.innerHTML = "Not in dictionary: <b>" + current.word + "</b>";
      suggestions(current.word).forEach((s) => {
        const li = document.createElement("li");
        li.textContent = s;
        li.onclick = () => {
          list.querySelectorAll("li").forEach((n) => n.classList.remove("current"));
          li.classList.add("current");
        };
        list.appendChild(li);
      });
    }

    async function next() {
      current = queue.shift() || null;
      showCurrent();
      if (current) {
        await InkEngine.call("select", current.id, 0);
        await D.editor().syncFromEngine();
      }
    }

    document.getElementById("spell-start").onclick = async () => {
      running = true;
      document.getElementById("spell-banner").innerHTML = "<i>Checking...</i>";
      await wordsReady;
      queue = collect();
      await next();
    };
    document.getElementById("spell-stop").onclick = () => {
      running = false;
      queue = [];
      current = null;
      document.getElementById("spell-banner").innerHTML = "<b>Press Start</b> to check spelling";
    };
    document.getElementById("spell-accept").onclick = async () => {
      if (!current) return;
      let chosen = document.querySelector("#spell-suggestions li.current");
      if (!chosen) chosen = document.querySelector("#spell-suggestions li");
      if (!chosen) return;
      const obj = D.editor().scene.byId.get(current.id);
      if (obj && obj.text) {
        await InkEngine.call("select", current.id, 0);
        await InkEngine.call("setText", obj.text.replace(current.word, chosen.textContent));
        await D.editor().syncFromEngine();
      }
      await next();
    };
    document.getElementById("spell-ignore-once").onclick = () => next();
    document.getElementById("spell-ignore").onclick = () => {
      if (current) session.add(current.word.toLowerCase());
      next();
    };
    document.getElementById("spell-add").onclick = () => {
      if (!current) return;
      user.add(current.word.toLowerCase());
      localStorage.setItem("inkscape-web-spell-user", JSON.stringify(Array.from(user)));
      next();
    };
    document.getElementById("spell-prefs").onclick = () => {
      const btn = document.querySelector('.dialog-strip [data-dialog="prefs"]');
      if (btn) btn.click();
    };
  });
})();
