// 余额面板：读取当前设置里的 API Key，直接查询 OpenRouter / DeepSeek 的余额。
(function () {
  "use strict";

  const SETTINGS_KEY = "mirror.settings.v1";

  function settings() {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    } catch (e) {
      return {};
    }
  }

  function provider(base) {
    const b = String(base || "").toLowerCase();
    if (b.includes("openrouter")) return "openrouter";
    if (b.includes("deepseek")) return "deepseek";
    return "custom";
  }

  function trimSlash(url) {
    return String(url || "").replace(/\/+$/, "");
  }

  async function getJSON(url, key) {
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + key, Accept: "application/json" },
    });
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && data.error && (data.error.message || data.error)) || text.slice(0, 120);
      throw new Error("HTTP " + res.status + "：" + msg);
    }
    if (!data) throw new Error("返回不是 JSON");
    return data;
  }

  async function loadBalance() {
    const s = settings();
    if (!s.apiKey) throw new Error("还没填 API Key，先点右上角齿轮填上");
    if (!s.apiBase) throw new Error("还没填 API 地址");
    const base = trimSlash(s.apiBase);
    const kind = provider(base);

    if (kind === "deepseek") {
      const data = await getJSON(base + "/user/balance", s.apiKey);
      const infos = data.balance_infos || [];
      const rows = [];
      infos.forEach((info) => {
        const cur = info.currency || "";
        rows.push(["余额", (info.total_balance || "-") + " " + cur]);
        if (info.granted_balance) rows.push(["赠送余额", info.granted_balance + " " + cur]);
        if (info.topped_up_balance) rows.push(["充值余额", info.topped_up_balance + " " + cur]);
      });
      if (!rows.length) rows.push(["余额", "没有返回数据"]);
      return { title: "DeepSeek", rows: rows };
    }

    const credits = await getJSON(base + "/credits", s.apiKey);
    const d = (credits && credits.data) || {};
    const total = Number(d.total_credits || 0);
    const used = Number(d.total_usage || 0);
    const rows = [
      ["余额", "$" + (total - used).toFixed(2)],
      ["总充值", "$" + total.toFixed(2)],
      ["已用", "$" + used.toFixed(2)],
    ];
    return { title: kind === "openrouter" ? "OpenRouter" : "API", rows: rows };
  }

  function injectStyle() {
    if (document.getElementById("balance-style")) return;
    const style = document.createElement("style");
    style.id = "balance-style";
    style.textContent = `
      .balance-overlay{position:fixed;inset:0;background:rgba(20,18,14,.55);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px}
      .balance-card{width:min(400px,100%);background:#fbf8f1;color:#241f18;border-radius:18px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:inherit}
      .balance-card h3{margin:0 0 4px;font-size:18px}
      .balance-sub{font-size:12px;color:#8a7f6d;margin-bottom:14px}
      .balance-rows{display:grid;gap:10px}
      .balance-row{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px dashed rgba(36,31,24,.15);padding-bottom:8px}
      .balance-row span:first-child{font-size:13px;color:#6f6553}
      .balance-row span:last-child{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:16px}
      .balance-actions{display:flex;gap:10px;margin-top:18px}
      .balance-actions button{flex:1;border:1px solid rgba(36,31,24,.2);background:#fff;border-radius:10px;padding:10px;font-size:14px;cursor:pointer}
      .balance-actions button.primary{background:#b4472d;color:#fff;border-color:#b4472d}
      .balance-error{color:#b4472d;font-size:13px;line-height:1.5}
      .balance-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid rgba(36,31,24,.18);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font-size:12px;cursor:pointer}
    `;
    document.head.appendChild(style);
  }

  function openPanel() {
    injectStyle();
    const overlay = document.createElement("div");
    overlay.className = "balance-overlay";
    overlay.innerHTML = `
      <div class="balance-card">
        <h3>API 余额</h3>
        <div class="balance-sub">正在读取…</div>
        <div class="balance-rows"></div>
        <div class="balance-actions">
          <button class="primary" type="button">刷新</button>
          <button type="button">关闭</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const sub = overlay.querySelector(".balance-sub");
    const rows = overlay.querySelector(".balance-rows");
    const [refreshBtn, closeBtn] = overlay.querySelectorAll("button");

    function close() {
      overlay.remove();
    }
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });

    async function refresh() {
      sub.textContent = "正在读取…";
      rows.innerHTML = "";
      refreshBtn.disabled = true;
      try {
        const data = await loadBalance();
        const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
        sub.textContent = data.title + " · 更新于 " + time;
        rows.innerHTML = data.rows
          .map(
            (row) =>
              `<div class="balance-row"><span>${row[0]}</span><span>${String(row[1]).replace(/</g, "&lt;")}</span></div>`
          )
          .join("");
      } catch (err) {
        sub.textContent = "读取失败";
        rows.innerHTML = `<div class="balance-error">${String(err.message || err).replace(/</g, "&lt;")}</div>`;
      } finally {
        refreshBtn.disabled = false;
      }
    }

    refreshBtn.addEventListener("click", refresh);
    refresh();
  }

  function install() {
    const right = document.querySelector(".header-right");
    if (!right || document.getElementById("balanceBtn")) return;
    const btn = document.createElement("button");
    btn.className = "balance-btn";
    btn.id = "balanceBtn";
    btn.type = "button";
    btn.textContent = "余额";
    btn.addEventListener("click", openPanel);
    const settingsBtn = document.getElementById("settingsBtn");
    if (settingsBtn && settingsBtn.parentNode === right) {
      right.insertBefore(btn, settingsBtn);
    } else {
      right.appendChild(btn);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install);
  } else {
    install();
  }
})();
