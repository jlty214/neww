/* 镜相 · PORTRAIT NOTES — front-end */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const SETTINGS_KEY = "mirror.settings.v1";
  const ISSUE_KEY = "mirror.issue.v1";

  const PRESETS = {
    qwen: { base: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-vl-max-latest" },
    openai: { base: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
    zhipu: { base: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4.5v" },
    custom: { base: "", model: "" },
  };

  const state = {
    file: null,
    objectUrl: null,
    analyzing: false,
    focus: "balanced",
    result: null,
    body: null,
    bodyBusy: false,
    pendingAdult: "intimate",
    activePerson: 0,
    status: null,
    settings: loadSettings(),
    progressTimer: null,
    loadingTimer: null,
    loadingStarted: 0,
    statusTimer: null,
  };

  // ---------------------------------------------------------------- utils
  function escapeHTML(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function safeHex(value) {
    return /^#[0-9A-Fa-f]{6}$/.test(String(value || "")) ? String(value).toUpperCase() : "";
  }

  function toast(message, duration = 2600) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.classList.remove("show"), duration);
  }

  function loadSettings() {
    const fallback = {
      engine: "local",
      apiBase: "",
      apiModel: "",
      apiKey: "",
      preset: "qwen",
    };
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      return { ...fallback, ...saved };
    } catch {
      return fallback;
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  }

  function formatBytes(bytes) {
    if (!bytes) return "";
    return bytes > 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
      : `${Math.round(bytes / 1024)} KB`;
  }

  function fileExtension(name) {
    return (name.split(".").pop() || "").toLowerCase();
  }

  function isImageFile(file) {
    if (!file) return false;
    if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) return true;
    return ["jpg", "jpeg", "png", "webp"].includes(fileExtension(file.name || ""));
  }

  // ---------------------------------------------------------------- status
  async function refreshStatus() {
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.status = await res.json();
    } catch (err) {
      state.status = null;
    }
    applyServerConfig();
    renderEngineStatus();
    clearTimeout(state.statusTimer);
    if (state.status?.local?.loading) {
      state.statusTimer = setTimeout(refreshStatus, 2500);
    } else if (!state.status?.local?.loaded) {
      state.statusTimer = setTimeout(refreshStatus, 8000);
    }
  }

  // 服务端 config.json 指定 engine=api 时，前端自动切过去（key 留在服务端）
  function applyServerConfig() {
    const cfg = state.status?.config;
    if (!cfg || cfg.engine !== "api" || state._serverConfigApplied) return;
    state._serverConfigApplied = true;
    state.settings.engine = "api";
    if (cfg.api_base) state.settings.apiBase = cfg.api_base;
    if (cfg.api_model) state.settings.apiModel = cfg.api_model;
  }

  function renderEngineStatus() {
    const pill = $("#enginePill");
    const text = $("#engineText");
    const footer = $("#footerStatus");
    const local = state.status?.local;
    const useApi = state.settings.engine === "api";

    pill.classList.remove("ready", "loading", "error");
    if (useApi) {
      const configured = Boolean(state.settings.apiBase && state.settings.apiModel);
      pill.classList.add(configured ? "ready" : "error");
      text.textContent = configured ? "在线 API · 已配置" : "在线 API · 待配置";
    } else if (state.status === null) {
      pill.classList.add("loading");
      text.textContent = "正在检查本地模型";
    } else if (local?.loading) {
      pill.classList.add("loading");
      text.textContent = "本地模型 · 唤醒中";
    } else if (local?.loaded) {
      pill.classList.add("ready");
      text.textContent = "本地模型 · 就绪";
    } else if (local?.present) {
      pill.classList.add("ready");
      text.textContent = "本地模型 · 待唤醒";
    } else {
      pill.classList.add("error");
      text.textContent = "本地模型未就绪";
    }

    if (local?.loaded && local.device) {
      footer.textContent = `LOCAL · ${local.device} · v${state.status.version || "1.0.0"}`;
    } else if (useApi) {
      footer.textContent = `API · ${state.settings.apiModel || "未配置"} · v${state.status?.version || "1.0.0"}`;
    } else {
      footer.textContent = `LOCAL · Qwen3-VL-2B · v${state.status?.version || "1.0.0"}`;
    }
    updateLocalNote();
    updatePrivacyCopy();
  }

  function updatePrivacyCopy() {
    const useApi = state.settings.engine === "api";
    const privacyText = $("#privacyText");
    const badge = $("#imageBadge");
    if (privacyText) {
      privacyText.textContent = useApi
        ? "在线模式下，照片会发送至你配置的服务商，不会被本机保存。"
        : "照片仅在本机内存中处理，不会被保存或上传。";
    }
    if (badge) {
      badge.textContent = useApi ? "在线 API · 照片将发送至服务商" : "本地处理 · 照片不出设备";
    }
  }

  function updateLocalNote() {
    const note = $("#localNote");
    if (!note) return;
    const local = state.status?.local;
    if (state.settings.engine === "api") {
      note.innerHTML = "<b>在线模式：</b>照片会发送到你填写的 API 服务商。请确认对方的数据处理方式，并妥善保管密钥。";
      note.style.borderLeftColor = "var(--gold)";
      return;
    }
    note.style.borderLeftColor = "var(--sage)";
    if (!local?.present) {
      note.innerHTML = "<b>本地模型未安装：</b>请先运行 <code>scripts/download_model.py</code> 下载模型，或切换到在线 API。";
    } else if (local.loaded) {
      note.innerHTML = `<b>本地模式已就绪：</b>${escapeHTML(local.device || "GPU")} 正在待命。照片不会离开这台电脑。`;
    } else {
      note.innerHTML = "<b>本地模式：</b>照片在本机显卡上分析，不经过网络。首次分析需要加载约 4GB 的视觉模型，请耐心等待。";
    }
  }

  // ---------------------------------------------------------------- file
  function setFile(file) {
    if (!file) return;
    if (!isImageFile(file)) {
      toast("请上传 JPG、PNG 或 WebP 格式的图片");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast("图片超过 20MB，请压缩后再试");
      return;
    }
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.file = file;
    state.objectUrl = URL.createObjectURL(file);
    state.result = null;
    state.body = null;

    const preview = $("#preview");
    preview.src = state.objectUrl;
    preview.hidden = false;
    $("#dropzone").hidden = true;
    $("#imageOverlay").hidden = false;
    $("#scan").hidden = true;
    $("#controls").hidden = false;
    $("#fileName").textContent = `${file.name} · ${formatBytes(file.size)}`;
    $("#imageBadge").textContent = state.settings.engine === "api" ? "在线 API · 照片将发送至服务商" : "本地处理 · 照片不出设备";
    $("#imageStage").classList.remove("dragover");
    resetPanels();
    $("#emptyState").hidden = false;
    preview.onload = () => {
      $("#fileName").textContent = `${file.name} · ${preview.naturalWidth} × ${preview.naturalHeight}`;
    };
  }

  function resetPanels() {
    $("#resultState").hidden = true;
    $("#loadingState").hidden = true;
    $("#errorState").hidden = true;
    $("#emptyState").hidden = false;
    $("#scan").hidden = true;
    const block = $("#bodyBlock");
    if (block) {
      block.hidden = true;
      $("#bodyOut").hidden = true;
      $("#bodyOut").innerHTML = "";
      $("#bodyCount").textContent = "";
    }
    const plot = $("#plotPanel");
    if (plot) {
      plot.hidden = true;
      const input = $("#plotInput");
      if (input) input.value = "";
    }
    setAnalyzeButton(false);
  }

  function clearFile() {
    if (state.analyzing) return;
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = null;
    state.file = null;
    state.result = null;
    $("#preview").hidden = true;
    $("#preview").removeAttribute("src");
    $("#dropzone").hidden = false;
    $("#imageOverlay").hidden = true;
    $("#controls").hidden = true;
    $("#scan").hidden = true;
    $("#fileInput").value = "";
    $("#imageBadge").textContent = state.settings.engine === "api" ? "在线 API · 照片将发送至服务商" : "本地处理 · 照片不出设备";
    resetPanels();
  }

  function setAnalyzeButton(busy) {
    const btn = $("#analyzeBtn");
    btn.disabled = busy;
    btn.querySelector("span").textContent = busy
      ? "正在读照片…"
      : state.result
        ? "重新生成手记"
        : "生成人物手记";
  }

  // ---------------------------------------------------------------- analyze
  function selectedEngine() {
    return state.settings.engine === "api" ? "api" : "local";
  }

  async function analyze() {
    if (state.analyzing) return;
    if (!state.file) {
      toast("请先选择一张照片");
      return;
    }
    if (selectedEngine() === "api") {
      if (!state.settings.apiBase || !state.settings.apiModel) {
        toast("请先在设置中填写 API 地址和模型名称");
        openSettings();
        return;
      }
    }

    state.analyzing = true;
    setAnalyzeButton(true);
    $("#emptyState").hidden = true;
    $("#resultState").hidden = true;
    $("#errorState").hidden = true;
    $("#loadingState").hidden = false;
    $("#scan").hidden = false;
    startProgress();

    const form = new FormData();
    form.append("image", state.file, state.file.name || "portrait.jpg");
    form.append("engine", selectedEngine());
    form.append("focus", state.focus);
    if (selectedEngine() === "api") {
      form.append("api_base", state.settings.apiBase);
      form.append("api_model", state.settings.apiModel);
      form.append("api_key", state.settings.apiKey);
    }

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "X-Portrait-Client": "1" },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const err = new Error(data.error || `分析失败（HTTP ${res.status}）`);
        err.hint = data.hint || "";
        throw err;
      }
      if (data.result?._parse === "text") {
        // 不再直接报错：renderResult 会把模型原文显示出来，附带格式提醒。
        toast("模型没按 JSON 返回，已显示原始观察文本", 4200);
      }
      await finishProgress();
      state.result = data.result;
      if (window.PortraitArchive) window.PortraitArchive.saveAnalyze(data.result, state.file);
      state.activePerson = 0;
      renderResult(data.result);
      $("#loadingState").hidden = true;
      $("#errorState").hidden = true;
      $("#resultState").hidden = false;
      $("#scan").hidden = true;
      if (window.innerWidth < 1080) {
        $("#resultCol").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (err) {
      stopProgress();
      $("#loadingState").hidden = true;
      $("#scan").hidden = true;
      $("#errorState").hidden = false;
      $("#errorMessage").textContent = err.message || "分析失败，请稍后再试。";
      $("#errorHint").textContent = err.hint || "可尝试换一张更清晰、人物更完整的照片。";
    } finally {
      state.analyzing = false;
      setAnalyzeButton(false);
    }
  }

  // progress ---------------------------------------------------------
  const STAGE_COPY = [
    ["构图与人物识别", "Reading the silhouette"],
    ["衣着与配饰解析", "Decoding garments"],
    ["色彩与风格归纳", "Sampling the palette"],
    ["撰写人物手记", "Writing the portrait"],
  ];

  function startProgress() {
    stopProgress();
    $$("#stageList .load-stage").forEach((el, i) => {
      el.classList.toggle("active", i === 0);
      el.classList.remove("done");
    });
    $("#progressBar").style.width = "4%";
    $("#progressNum").textContent = "4";
    $("#progressLabel").textContent = STAGE_COPY[0][0];
    $("#loadingSub").textContent = STAGE_COPY[0][1];
    $("#loadingNote").textContent = state.settings.engine === "api"
      ? "正在请求在线视觉模型，通常需要 10–60 秒。照片会发送至你配置的服务商。"
      : (state.status?.local?.loaded
        ? "本地模型已就绪，正在逐层观察画面。"
        : "本地模型正在观察照片。首次分析约需 4–7 分钟（含模型唤醒），完整手记会写到约 2000 字。");
    state.loadingStarted = Date.now();
    clearInterval(state.loadingTimer);
    state.loadingTimer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - state.loadingStarted) / 1000);
      const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
      const ss = String(elapsed % 60).padStart(2, "0");
      const base = state.settings.engine === "api"
        ? "在线模型正在生成约 2000 字手记。"
        : "本地模型正在逐层观察画面，目标约 2000 字。";
      const tail = elapsed > 120 ? " 模型仍在生成，请不要关闭窗口。" : "";
      $("#loadingNote").textContent = `${base} 已等待 ${mm}:${ss}。${tail}`;
    }, 1000);

    const started = Date.now();
    state.progressTimer = setInterval(() => {
      const elapsed = (Date.now() - started) / 1000;
      const target = Math.min(93, 6 + Math.pow(elapsed, 0.72) * 5.2);
      const current = parseFloat($("#progressBar").style.width) || 4;
      const next = current + (target - current) * 0.12;
      setProgress(next);
    }, 700);
  }

  function setProgress(value) {
    const pct = Math.max(0, Math.min(100, value));
    $("#progressBar").style.width = `${pct}%`;
    $("#progressNum").textContent = String(Math.round(pct));
    let index = 0;
    if (pct >= 76) index = 3;
    else if (pct >= 48) index = 2;
    else if (pct >= 20) index = 1;
    if (index !== setProgress._index) {
      setProgress._index = index;
      $$("#stageList .load-stage").forEach((el, i) => {
        el.classList.toggle("done", i < index);
        el.classList.toggle("active", i === index);
      });
      $("#progressLabel").textContent = STAGE_COPY[index][0];
      $("#loadingSub").textContent = STAGE_COPY[index][1];
    }
  }

  function stopProgress() {
    clearInterval(state.progressTimer);
    clearInterval(state.loadingTimer);
    state.progressTimer = null;
    state.loadingTimer = null;
    setProgress._index = -1;
  }

  async function finishProgress() {
    clearInterval(state.progressTimer);
    clearInterval(state.loadingTimer);
    state.progressTimer = null;
    state.loadingTimer = null;
    $$("#stageList .load-stage").forEach((el) => {
      el.classList.add("done");
      el.classList.remove("active");
    });
    $("#progressBar").style.width = "100%";
    $("#progressNum").textContent = "100";
    $("#progressLabel").textContent = "手记完成";
    $("#loadingSub").textContent = "Portrait ready";
    await new Promise((resolve) => setTimeout(resolve, 520));
  }

  // ---------------------------------------------------------------- render
  function nextIssue() {
    let n = parseInt(localStorage.getItem(ISSUE_KEY) || "0", 10);
    n = Number.isFinite(n) ? n + 1 : 1;
    if (n > 999) n = 1;
    localStorage.setItem(ISSUE_KEY, String(n));
    return String(n).padStart(3, "0");
  }

  function renderClarifications(clarifications) {
    const panel = $("#clarifyPanel");
    const list = $("#clarifyList");
    const questions = Array.isArray(clarifications) ? clarifications.filter((c) => c && c.question) : [];
    if (!questions.length) {
      panel.hidden = true;
      list.innerHTML = "";
      return;
    }
    panel.hidden = false;
    $("#clarifyCount").textContent = `${questions.length} 个问题`;
    list.innerHTML = questions
      .map((c, index) => {
        const options = (c.options || []).filter(Boolean);
        return `
          <div class="clarify-item" data-cid="${escapeHTML(c.id || `q${index}`)}">
            <p class="clarify-question"><span class="qno">0${index + 1}</span>${escapeHTML(c.question)}</p>
            <div class="clarify-options">
              ${options
                .map(
                  (option) =>
                    `<label class="clarify-option"><input type="radio" name="clarify-${index}" value="${escapeHTML(option)}">${escapeHTML(option)}</label>`
                )
                .join("")}
            </div>
            ${c.visual_cue ? `<p class="clarify-cue">依据：${escapeHTML(c.visual_cue)}</p>` : ""}
            <input class="clarify-other" type="text" maxlength="60" placeholder="其他答案（可选，填写后优先使用）">
          </div>`;
      })
      .join("");
  }

  async function applyClarifications() {
    const questions = state.result?.clarifications || [];
    if (!questions.length) return;
    const answers = {};
    const items = $$("#clarifyList .clarify-item");
    questions.forEach((clarification, index) => {
      const item = items[index];
      if (!item) return;
      const other = item.querySelector(".clarify-other")?.value.trim();
      const selected = item.querySelector(`input[name="clarify-${index}"]:checked`);
      if (other) answers[clarification.id] = other;
      else if (selected) answers[clarification.id] = selected.value;
    });
    if (!Object.keys(answers).length) {
      toast("请先选择一个更接近的答案");
      return;
    }
    const button = $("#applyClarifications");
    button.disabled = true;
    button.textContent = "正在更新…";
    try {
      const res = await fetch("/api/clarify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Portrait-Client": "1" },
        body: JSON.stringify({ result: state.result, answers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "更新失败");
      state.result = data.result;
      renderResult(data.result, false);
      toast("已根据你的确认更新手记");
    } catch (err) {
      toast(err.message || "更新失败，请重试");
    } finally {
      button.disabled = false;
      button.textContent = "确认并更新手记";
    }
  }

  function renderResult(result, bumpIssue = true) {
    const people = Array.isArray(result.people) ? result.people : [];
    const primary = people[0] || null;
    const date = result.created_at ? new Date(result.created_at) : new Date();
    const dateText = Number.isNaN(date.getTime())
      ? ""
      : `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;

    if (bumpIssue) $("#issueNo").textContent = `№ ${nextIssue()}`;
    $("#resultDate").textContent = dateText;
    $("#resultTitle").textContent = result.title || "人物视觉手记";
    $("#resultSummary").textContent = result.summary || "";

    const tags = [];
    people.forEach((p) => (p.tags || []).forEach((t) => tags.push(t)));
    if (result.focus === "outfit") tags.unshift("穿搭聚焦");
    if (result.focus === "presence") tags.unshift("气质聚焦");
    const uniqueTags = [...new Set(tags)].slice(0, 7);
    $("#resultTags").innerHTML = uniqueTags
      .map((t, i) => `<span class="tag ${i === 0 ? "accent" : ""}">${escapeHTML(t)}</span>`)
      .join("");

    const tabs = $("#peopleTabs");
    if (people.length > 1) {
      tabs.hidden = false;
      tabs.innerHTML = people
        .map(
          (p, i) =>
            `<button class="person-tab ${i === 0 ? "active" : ""}" data-person="${i}" type="button"><span class="idx">0${i + 1}</span>${escapeHTML(p.label || `人物 ${i + 1}`)}</button>`
        )
        .join("");
    } else {
      tabs.hidden = true;
      tabs.innerHTML = "";
    }

    renderPerson(primary);
    renderClarifications(result.clarifications);

    if (result._parse === "text" && !people.length) {
      const raw = String(result.raw_text || result.narrative || "");
      $("#personView").innerHTML = `
        <div class="notes-block" style="margin-top:0">
          <b>格式提醒</b> · 这次模型没有按 JSON 返回，下面保留原始观察文本。可以重试一次，或换一张更清晰的照片。
        </div>
        <div class="narrative" style="margin-top:18px">${raw.split(/\n{2,}/).map((p) => `<p>${escapeHTML(p)}</p>`).join("")}</div>`;
    }

    const narrative = String(result.narrative || result.summary || "");
    const narrativeChars = Array.from(narrative.replace(/\s+/g, "")).length;
    $("#narrativeCount").textContent = narrativeChars ? `${narrativeChars} 字` : "";
    let paragraphs = narrative.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    if (paragraphs.length === 1 && paragraphs[0].length > 170) {
      const text = paragraphs[0];
      const middle = Math.floor(text.length / 2);
      const cut = text.indexOf("。", middle);
      if (cut > middle - 40 && cut < text.length - 40) {
        paragraphs = [text.slice(0, cut + 1), text.slice(cut + 1).trim()];
      }
    }
    $("#narrative").innerHTML = (paragraphs.length ? paragraphs : [narrative])
      .map((p) => `<p>${escapeHTML(p)}</p>`)
      .join("");

    const notes = String(result.notes || "").trim();
    const notesBlock = $("#notesBlock");
    if (notes && notes !== "无" && notes !== "沒有" && notes !== "none") {
      notesBlock.hidden = false;
      notesBlock.innerHTML = `<b>画面说明</b> · ${escapeHTML(notes)}`;
    } else {
      notesBlock.hidden = true;
      notesBlock.innerHTML = "";
    }

    const meta = result._meta || {};
    const bits = [];
    if (meta.engine === "local") bits.push("本地推理");
    else if (meta.engine === "api") bits.push("在线 API");
    if (meta.model) bits.push(meta.model);
    if (meta.device) bits.push(meta.device);
    if (meta.elapsed) bits.push(`${meta.elapsed}s`);
    if (result.image) bits.push(`${result.image.width} × ${result.image.height}`);
    $("#resultMeta").innerHTML = bits.map((b) => `<span>${escapeHTML(b)}</span>`).join("");
    setProgress._index = -1;

    const bodyBlock = $("#bodyBlock");
    if (bodyBlock) {
      bodyBlock.hidden = false;
      if (state.body) {
        renderBody(state.body);
      } else {
        $("#bodyOut").hidden = true;
        $("#bodyOut").innerHTML = "";
        $("#bodyCount").textContent = "";
        $("#bodyHint").textContent = "在人物手记之外，再读一遍身形比例、体态，以及衣物在身体上的落点。";
        const panel = $("#plotPanel");
        if (panel) panel.hidden = true;
      }
    }
  }

  function attrRow(label, value) {
    return `<div class="attr-row"><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value || "无法判断")}</dd></div>`;
  }

  function renderPerson(person) {
    const view = $("#personView");
    if (!person) {
      view.innerHTML = `
        <div class="error-box" style="padding-top:0">
          <div class="error-mark">∅</div>
          <h2>没有找到清晰的人物</h2>
          <p>画面里可能没有人物，或人物太小、被遮挡。换一张人物更完整、光线更清楚的照片再试。</p>
        </div>`;
      return;
    }

    const appearance = person.appearance || {};
    const outfit = person.outfit || {};
    const items = Array.isArray(outfit.items) ? outfit.items : [];
    const accessories = Array.isArray(outfit.accessories) ? outfit.accessories : [];
    const palette = Array.isArray(person.palette) ? person.palette : [];
    const conf = person.confidence || "中";
    const confClass = conf === "高" ? "" : conf === "低" ? "low" : "medium";

    const itemRows = items
      .map((item) => {
        const chips = [];
        if (item.color) chips.push(`<span class="mini-chip"><span class="swatch" style="background:${colorFromName(item.color)}"></span>${escapeHTML(item.color)}</span>`);
        if (item.fit) chips.push(`<span class="mini-chip">${escapeHTML(item.fit)}</span>`);
        return `
          <div class="outfit-row">
            <span class="part">${escapeHTML(item.part || "单品")}</span>
            <div class="desc">
              <span>${escapeHTML(item.description || "看不清细节")}</span>
              ${chips.length ? `<div class="meta">${chips.join("")}</div>` : ""}
            </div>
          </div>`;
      })
      .join("");

    const paletteHTML = palette
      .map((color) => {
        const hex = safeHex(color.hex);
        const bg = hex || colorFromName(color.name);
        return `
          <div class="color-card">
            <div class="color-chip" style="background:${bg}" title="${escapeHTML(color.name || "")} ${hex || ""}"></div>
            <div class="color-meta"><span>${escapeHTML(color.name || "未命名色")}</span><code>${hex || ""}</code></div>
          </div>`;
      })
      .join("");

    const accessoryHTML = accessories.length
      ? `<div class="sub-block"><h4>Accessories · 配饰</h4><div class="pill-list">${accessories
          .map((a) => `<span class="mini-chip">${escapeHTML(a)}</span>`)
          .join("")}</div></div>`
      : "";

    view.innerHTML = `
      <div class="person-id">
        <div>
          <h3>${escapeHTML(person.label || "画面中的人物")}</h3>
          <p class="sub">${escapeHTML(person.age_range || "年龄无法判断")} · ${escapeHTML(person.gender_presentation || "性别呈现无法判断")}</p>
        </div>
        <span class="confidence ${confClass}">识别置信度 · ${escapeHTML(conf)}</span>
      </div>
      <div class="person-grid">
        <section>
          <h4 class="panel-title"><span class="cn">外貌速写</span> Appearance</h4>
          <dl class="attr-list">
            ${attrRow("脸型", appearance.face)}
            ${attrRow("发型", appearance.hair)}
            ${attrRow("神态", appearance.expression)}
            ${attrRow("身形", appearance.build)}
            ${attrRow("胸部与腿部", appearance.chest_legs)}
            ${attrRow("姿态", appearance.pose)}
          </dl>
        </section>
        <section>
          <h4 class="panel-title"><span class="cn">衣着拆解</span> Wardrobe</h4>
          <p class="style-line">${escapeHTML(outfit.style || "风格无法判断")}</p>
          <div class="outfit-list">
            ${itemRows || `<div class="outfit-row"><span class="part">衣着</span><div class="desc">未能辨认出具体单品。</div></div>`}
          </div>
          ${accessoryHTML}
          <div class="sub-block"><h4>Footwear · 鞋履</h4><p>${escapeHTML(outfit.shoes || "看不清")}</p></div>
        </section>
      </div>
      ${paletteHTML ? `<div class="palette-block"><h4 class="panel-title"><span class="cn">色彩采样</span> Palette</h4><div class="palette">${paletteHTML}</div></div>` : ""}
    `;
  }

  const NAME_COLORS = [
    ["黑", "#262421"], ["白", "#F4F0E5"], ["米", "#D8C9B0"], ["燕麦", "#D8C9B0"], ["卡其", "#B9A17E"],
    ["棕", "#79543B"], ["咖啡", "#5A4030"], ["驼", "#B58B64"], ["红", "#B4472D"], ["酒红", "#6E2C35"],
    ["粉", "#D9A6A5"], ["橙", "#C87A3D"], ["黄", "#E2B63C"], ["绿", "#4F6B52"], ["橄榄", "#6D6B45"],
    ["蓝", "#3E5B78"], ["藏青", "#26364D"], ["牛仔", "#55718F"], ["灰", "#8D8A84"], ["银", "#BFC1BE"],
    ["金", "#B08D57"], ["紫", "#6B567E"], ["裸", "#D9BBA7"],
  ];

  function colorFromName(name) {
    const text = String(name || "");
    const found = NAME_COLORS.find(([key]) => text.includes(key));
    return found ? found[1] : "#CFC6B6";
  }

  // ---------------------------------------------------------------- body notes
  function renderBody(result) {
    const sections = Array.isArray(result.sections) ? result.sections : [];
    const count = sections.reduce(
      (n, s) => n + Array.from(String(s.text || "").replace(/\s+/g, "")).length,
      0
    );
    $("#bodyCount").textContent = count ? `${count} 字` : "";
    $("#bodyHint").textContent = result.mode === "erotic"
      ? (result.plot ? "按你的剧情生成的黄文 · 仅在本机生成。" : "黄文 · 拟声词、前中后、射精都写到了。")
      : result.mode === "intimate"
        ? "成人向版本 · 仅在本机生成，不写入日志。"
        : "身形手记 · 肩颈、腰腹、胯线与腿长的关系，都落在衣服上。";

    const html = [];
    if (result.summary) html.push(`<p class="body-summary">${escapeHTML(result.summary)}</p>`);
    html.push(
      `<div class="body-sections">${sections
        .map((section) => {
          const paragraphs = String(section.text || "")
            .split(/\n+/)
            .filter(Boolean)
            .map((p) => `<p>${escapeHTML(p)}</p>`)
            .join("");
          return `<section>${section.heading ? `<h4>${escapeHTML(section.heading)}</h4>` : ""}${paragraphs}</section>`;
        })
        .join("")}</div>`
    );
    if (result.notes) html.push(`<p class="body-notes">${escapeHTML(result.notes)}</p>`);

    const el = $("#bodyOut");
    el.innerHTML = html.join("");
    el.hidden = false;

    const panel = $("#plotPanel");
    if (panel) panel.hidden = !(result.mode === "erotic" && !result.plot);
  }

  async function generateBody(mode, plot = "") {
    if (state.bodyBusy) return;
    if (!state.result || !state.file) {
      toast("请先生成人物手记");
      return;
    }
    const adult = mode === "intimate" || mode === "erotic";
    state.bodyBusy = true;
    const btn = mode === "erotic"
      ? $("#bodyEroticBtn")
      : mode === "intimate"
        ? $("#bodyAdultBtn")
        : $("#bodyBtn");
    const original = btn.textContent;
    $("#bodyBtn").disabled = true;
    $("#bodyAdultBtn").disabled = true;
    $("#bodyEroticBtn").disabled = true;
    btn.textContent = mode === "erotic"
      ? (plot ? "正在按剧情写…" : "正在写黄文…")
      : mode === "intimate"
        ? "正在写成人向版本…"
        : "正在写身形手记…";
    $("#bodyHint").textContent = mode === "erotic"
      ? (plot ? "按你的剧情生成，目标约 10000 字，本地 2B 约需 20–30 分钟。" : "黄文目标 5000 字，本地 2B 约需 10–16 分钟。")
      : adult
        ? "成人向版本目标 5000 字，本地 2B 模型约需 10–16 分钟。"
        : "正在读取身形比例与衣物的落点……";

    const form = new FormData();
    form.append("image", state.file, state.file.name || "portrait.jpg");
    form.append("engine", selectedEngine());
    form.append("mode", mode);
    if (adult) form.append("consent", "1");
    if (plot) form.append("plot", plot);
    form.append("focus", state.focus);
    if (selectedEngine() === "api") {
      form.append("api_base", state.settings.apiBase);
      form.append("api_model", state.settings.apiModel);
      form.append("api_key", state.settings.apiKey);
    }

    try {
      const res = await fetch("/api/body", {
        method: "POST",
        headers: { "X-Portrait-Client": "1" },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const err = new Error(data.error || `生成失败（HTTP ${res.status}）`);
        err.code = data.code || "";
        throw err;
      }
      state.body = data.result;
      if (window.PortraitArchive) window.PortraitArchive.saveBody(data.result, state.file);
      renderBody(data.result);
      const panel = $("#plotPanel");
      if (panel) panel.hidden = !(data.result.mode === "erotic" && !data.result.plot);
      toast(mode === "erotic" ? (plot ? "按剧情生成的黄文好了" : "黄文已生成") : adult ? "成人向身形手记已生成" : "身形手记已生成");
    } catch (err) {
      $("#bodyHint").textContent = err.code === "consent_required"
        ? "需要先确认成人内容才能生成。"
        : "生成失败，可以再试一次。";
      toast(err.message || "身形手记生成失败");
    } finally {
      state.bodyBusy = false;
      $("#bodyBtn").disabled = false;
      $("#bodyAdultBtn").disabled = false;
      $("#bodyEroticBtn").disabled = false;
      btn.textContent = original;
    }
  }

  // ---------------------------------------------------------------- export
  function buildMarkdown(result) {
    const people = result.people || [];
    const lines = [];
    lines.push(`# 镜相 · ${result.title || "人物视觉手记"}`, "");
    if (result.summary) lines.push(`> ${result.summary}`, "");
    const date = result.created_at ? new Date(result.created_at) : new Date();
    lines.push(`*${date.toLocaleString("zh-CN")} · ${result._meta?.model || ""}*`, "");

    people.forEach((p, i) => {
      lines.push(`## ${i + 1}. ${p.label || "人物"}`, "");
      lines.push(`- 年龄感：${p.age_range || "无法判断"}`);
      lines.push(`- 性别呈现：${p.gender_presentation || "无法判断"}`);
      lines.push(`- 识别置信度：${p.confidence || "中"}`, "");
      const a = p.appearance || {};
      lines.push("### 外貌速写", "");
      [["脸型", a.face], ["发型", a.hair], ["神态", a.expression], ["身形", a.build], ["胸部与腿部", a.chest_legs], ["姿态", a.pose]]
        .forEach(([k, v]) => lines.push(`- **${k}**：${v || "无法判断"}`));
      lines.push("", "### 衣着拆解", "");
      const o = p.outfit || {};
      lines.push(`- **风格**：${o.style || "无法判断"}`);
      (o.items || []).forEach((item) => {
        lines.push(`- **${item.part || "单品"}**：${item.description || ""}${item.color ? `（${item.color}${item.fit ? ` · ${item.fit}` : ""}）` : ""}`);
      });
      if (o.accessories?.length) lines.push(`- **配饰**：${o.accessories.join("、")}`);
      if (o.shoes) lines.push(`- **鞋履**：${o.shoes}`);
      lines.push("");
      if (p.palette?.length) {
        lines.push("### 色彩采样", "");
        lines.push(p.palette.map((c) => `${c.name || "色"} ${c.hex || ""}`).join(" · "), "");
      }
      if (p.tags?.length) lines.push(`### 风格关键词`, "", p.tags.join(" · "), "");
    });

    const narrativeText = String(result.narrative || "");
    const narrativeChars = Array.from(narrativeText.replace(/\s+/g, "")).length;
    lines.push(`## 完整手记${narrativeChars ? `（${narrativeChars} 字）` : ""}`, "", narrativeText, "");
    if (result.scene) lines.push(`**场景**：${result.scene}`, "");
    if (result.notes && result.notes !== "无") lines.push(`**画面说明**：${result.notes}`, "");
    if (state.body) {
      const bodyChars = (state.body.sections || []).reduce(
        (n, s) => n + Array.from(String(s.text || "").replace(/\s+/g, "")).length,
        0
      );
      lines.push(`## 身形手记${bodyChars ? `（${bodyChars} 字）` : ""}`, "");
      if (state.body.summary) lines.push(`> ${state.body.summary}`, "");
      (state.body.sections || []).forEach((section) => {
        if (section.heading) lines.push(`### ${section.heading}`, "");
        lines.push(section.text || "", "");
      });
      if (state.body.notes) lines.push(`**备注**：${state.body.notes}`, "");
    }
    lines.push("---", "由「镜相 · Portrait Notes」生成 · 分析结果仅供风格参考。");
    return lines.join("\n");
  }

  async function copyResult() {
    if (!state.result) return;
    const text = buildMarkdown(state.result);
    try {
      await navigator.clipboard.writeText(text);
      toast("已复制到剪贴板");
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
        toast("已复制到剪贴板");
      } catch {
        toast("复制失败，请手动选择文字");
      }
      area.remove();
    }
  }

  function downloadResult() {
    if (!state.result) return;
    const text = buildMarkdown(state.result);
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `镜相-${state.result.title || "人物手记"}-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Markdown 已导出");
  }

  // ---------------------------------------------------------------- settings
  function openSettings() {
    const modal = $("#settingsModal");
    state._settingsBackup = { ...state.settings };
    modal.hidden = false;
    syncSettingsUI();
    if (state.settings.engine === "api" && state.settings.preset) {
      applyPreset(state.settings.preset, false);
    }
    setTimeout(() => (state.settings.engine === "api" ? $("#apiBase") : $("#saveSettings"))?.focus(), 50);
  }

  function syncSettingsUI() {
    const s = state.settings;
    $$('input[name="engine"]').forEach((input) => {
      input.checked = input.value === s.engine;
    });
    $("#engineLocalCard").classList.toggle("active", s.engine === "local");
    $("#engineApiCard").classList.toggle("active", s.engine === "api");
    $("#apiFields").hidden = s.engine !== "api";
    $("#apiPreset").value = s.preset || "custom";
    $("#apiBase").value = s.apiBase || "";
    $("#apiModel").value = s.apiModel || "";
    $("#apiKey").value = s.apiKey || "";
    updateLocalNote();
    updatePrivacyCopy();
  }

  function applyPreset(name, overwrite = true) {
    const preset = PRESETS[name];
    if (!preset) return;
    if (overwrite || !$("#apiBase").value) $("#apiBase").value = preset.base;
    if (overwrite || !$("#apiModel").value) $("#apiModel").value = preset.model;
  }

  function saveSettingsFromUI() {
    const engine = $('input[name="engine"]:checked')?.value || "local";
    state.settings = {
      engine,
      preset: $("#apiPreset").value,
      apiBase: $("#apiBase").value.trim(),
      apiModel: $("#apiModel").value.trim(),
      apiKey: $("#apiKey").value.trim(),
    };
    if (engine === "api" && (!state.settings.apiBase || !state.settings.apiModel)) {
      toast("在线模式需要填写 API 地址和模型名称");
      return;
    }
    saveSettings();
    state._settingsBackup = null;
    closeModal("settingsModal");
    renderEngineStatus();
    toast(engine === "api" ? "已切换到在线 API" : "已切换到本地模型");
  }

  function openPrivacy() {
    $("#privacyModal").hidden = false;
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    if (id === "settingsModal" && state._settingsBackup) {
      state.settings = state._settingsBackup;
      state._settingsBackup = null;
      renderEngineStatus();
    }
    modal.hidden = true;
  }

  // ---------------------------------------------------------------- events
  function bind() {
    const dropzone = $("#dropzone");
    const stage = $("#imageStage");
    const input = $("#fileInput");

    const choose = () => { if (!state.analyzing) input.click(); };
    dropzone.addEventListener("click", choose);
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); }
    });
    input.addEventListener("change", () => {
      if (input.files?.[0]) setFile(input.files[0]);
    });
    $("#changeBtn").addEventListener("click", (e) => { e.stopPropagation(); choose(); });

    ["dragenter", "dragover"].forEach((type) => {
      stage.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!state.analyzing) stage.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((type) => {
      stage.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        stage.classList.remove("dragover");
      });
    });
    stage.addEventListener("drop", (e) => {
      if (state.analyzing) return;
      const file = e.dataTransfer?.files?.[0];
      if (file) setFile(file);
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => e.preventDefault());

    document.addEventListener("paste", (e) => {
      if (state.analyzing) return;
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith("image/"));
      if (item) {
        const file = item.getAsFile();
        if (file) setFile(file);
      }
    });

    $("#analyzeBtn").addEventListener("click", analyze);
    $("#errorRetry").addEventListener("click", analyze);
    $("#againBtn").addEventListener("click", clearFile);
    $("#copyBtn").addEventListener("click", copyResult);
    $("#downloadBtn").addEventListener("click", downloadResult);
    $("#applyClarifications").addEventListener("click", applyClarifications);
    $("#skipClarifications").addEventListener("click", () => {
      $("#clarifyPanel").hidden = true;
      toast("已跳过，本轮手记保持原样");
    });
    $("#bodyBtn").addEventListener("click", () => generateBody("editorial"));
    $("#bodyAdultBtn").addEventListener("click", () => {
      if (state.bodyBusy) return;
      state.pendingAdult = "intimate";
      $("#consentModal").hidden = false;
      setTimeout(() => $("#consentYes")?.focus(), 40);
    });
    $("#bodyEroticBtn").addEventListener("click", () => {
      if (state.bodyBusy) return;
      state.pendingAdult = "erotic";
      $("#consentModal").hidden = false;
      setTimeout(() => $("#consentYes")?.focus(), 40);
    });
    $("#consentYes").addEventListener("click", () => {
      closeModal("consentModal");
      generateBody(state.pendingAdult || "intimate");
    });
    $("#plotBtn").addEventListener("click", () => {
      if (state.bodyBusy) return;
      const plot = $("#plotInput").value.trim();
      if (!plot) {
        toast("先写一点剧情，哪怕一句话");
        $("#plotInput").focus();
        return;
      }
      generateBody("erotic", plot);
    });

    $("#focusGroup").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-focus]");
      if (!btn) return;
      state.focus = btn.dataset.focus;
      $$("#focusGroup button").forEach((b) => b.classList.toggle("active", b === btn));
    });

    $("#sampleRow").addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-sample]");
      if (!btn || state.analyzing) return;
      try {
        toast("正在载入样片…", 1200);
        const res = await fetch(btn.dataset.sample);
        if (!res.ok) throw new Error("sample");
        const blob = await res.blob();
        const name = btn.dataset.label || "sample";
        setFile(new File([blob], `${name}.jpg`, { type: blob.type || "image/jpeg" }));
      } catch {
        toast("样片载入失败，请直接上传照片");
      }
    });

    $("#peopleTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-person]");
      if (!btn || !state.result) return;
      const idx = Number(btn.dataset.person);
      state.activePerson = idx;
      $$("#peopleTabs .person-tab").forEach((b) => b.classList.toggle("active", b === btn));
      renderPerson(state.result.people[idx]);
    });

    $("#settingsBtn").addEventListener("click", openSettings);
    $("#enginePill").addEventListener("click", openSettings);
    $("#privacyBtn").addEventListener("click", openPrivacy);

    $("#engineLocalCard").addEventListener("click", () => {
      $('input[name="engine"][value="local"]').checked = true;
      state.settings.engine = "local";
      syncSettingsUI();
    });
    $("#engineApiCard").addEventListener("click", () => {
      $('input[name="engine"][value="api"]').checked = true;
      state.settings.engine = "api";
      syncSettingsUI();
    });
    $("#apiPreset").addEventListener("change", (e) => applyPreset(e.target.value, true));
    $("#saveSettings").addEventListener("click", saveSettingsFromUI);

    $$("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    $$(".modal").forEach((modal) => {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal(modal.id);
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $$(".modal").forEach((m) => {
          if (!m.hidden) closeModal(m.id);
        });
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        analyze();
      }
    });
  }

  function init() {
    bind();
    if (state.settings.engine === "api" && state.settings.preset) {
      // keep saved values; only fill empty fields
      applyPreset(state.settings.preset, false);
    }
    refreshStatus();
  }

  init();
})();
