(() => {
  const config = window.PROCANDIDATES_CHAT_CONFIG;
  const launcher = document.getElementById("chatLauncher");
  const panel = document.getElementById("chatPanel");
  const widget = document.getElementById("chatWidget");
  const closeButton = document.getElementById("chatClose");
  const messages = document.getElementById("chatMessages");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");
  const options = document.getElementById("chatOptions");
  const status = document.getElementById("chatStatus");
  const header = panel.querySelector(".chat-header");
  const launcherLabel = document.getElementById("chatLauncherLabel");
  const widgetPositionKey = "pc-chat-widget-position";
  let launcherWasDragged = false;
  const sessionKey = "pc-chat-auth";
  const conversationKey = "pc-chat-conversation";
  let session;
  let conversationId;
  let humanRequested = false;
  let pollTimer;
  let messageIds = new Set();
  let busy = false;

  function clampPosition(left, top) {
    const margin = 8;
    return {
      left: Math.max(margin, Math.min(left, window.innerWidth - widget.offsetWidth - margin)),
      top: Math.max(margin, Math.min(top, window.innerHeight - widget.offsetHeight - margin))
    };
  }

  function setWidgetPosition(left, top) {
    const position = clampPosition(left, top);
    widget.style.left = `${position.left}px`;
    widget.style.top = `${position.top}px`;
    widget.style.right = "auto";
    widget.style.bottom = "auto";
  }

  function widgetPosition() {
    const rect = widget.getBoundingClientRect();
    return { left: rect.left, top: rect.top };
  }

  let savedPosition = null;
  try {
    savedPosition = JSON.parse(localStorage.getItem(widgetPositionKey) || "null");
    if (!Number.isFinite(savedPosition?.left) || !Number.isFinite(savedPosition?.top)) {
      const previousGroup = JSON.parse(localStorage.getItem("pc-chat-group-position") || "null");
      const previousPanel = JSON.parse(localStorage.getItem("pc-chat-position") || "null");
      const previousLauncher = JSON.parse(localStorage.getItem("pc-chat-launcher-position") || "null");
      if (Number.isFinite(previousGroup?.panelLeft) && Number.isFinite(previousGroup?.panelTop)) {
        savedPosition = { left: previousGroup.panelLeft, top: previousGroup.panelTop };
      } else if (Number.isFinite(previousPanel?.left) && Number.isFinite(previousPanel?.top)) {
        savedPosition = { left: previousPanel.left, top: previousPanel.top };
      } else if (Number.isFinite(previousLauncher?.left) && Number.isFinite(previousLauncher?.top)) {
        savedPosition = {
          left: previousLauncher.left + launcher.offsetWidth - widget.offsetWidth,
          top: previousLauncher.top + launcher.offsetHeight - widget.offsetHeight
        };
      }
      if (savedPosition) localStorage.setItem(widgetPositionKey, JSON.stringify(savedPosition));
      localStorage.removeItem("pc-chat-group-position");
      localStorage.removeItem("pc-chat-position");
      localStorage.removeItem("pc-chat-launcher-position");
    }
  } catch {
    localStorage.removeItem(widgetPositionKey);
  }
  if (Number.isFinite(savedPosition?.left) && Number.isFinite(savedPosition?.top)) {
    setWidgetPosition(savedPosition.left, savedPosition.top);
  }

  function enableWidgetDragging(handle, ignoreButtons) {
    let dragState = null;
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || (ignoreButtons && event.target.closest("button"))) return;
      const rect = widget.getBoundingClientRect();
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        left: rect.left,
        top: rect.top,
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
        setWidgetPosition(dragState.left + dx, dragState.top + dy);
        event.preventDefault();
      }
    });

    function stopDragging(event) {
      if (!dragState || (event && dragState.pointerId !== event.pointerId)) return;
      handle.classList.remove("dragging");
      if (event && handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      localStorage.setItem(widgetPositionKey, JSON.stringify(widgetPosition()));
      if (handle === launcher && dragState.moved) launcherWasDragged = true;
      dragState = null;
    }

    handle.addEventListener("pointerup", stopDragging);
    handle.addEventListener("pointercancel", stopDragging);
  }

  enableWidgetDragging(header, true);
  enableWidgetDragging(launcher, false);
  window.addEventListener("resize", () => {
    if (widget.style.left && widget.style.top) {
      const position = widgetPosition();
      setWidgetPosition(position.left, position.top);
      localStorage.setItem(widgetPositionKey, JSON.stringify(widgetPosition()));
    }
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
        `pc_chat_conversations?id=eq.${encodeURIComponent(conversationId)}&select=id,human_requested&limit=1`
      );
      if (existing?.length) {
        humanRequested = existing[0].human_requested;
        return conversationId;
      }
    }
    const created = await databaseRequest("pc_chat_conversations", {
      method: "POST",
      body: [{ visitor_id: active.user.id }]
    });
    if (!created?.[0]?.id) throw new Error("Conversation could not be created");
    conversationId = created[0].id;
    humanRequested = false;
    localStorage.setItem(conversationKey, conversationId);
    return conversationId;
  }

  async function refreshMessages() {
    if (!conversationId) return;
    const conversations = await databaseRequest(
      `pc_chat_conversations?id=eq.${encodeURIComponent(conversationId)}&select=human_requested&limit=1`
    );
    humanRequested = Boolean(conversations?.[0]?.human_requested);
    const rows = await databaseRequest(
      `pc_chat_messages?conversation_id=eq.${encodeURIComponent(conversationId)}&select=id,sender,body,created_at&order=created_at.asc&limit=150`
    );
    rows.forEach((row) => bubble(row.body, row.sender, row.id));
    setStatus(humanRequested
      ? text("Team member requested · replies appear here", "تم طلب عضو من الفريق · ستظهر الردود هنا")
      : text("AI assistant · ask us anything", "المساعد الذكي · اسألنا عن أي شيء"));
  }

  async function startChat() {
    if (busy) return;
    busy = true;
    setStatus(text("Connecting to the assistant…", "جارٍ الاتصال بالمساعد…"));
    try {
      await ensureConversation();
      await refreshMessages();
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

  async function requestAssistantReply(messageId) {
    const active = await ensureSession();
    const response = await fetch(`${config.supabaseUrl}/functions/v1/chat-reply`, {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${active.access_token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ conversationId, messageId })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || `Assistant request failed (${response.status})`);
    }
    return payload;
  }

  async function sendMessage(body, requestHuman = false) {
    await ensureConversation();
    const active = await ensureSession();
    if (requestHuman) {
      await databaseRequest(
        `pc_chat_conversations?id=eq.${encodeURIComponent(conversationId)}`,
        { method: "PATCH", body: { human_requested: true }, prefer: "return=minimal" }
      );
      humanRequested = true;
    }
    const inserted = await databaseRequest("pc_chat_messages", {
      method: "POST",
      body: [{
        conversation_id: conversationId,
        sender: "visitor",
        sender_id: active.user.id,
        body
      }]
    });
    await refreshMessages();
    if (humanRequested) {
      setStatus(text("Team member requested · replies appear here", "تم طلب عضو من الفريق · ستظهر الردود هنا"));
      return;
    }

    const messageId = inserted?.[0]?.id;
    if (!messageId) throw new Error("Your message was sent, but its assistant reply could not be requested.");
    setStatus(text("AI assistant is thinking…", "المساعد الذكي يفكر…"));
    try {
      await requestAssistantReply(messageId);
      await refreshMessages();
    } catch (error) {
      console.error("AI assistant reply failed", error);
      setStatus(text(
        "AI reply unavailable · request a team member below",
        "المساعد غير متاح حالياً · يمكنك طلب عضو من الفريق أدناه"
      ));
      showError(text(
        "We couldn't get an AI reply right now. Your message was sent; you can request a team member below.",
        "تعذّر الحصول على رد من المساعد حالياً. تم إرسال رسالتك؛ يمكنك طلب عضو من الفريق أدناه."
      ));
    }
  }

  const canned = {
    plans: {
      en: "Plan 1: Language Improvement + Interview Preparation — EGP 800. Plan 2: Skills-Focused Interview Preparation — EGP 300. Our team recommends the best fit after reviewing your application.",
      ar: "الخطة 1: تطوير اللغة والاستعداد للمقابلات — 800 جنيه. الخطة 2: الاستعداد للمقابلات حسب المهارات — 300 جنيه. يرشح فريقنا الأنسب بعد مراجعة طلبك."
    },
    application: {
      en: "Apply through the Google Form and upload the required English voice note. Our team reviews your application and recommends a suitable plan.",
      ar: "قدّم عبر نموذج Google وارفع التسجيل الصوتي الإنجليزي المطلوب. يراجع فريقنا طلبك ويرشح لك الخطة المناسبة."
    },
    jobs: {
      en: "We aim to connect job-ready learners with relevant contact-center opportunities when available. Employers make hiring decisions; a job is not guaranteed.",
      ar: "نسعى لربط المتدربين المستعدين بفرص مناسبة في مراكز الاتصال عند توفرها. تتخذ الشركات قرارات التوظيف ولا نضمن وظيفة."
    },
    english: {
      en: "Plan 1 builds practical English speaking, listening, and reading, plus workplace vocabulary and interview practice.",
      ar: "تطور الخطة 1 مهارات التحدث والاستماع والقراءة باللغة الإنجليزية، ومفردات العمل والتدرب على المقابلات."
    }
  };
  let quickRepliesLoaded = false;
  let quickRepliesRequest;

  async function refreshCannedResponses() {
    if (quickRepliesLoaded) return;
    if (!quickRepliesRequest) {
      quickRepliesRequest = (async () => {
        try {
          const rows = await databaseRequest("pc_chat_responses?select=key,response_en,response_ar");
          rows.forEach((row) => {
            if (canned[row.key]) {
              canned[row.key] = { en: row.response_en, ar: row.response_ar };
            }
          });
          quickRepliesLoaded = true;
        } catch (error) {
          console.error("Could not load saved chat replies; using built-in replies", error);
        } finally {
          quickRepliesRequest = null;
        }
      })();
    }
    await quickRepliesRequest;
  }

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
        ), true);
      } catch (error) {
        console.error("Human handoff failed", error);
        showError(text("We couldn't send your request. Please try again.", "تعذّر إرسال طلبك. حاول مرة أخرى."));
      } finally {
        button.disabled = false;
      }
      return;
    }
    await refreshCannedResponses();
    const answer = canned[button.dataset.answer];
    if (answer) bubble(text(answer.en, answer.ar), "operator");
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
      await sendMessage(body);
      input.value = "";
    } catch (error) {
      console.error("Chat message send failed", error);
      showError(text("Your message couldn't be sent. Please try again.", "تعذّر إرسال رسالتك. حاول مرة أخرى."));
    } finally {
      input.disabled = false;
      form.querySelector("button[type=submit]").disabled = false;
      input.focus();
    }
  });

})();
