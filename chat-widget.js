(() => {
  const config = window.PROCANDIDATES_CHAT_CONFIG;
  const launcher = document.getElementById("chatLauncher");
  const panel = document.getElementById("chatPanel");
  const closeButton = document.getElementById("chatClose");
  const messages = document.getElementById("chatMessages");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");
  const options = document.getElementById("chatOptions");
  const status = document.getElementById("chatStatus");
  const header = panel.querySelector(".chat-header");
  const launcherLabel = document.getElementById("chatLauncherLabel");
  const groupPositionKey = "pc-chat-group-position";
  let launcherWasDragged = false;
  const sessionKey = "pc-chat-auth";
  const conversationKey = "pc-chat-conversation";
  let session;
  let conversationId;
  let pollTimer;
  let messageIds = new Set();
  let busy = false;

  function clampGroup(panelLeft, panelTop, launcherLeft, launcherTop) {
    const margin = 8;
    const minX = Math.max(margin - panelLeft, margin - launcherLeft);
    const maxX = Math.min(
      window.innerWidth - panel.offsetWidth - margin - panelLeft,
      window.innerWidth - launcher.offsetWidth - margin - launcherLeft
    );
    const minY = Math.max(margin - panelTop, margin - launcherTop);
    const maxY = Math.min(
      window.innerHeight - panel.offsetHeight - margin - panelTop,
      window.innerHeight - launcher.offsetHeight - margin - launcherTop
    );
    const shiftX = Math.min(maxX, Math.max(minX, 0));
    const shiftY = Math.min(maxY, Math.max(minY, 0));
    return {
      panelLeft: panelLeft + shiftX,
      panelTop: panelTop + shiftY,
      launcherLeft: launcherLeft + shiftX,
      launcherTop: launcherTop + shiftY
    };
  }

  function applyGroupPosition(panelLeft, panelTop, launcherLeft, launcherTop) {
    const position = clampGroup(panelLeft, panelTop, launcherLeft, launcherTop);
    for (const [element, left, top] of [
      [panel, position.panelLeft, position.panelTop],
      [launcher, position.launcherLeft, position.launcherTop]
    ]) {
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
      element.style.right = "auto";
      element.style.bottom = "auto";
    }
    if (launcherLabel) {
      const labelOnLeft = position.launcherLeft + launcher.offsetWidth / 2 > window.innerWidth / 2;
      launcherLabel.style.left = labelOnLeft ? "auto" : "calc(100% + 8px)";
      launcherLabel.style.right = labelOnLeft ? "calc(100% + 8px)" : "auto";
    }
  }

  function currentGroupPosition() {
    const panelRect = panel.getBoundingClientRect();
    const launcherRect = launcher.getBoundingClientRect();
    return {
      panelLeft: panelRect.left,
      panelTop: panelRect.top,
      launcherLeft: launcherRect.left,
      launcherTop: launcherRect.top
    };
  }

  const defaultPanelRect = panel.getBoundingClientRect();
  const defaultLauncherRect = launcher.getBoundingClientRect();
  const defaultOffsetX = defaultPanelRect.left - defaultLauncherRect.left;
  const defaultOffsetY = defaultPanelRect.top - defaultLauncherRect.top;
  let savedGroup = null;
  try {
    savedGroup = JSON.parse(localStorage.getItem(groupPositionKey) || "null");
  } catch {
    localStorage.removeItem(groupPositionKey);
  }

  if (
    Number.isFinite(savedGroup?.panelLeft) && Number.isFinite(savedGroup?.panelTop) &&
    Number.isFinite(savedGroup?.launcherLeft) && Number.isFinite(savedGroup?.launcherTop)
  ) {
    applyGroupPosition(savedGroup.panelLeft, savedGroup.panelTop, savedGroup.launcherLeft, savedGroup.launcherTop);
  } else {
    let nextPanelLeft = defaultPanelRect.left;
    let nextPanelTop = defaultPanelRect.top;
    let nextLauncherLeft = defaultLauncherRect.left;
    let nextLauncherTop = defaultLauncherRect.top;
    try {
      const savedLauncher = JSON.parse(localStorage.getItem("pc-chat-launcher-position") || "null");
      const savedPanel = JSON.parse(localStorage.getItem("pc-chat-position") || "null");
      if (Number.isFinite(savedLauncher?.left) && Number.isFinite(savedLauncher?.top)) {
        nextLauncherLeft = savedLauncher.left;
        nextLauncherTop = savedLauncher.top;
        nextPanelLeft = nextLauncherLeft + defaultOffsetX;
        nextPanelTop = nextLauncherTop + defaultOffsetY;
      } else if (Number.isFinite(savedPanel?.left) && Number.isFinite(savedPanel?.top)) {
        nextPanelLeft = savedPanel.left;
        nextPanelTop = savedPanel.top;
        nextLauncherLeft = nextPanelLeft - defaultOffsetX;
        nextLauncherTop = nextPanelTop - defaultOffsetY;
      }
    } catch {
      localStorage.removeItem("pc-chat-launcher-position");
      localStorage.removeItem("pc-chat-position");
    }
    applyGroupPosition(nextPanelLeft, nextPanelTop, nextLauncherLeft, nextLauncherTop);
  }

  function enableGroupDragging(element, handle, ignoreButtons) {
    let dragState = null;
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || (ignoreButtons && event.target.closest("button"))) return;
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        ...currentGroupPosition(),
        moved: false
      };
      handle.classList.add("dragging");
      handle.setPointerCapture(event.pointerId);
      if (ignoreButtons) event.preventDefault();
    });

    handle.addEventListener("pointermove", (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - dragState.startX;
      const dy = event.clientY - dragState.startY;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragState.moved = true;
      if (dragState.moved) {
        applyGroupPosition(
          dragState.panelLeft + dx,
          dragState.panelTop + dy,
          dragState.launcherLeft + dx,
          dragState.launcherTop + dy
        );
        event.preventDefault();
      }
    });

    function stopDragging(event) {
      if (!dragState || (event && dragState.pointerId !== event.pointerId)) return;
      handle.classList.remove("dragging");
      if (event && handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      localStorage.setItem(groupPositionKey, JSON.stringify(currentGroupPosition()));
      if (element === launcher && dragState.moved) launcherWasDragged = true;
      dragState = null;
    }

    handle.addEventListener("pointerup", stopDragging);
    handle.addEventListener("pointercancel", stopDragging);
  }

  enableGroupDragging(panel, header, true);
  enableGroupDragging(launcher, launcher, false);
  window.addEventListener("resize", () => {
    const position = currentGroupPosition();
    applyGroupPosition(position.panelLeft, position.panelTop, position.launcherLeft, position.launcherTop);
  });

  if (launcherLabel) {
    function cycleAssistantLabel() {
      launcherLabel.classList.add("visible");
      window.setTimeout(() => {
        launcherLabel.classList.remove("visible");
        window.setTimeout(cycleAssistantLabel, 7000);
      }, 3000);
    }
    cycleAssistantLabel();
  }

  if (!config || !config.supabaseUrl || !config.publishableKey) {
    showError("Chat is not configured yet.");
    return;
  }

  function text(en, ar) {
    return document.documentElement.lang === "ar" ? ar : en;
  }

  function showError(message) {
    const node = document.createElement("div");
    node.className = "chat-message bot";
    node.textContent = message;
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
  }

  function setStatus(message) {
    status.textContent = message;
  }

  function bubble(body, sender, id) {
    if (id && messageIds.has(id)) return;
    if (id) messageIds.add(id);
    const node = document.createElement("div");
    node.className = `chat-message ${sender === "visitor" ? "user" : "bot"}`;
    node.textContent = body;
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
  }

  function saveSession(value) {
    session = value;
    localStorage.setItem(sessionKey, JSON.stringify(value));
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(sessionKey) || "null");
    } catch {
      localStorage.removeItem(sessionKey);
      return null;
    }
  }

  async function authRequest(path, body) {
    const response = await fetch(`${config.supabaseUrl}/auth/v1/${path}`, {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.msg || payload.message || "Authentication failed");
    return payload;
  }

  async function ensureSession() {
    session = session || readSession();
    if (session?.access_token && session.expires_at > Date.now() / 1000 + 60) return session;

    if (session?.refresh_token) {
      try {
        const renewed = await authRequest("token?grant_type=refresh_token", {
          refresh_token: session.refresh_token
        });
        saveSession({ ...renewed, expires_at: Date.now() / 1000 + renewed.expires_in });
        return session;
      } catch {
        localStorage.removeItem(sessionKey);
        session = null;
      }
    }

    const created = await authRequest("signup", { data: {} });
    if (!created.access_token || !created.user?.id) {
      throw new Error("Anonymous sign-in did not return a session");
    }
    saveSession({ ...created, expires_at: Date.now() / 1000 + created.expires_in });
    return session;
  }

  async function databaseRequest(path, options = {}) {
    const active = await ensureSession();
    const response = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
      method: options.method || "GET",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${active.access_token}`,
        "Content-Type": "application/json",
        Prefer: options.prefer || "return=representation"
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail || `Database request failed (${response.status})`);
    }
    if (response.status === 204) return null;
    const body = await response.text();
    return body ? JSON.parse(body) : null;
  }

  async function ensureConversation() {
    const active = await ensureSession();
    conversationId = localStorage.getItem(conversationKey);
    if (conversationId) {
      const existing = await databaseRequest(
        `pc_chat_conversations?id=eq.${encodeURIComponent(conversationId)}&select=id&limit=1`
      );
      if (existing?.length) return conversationId;
    }
    const created = await databaseRequest("pc_chat_conversations", {
      method: "POST",
      body: [{ visitor_id: active.user.id }]
    });
    if (!created?.[0]?.id) throw new Error("Conversation could not be created");
    conversationId = created[0].id;
    localStorage.setItem(conversationKey, conversationId);
    return conversationId;
  }

  async function refreshMessages() {
    if (!conversationId) return;
    const rows = await databaseRequest(
      `pc_chat_messages?conversation_id=eq.${encodeURIComponent(conversationId)}&select=id,sender,body,created_at&order=created_at.asc&limit=150`
    );
    rows.forEach((row) => bubble(row.body, row.sender, row.id));
  }

  async function startChat() {
    if (busy) return;
    busy = true;
    setStatus(text("Connecting to the team inbox…", "جارٍ الاتصال بصندوق رسائل الفريق…"));
    try {
      await ensureConversation();
      await refreshMessages();
      setStatus(text("Team inbox · replies appear here", "صندوق الفريق · ستظهر الردود هنا"));
      if (!pollTimer) pollTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          refreshMessages().catch((error) => console.error("Chat refresh failed", error));
        }
      }, 3500);
    } catch (error) {
      console.error("Chat initialization failed", error);
      setStatus(text("Chat unavailable", "المحادثة غير متاحة"));
      showError(text(
        "We couldn't connect to chat. Please try again later.",
        "تعذّر الاتصال بالمحادثة. يرجى المحاولة مرة أخرى لاحقاً."
      ));
    } finally {
      busy = false;
    }
  }

  async function sendMessage(body, requestHuman = true) {
    await ensureConversation();
    const active = await ensureSession();
    if (requestHuman) {
      await databaseRequest(
        `pc_chat_conversations?id=eq.${encodeURIComponent(conversationId)}`,
        { method: "PATCH", body: { human_requested: true }, prefer: "return=minimal" }
      );
    }
    await databaseRequest("pc_chat_messages", {
      method: "POST",
      body: [{
        conversation_id: conversationId,
        sender: "visitor",
        sender_id: active.user.id,
        body
      }]
    });
    await refreshMessages();
  }

  const canned = {
    plans: [
      "Plan 1: Language Improvement + Interview Preparation — EGP 800. Plan 2: Skills-Focused Interview Preparation — EGP 300. Our team recommends the best fit after reviewing your application.",
      "الخطة 1: تطوير اللغة والاستعداد للمقابلات — 800 جنيه. الخطة 2: الاستعداد للمقابلات حسب المهارات — 300 جنيه. يرشح فريقنا الأنسب بعد مراجعة طلبك."
    ],
    application: [
      "Apply through the Google Form and upload the required English voice note. Our team reviews your application and recommends a suitable plan.",
      "قدّم عبر نموذج Google وارفع التسجيل الصوتي الإنجليزي المطلوب. يراجع فريقنا طلبك ويرشح لك الخطة المناسبة."
    ],
    jobs: [
      "We aim to connect job-ready learners with relevant contact-center opportunities when available. Employers make hiring decisions; a job is not guaranteed.",
      "نسعى لربط المتدربين المستعدين بفرص مناسبة في مراكز الاتصال عند توفرها. تتخذ الشركات قرارات التوظيف ولا نضمن وظيفة."
    ],
    english: [
      "Plan 1 builds practical English speaking, listening, and reading, plus workplace vocabulary and interview practice.",
      "تطور الخطة 1 مهارات التحدث والاستماع والقراءة باللغة الإنجليزية، ومفردات العمل والتدرب على المقابلات."
    ]
  };

  launcher.addEventListener("click", (event) => {
    if (launcherWasDragged) {
      launcherWasDragged = false;
      event.preventDefault();
      return;
    }
    const opened = panel.classList.toggle("open");
    launcher.setAttribute("aria-expanded", String(opened));
    if (opened) startChat();
  });

  closeButton.addEventListener("click", () => {
    panel.classList.remove("open");
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  });

  options.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-answer]");
    if (!button) return;
    if (button.dataset.answer === "human") {
      button.disabled = true;
      try {
        await sendMessage(text(
          "I'd like to speak with a ProCandidates team member.",
          "أرغب في التحدث مع أحد أعضاء فريق ProCandidates."
        ));
        bubble(text(
          "Your request is in the team inbox. A team member can reply here.",
          "وصل طلبك إلى صندوق الفريق، ويمكن لأحد أعضاء الفريق الرد هنا."
        ), "operator");
      } catch (error) {
        console.error("Human handoff failed", error);
        showError(text("We couldn't send your request. Please try again.", "تعذّر إرسال طلبك. حاول مرة أخرى."));
      } finally {
        button.disabled = false;
      }
      return;
    }
    const answer = canned[button.dataset.answer];
    if (answer) bubble(text(answer[0], answer[1]), "operator");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    if (body.length > 2000) {
      showError(text("Please keep messages under 2,000 characters.", "يرجى ألا تتجاوز الرسالة 2000 حرف."));
      return;
    }
    input.disabled = true;
    form.querySelector("button[type=submit]").disabled = true;
    try {
      await sendMessage(body, true);
      input.value = "";
      setStatus(text("Message sent · team replies appear here", "تم إرسال الرسالة · ستظهر ردود الفريق هنا"));
    } catch (error) {
      console.error("Chat message send failed", error);
      showError(text("Your message couldn't be sent. Please try again.", "تعذّر إرسال رسالتك. حاول مرة أخرى."));
    } finally {
      input.disabled = false;
      form.querySelector("button[type=submit]").disabled = false;
      input.focus();
    }
  });

  startChat();
})();
