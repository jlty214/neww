// 存档：把生成结果留在手机本地（IndexedDB），可以查看、删除。
(function () {
  "use strict";

  const KEY = "mirror.archive.v1";
  const MAX_ITEMS = 200;
  const TYPE_LABEL = { analyze: "人物手记", body: "身形手记", erotic: "黄文" };

  function readAll() {
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function writeAll(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function makeThumb(file) {
    return new Promise((resolve) => {
      if (!file || typeof document === "undefined" || typeof Image === "undefined") return resolve("");
      let url = "";
      try {
        url = URL.createObjectURL(file);
      } catch (e) {
        return resolve("");
      }
      const img = new Image();
      img.onload = () => {
        try {
          const max = 520;
          const scale = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        } catch (e) {
          resolve("");
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve("");
      };
      img.src = url;
    });
  }

  function put(entry) {
    let list = readAll();
    list.unshift(entry);
    list = list.slice(0, MAX_ITEMS);
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        writeAll(list);
        return;
      } catch (e) {
        // 空间不够：先去掉最老条目的照片，再删最老的条目
        let cleared = false;
        for (let i = list.length - 1; i >= 1; i--) {
          if (list[i].photo) {
            list[i].photo = "";
            cleared = true;
            break;
          }
        }
        if (!cleared) {
          if (list.length > 20) {
            list = list.slice(0, Math.max(20, Math.floor(list.length * 0.7)));
          } else {
            console.warn("存档空间不足", e);
            return;
          }
        }
      }
    }
  }

  function remove(id) {
    try {
      writeAll(readAll().filter((x) => x.id !== id));
    } catch (e) {
      console.warn("删除失败", e);
    }
    return Promise.resolve();
  }

  function clearAll() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {
      console.warn("清空失败", e);
    }
    return Promise.resolve();
  }

  function listAll() {
    return Promise.resolve(readAll());
  }

  function clean(result) {
    const copy = JSON.parse(JSON.stringify(result));
    delete copy.raw_text;
    return copy;
  }

  async function saveAnalyze(result, file) {
    if (!result) return;
    const photo = await makeThumb(file);
    put({
      id: uid(),
      type: "analyze",
      createdAt: Date.now(),
      title: result.title || "人物视觉手记",
      summary: result.summary || "",
      narrative: result.narrative || "",
      people: result.people || [],
      tags: result.tags || [],
      scene: result.scene || "",
      notes: result.notes || "",
      mode: result.focus || "balanced",
      photo: photo || "",
    });
  }

  async function saveBody(result, file) {
    if (!result || !result.sections || !result.sections.length) return;
    const photo = await makeThumb(file);
    put({
      id: uid(),
      type: result.mode === "erotic" ? "erotic" : "body",
      createdAt: Date.now(),
      title: result.title || "身形手记",
      summary: result.summary || "",
      sections: result.sections,
      chars: result.chars || 0,
      mode: result.mode || "editorial",
      plot: result.plot || "",
      photo: photo || "",
    });
  }

  function esc(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmt(ts) {
    try {
      return new Date(ts).toLocaleString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (e) {
      return "";
    }
  }

  function injectStyle() {
    if (document.getElementById("archive-style")) return;
    const style = document.createElement("style");
    style.id = "archive-style";
    style.textContent = `
      .arc-overlay{position:fixed;inset:0;background:rgba(20,18,14,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:9999;display:flex;align-items:flex-end;justify-content:center}
      .arc-card{width:min(720px,100%);height:min(88dvh,760px);background:#fbf8f1;color:#241f18;border-radius:18px 18px 0 0;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 -20px 50px rgba(0,0,0,.3)}
      .arc-head{display:flex;align-items:center;gap:10px;padding:16px 16px 10px;border-bottom:1px solid rgba(36,31,24,.12)}
      .arc-head h3{margin:0;font-size:17px;flex:1}
      .arc-head button{border:1px solid rgba(36,31,24,.18);background:#fff;border-radius:999px;padding:7px 12px;font-size:12px;cursor:pointer}
      .arc-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px 12px 18px}
      .arc-empty{padding:40px 12px;text-align:center;color:#8a7f6d;font-size:13px;line-height:1.8}
      .arc-item{display:flex;align-items:center;gap:10px;padding:12px 10px;border-radius:12px;border:1px solid rgba(36,31,24,.08);margin-bottom:8px;background:#fff}
      .arc-item:active{background:#f6f1e6}
      .arc-main{flex:1;min-width:0}
      .arc-title{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .arc-meta{font-size:11px;color:#8a7f6d;margin-top:3px;display:flex;gap:8px}
      .arc-badge{display:inline-block;padding:1px 6px;border-radius:6px;background:rgba(180,71,45,.1);color:#b4472d;font-size:10px}
      .arc-del{border:0;background:transparent;color:#b4472d;font-size:12px;padding:8px;cursor:pointer}
      .arc-view{padding:16px;overflow:auto;flex:1;-webkit-overflow-scrolling:touch}
      .arc-view h2{font-size:20px;margin:0 0 6px}
      .arc-view .arc-sub{font-size:12px;color:#8a7f6d;margin-bottom:14px}
      .arc-text{font-size:15px;line-height:1.9;white-space:pre-wrap;word-break:break-word}
      .arc-sec{margin-top:14px}
      .arc-kv{display:flex;gap:10px;font-size:13px;line-height:1.75;padding:2px 0}
      .arc-kv>span:first-child{color:#8a7f6d;flex:0 0 58px}
      .arc-chips{display:flex;flex-wrap:wrap;gap:6px}
      .arc-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:#f1e9da;font-size:11px;color:#4a4237}
      .arc-chip i{width:10px;height:10px;border-radius:3px;display:inline-block;border:1px solid rgba(0,0,0,.15)}
      .arc-sec h4{font-size:13px;letter-spacing:.08em;color:#6f6553;margin:0 0 6px;text-transform:uppercase}
      .arc-actions{display:flex;gap:8px;padding:12px 16px calc(14px + env(safe-area-inset-bottom));border-top:1px solid rgba(36,31,24,.12);background:#fbf8f1}
      .arc-actions button{flex:1;min-height:44px;border-radius:10px;border:1px solid rgba(36,31,24,.18);background:#fff;font-size:14px;cursor:pointer}
      .arc-actions button.primary{background:#b4472d;color:#fff;border-color:#b4472d}
      .arc-actions button.danger{color:#b4472d;border-color:rgba(180,71,45,.35)}
      .arc-thumb{width:48px;height:60px;object-fit:cover;border-radius:8px;flex-shrink:0;background:#efe7d8}
      .arc-thumb-empty{display:flex;align-items:center;justify-content:center;font-size:10px;color:#9a8f7c}
      .arc-photo{width:100%;max-height:46vh;object-fit:contain;border-radius:12px;background:#f2ece0;margin-bottom:12px;display:block}
    `;
    document.head.appendChild(style);
  }

  function closeOverlay(overlay) {
    overlay.remove();
  }

  function detailView(entry, overlay, rerender) {
    const body = overlay.querySelector(".arc-body");
    const isBody = entry.type !== "analyze";
    let html = `<div class="arc-view">${entry.photo ? `<img class="arc-photo" src="${esc(entry.photo)}" alt="">` : ""}<h2>${esc(entry.title)}</h2>`;
    html += `<div class="arc-sub">${TYPE_LABEL[entry.type] || "存档"} · ${fmt(entry.createdAt)}`;
    if (entry.chars) html += ` · ${entry.chars} 字`;
    html += `</div>`;
    if (entry.summary) html += `<p class="arc-text">${esc(entry.summary)}</p>`;

    if (!isBody && entry.people && entry.people.length) {
      entry.people.forEach((person, idx) => {
        html += `<div class="arc-sec"><h4>外貌速写 · ${esc(person.label || "人物 " + (idx + 1))}</h4>`;
        const ap = person.appearance || {};
        [["脸型", ap.face], ["发型", ap.hair], ["神态", ap.expression], ["体态", ap.build], ["姿态", ap.pose], ["身体细节", ap.chest_legs]].forEach((kv) => {
          if (kv[1] && kv[1] !== "无法判断") html += `<div class="arc-kv"><span>${kv[0]}</span><span>${esc(kv[1])}</span></div>`;
        });
        html += `</div>`;
        const of = person.outfit || {};
        html += `<div class="arc-sec"><h4>衣着拆解</h4>`;
        if (of.style) html += `<div class="arc-kv"><span>风格</span><span>${esc(of.style)}</span></div>`;
        (of.items || []).forEach((it) => {
          const extra = [it.color, it.fit].filter(Boolean).map(esc).join(" · ");
          html += `<div class="arc-kv"><span>${esc(it.part || "")}</span><span>${esc(it.description || "")}${extra ? "（" + extra + "）" : ""}</span></div>`;
        });
        if (of.accessories && of.accessories.length) html += `<div class="arc-kv"><span>配饰</span><span>${of.accessories.map(esc).join("、")}</span></div>`;
        if (of.shoes) html += `<div class="arc-kv"><span>鞋履</span><span>${esc(of.shoes)}</span></div>`;
        html += `</div>`;
        if (person.palette && person.palette.length) {
          html += `<div class="arc-sec"><h4>色彩</h4><div class="arc-chips">`;
          person.palette.forEach((c) => {
            html += `<span class="arc-chip"><i style="background:${esc(c.hex || "#ccc")}"></i>${esc(c.name || "")} ${esc(c.hex || "")}</span>`;
          });
          html += `</div></div>`;
        }
        if (person.tags && person.tags.length) {
          html += `<div class="arc-sec"><h4>气质标签</h4><div class="arc-chips">${person.tags.map((tag) => `<span class="arc-chip">${esc(tag)}</span>`).join("")}</div></div>`;
        }
      });
    }
    if (isBody) {
      (entry.sections || []).forEach((sec) => {
        html += `<div class="arc-sec">`;
        if (sec.heading) html += `<h4>${esc(sec.heading)}</h4>`;
        html += `<div class="arc-text">${esc(sec.text)}</div></div>`;
      });
    } else {
      html += `<div class="arc-text" style="margin-top:12px">${esc(entry.narrative)}</div>`;
    }
    html += `</div>`;
    body.innerHTML = html;
    body.scrollTop = 0;
  }

  function openPanel() {
    injectStyle();
    const overlay = document.createElement("div");
    overlay.className = "arc-overlay";
    overlay.innerHTML = `
      <div class="arc-card">
        <div class="arc-head"><h3>存档</h3><button type="button" data-close>关闭</button></div>
        <div class="arc-body"><div class="arc-empty">正在读取…</div></div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector("[data-close]").addEventListener("click", () => closeOverlay(overlay));
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeOverlay(overlay);
    });
    renderList(overlay);
  }

  function renderList(overlay) {
    const body = overlay.querySelector(".arc-body");
    listAll()
      .then((items) => {
        if (!items.length) {
          body.innerHTML =
            '<div class="arc-empty">还没有存档。<br>生成一份人物手记或身形手记后，会自动存到这里。</div>';
          return;
        }
        body.innerHTML =
          items
            .map(
              (it) => `
          <div class="arc-item" data-id="${esc(it.id)}">
            ${it.photo ? `<img class="arc-thumb" src="${esc(it.photo)}" alt="">` : '<span class="arc-thumb arc-thumb-empty">无图</span>'}
            <div class="arc-main">
              <div class="arc-title">${esc(it.title)}</div>
              <div class="arc-meta">
                <span class="arc-badge">${TYPE_LABEL[it.type] || "存档"}</span>
                <span>${fmt(it.createdAt)}</span>
                ${it.chars ? `<span>${it.chars} 字</span>` : ""}
              </div>
            </div>
            <button class="arc-del" type="button" data-del="${esc(it.id)}">删除</button>
          </div>`
            )
            .join("") +
          '<div style="text-align:right;padding:8px 4px"><button type="button" class="arc-del" data-clear style="font-size:12px">清空全部</button></div>';

        body.querySelectorAll(".arc-item").forEach((row) => {
          row.addEventListener("click", (e) => {
            if (e.target.closest("[data-del]")) return;
            const id = row.getAttribute("data-id");
            const entry = items.find((x) => x.id === id);
            if (entry) showDetail(entry, overlay);
          });
        });

        body.querySelectorAll("[data-del]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const id = btn.getAttribute("data-del");
            if (!id) return;
            if (!confirm("删除这条存档？")) return;
            remove(id).then(() => renderList(overlay));
          });
        });

        const clear = body.querySelector("[data-clear]");
        if (clear) {
          clear.addEventListener("click", () => {
            if (!confirm("清空全部存档？无法恢复。")) return;
            clearAll().then(() => renderList(overlay));
          });
        }
      })
      .catch((err) => {
        body.innerHTML = `<div class="arc-empty">存档读取失败：${esc(err && err.message ? err.message : err)}<br>如果用了无痕模式，请关掉再试。</div>`;
      });
  }

  function showDetail(entry, overlay) {
    injectStyle();
    const detail = document.createElement("div");
    detail.className = "arc-overlay";
    detail.style.zIndex = "10001";
    detail.innerHTML = `
      <div class="arc-card">
        <div class="arc-head"><h3>${esc(entry.title)}</h3><button type="button" data-close>返回</button></div>
        <div class="arc-body"></div>
        <div class="arc-actions">
          <button type="button" class="danger" data-del>删除</button>
          <button type="button" class="primary" data-close>关闭</button>
        </div>
      </div>`;
    document.body.appendChild(detail);
    detailView(entry, detail);
    detail.querySelectorAll("[data-close]").forEach((b) =>
      b.addEventListener("click", () => {
        detail.remove();
        renderList(overlay);
      })
    );
    detail.querySelector("[data-del]").addEventListener("click", () => {
      if (!confirm("删除这条存档？")) return;
      remove(entry.id).then(() => {
        detail.remove();
        renderList(overlay);
      });
    });
    detail.addEventListener("click", (e) => {
      if (e.target === detail) {
        detail.remove();
        renderList(overlay);
      }
    });
  }

  function install() {
    const footer = document.getElementById("footerStatus");
    if (footer) footer.textContent = "v1.0.2 · mobile";
    const right = document.querySelector(".header-right");
    if (!right || document.getElementById("archiveBtn")) return;
    const btn = document.createElement("button");
    btn.className = "balance-btn";
    btn.id = "archiveBtn";
    btn.type = "button";
    btn.textContent = "存档";
    btn.addEventListener("click", openPanel);
    const settingsBtn = document.getElementById("settingsBtn");
    if (settingsBtn && settingsBtn.parentNode === right) {
      right.insertBefore(btn, settingsBtn);
    } else {
      right.appendChild(btn);
    }
  }

  window.PortraitArchive = {
    saveAnalyze: saveAnalyze,
    saveBody: saveBody,
    open: openPanel,
    list: listAll,
    remove: remove,
    clear: clearAll,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install);
  } else {
    install();
  }
})();
