(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var state = { id: null, token: null, conversation: null, busy: false };
  var STORAGE_KEY = "rsalpha_client_conversation_v1";
  var CFG = (typeof window !== "undefined" && window.ACOS_CONFIG) || {};
  var API_BASE = String(CFG.apiUrl || CFG.ceoApiUrl || "").replace(/\/+$/, "");
  function apiPath(path) { return API_BASE ? API_BASE + path : path; }

  var els = {
    resumePanel: $("resumePanel"), resumeForm: $("resumeForm"), resumeLink: $("resumeLink"), resumeError: $("resumeError"),
    introPanel: $("introPanel"), languageForm: $("languageForm"), startBtn: $("startBtn"), startError: $("startError"), engineNotice: $("engineNotice"),
    chatPanel: $("chatPanel"), referenceLabel: $("referenceLabel"), languageLabel: $("languageLabel"), languageSwitch: $("languageSwitch"),
    newChatBtn: $("newChatBtn"), engineBadge: $("engineBadge"), chatLog: $("chatLog"), typingIndicator: $("typingIndicator"),
    chatError: $("chatError"), messageForm: $("messageForm"), messageInput: $("messageInput"), sendBtn: $("sendBtn"),
    resumeInfoBtn: $("resumeInfoBtn"), savedNote: $("savedNote"),
    reportPanel: $("reportPanel"), reportContent: $("reportContent"), copyReportBtn: $("copyReportBtn"),
    quotationBox: $("quotationBox"), approvalBox: $("approvalBox"), acceptQuoteBtn: $("acceptQuoteBtn"), declineQuoteBtn: $("declineQuoteBtn"),
    paymentBox: $("paymentBox"), reportError: $("reportError")
  };

  var LANG_LABEL = { en: "English", hi: "हिंदी", hinglish: "Hinglish", ur: "اردو" };
  var ENGINE_LABEL = {
    ai_gateway: "AI-generated discovery question (via company AI gateway)",
    deterministic_fallback: "Deterministic fallback question — AI provider is not configured. This is not live AI output.",
    system_template: "Standard system message"
  };
  var SERVICE_LABEL = { website: "Website", mobile_app: "Mobile app", software: "Software / web application", business_automation: "Business automation", ai_solution: "AI solution", ecommerce: "E-commerce", "3d": "3D / interactive experience" };

  function show(el, on) { if (el) el.hidden = !on; }
  function setBusy(on) {
    state.busy = on;
    els.startBtn.disabled = on;
    els.sendBtn.disabled = on;
    els.languageSwitch.disabled = on;
    els.acceptQuoteBtn.disabled = on;
    els.declineQuoteBtn.disabled = on;
    if (els.typingIndicator) els.typingIndicator.hidden = !on;
  }
  function clearError() { els.chatError.hidden = true; els.chatError.textContent = ""; if (els.reportError) { els.reportError.hidden = true; els.reportError.textContent = ""; } }
  function showError(msg) { els.chatError.textContent = msg; els.chatError.hidden = false; }

  function api(method, path, body) {
    var opts = { method: method, headers: { "Accept": "application/json" } };
    if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(apiPath(path), opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || data.ok === false) {
          var msg = data.error || ("Request failed (HTTP " + res.status + ")");
          var err = new Error(msg); err.code = data.code; err.status = res.status; err.data = data; throw err;
        }
        return data;
      });
    });
  }

  function conversationPath(suffix) {
    return "/api/public/client-conversation/" + encodeURIComponent(state.id) + (suffix || "");
  }
  function saveLocal() {
    if (!state.id || !state.token) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: state.id, token: state.token })); } catch (e) {}
  }
  function clearLocal() { try { localStorage.removeItem(STORAGE_KEY); } catch (e) {} }

  function shareUrl() {
    var url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("c", state.id || "");
    url.searchParams.set("token", state.token || "");
    return url.toString();
  }
  function syncUrl(push) {
    if (!state.id || !state.token) return;
    var url = shareUrl();
    if (push) history.replaceState(null, "", url);
  }

  function modeForEngine(engine) {
    if (engine === "ai_gateway") return { text: ENGINE_LABEL.ai_gateway, fallback: false };
    if (engine === "deterministic_fallback") return { text: ENGINE_LABEL.deterministic_fallback, fallback: true };
    return { text: ENGINE_LABEL.system_template, fallback: false };
  }

  function renderEngine() {
    var conv = state.conversation;
    if (!conv) return;
    var mode = modeForEngine(conv.adaptiveEngine && conv.adaptiveEngine.lastEngine);
    els.engineBadge.textContent = mode.text;
    els.engineBadge.className = "engine-badge" + (mode.fallback ? " fallback" : "");
    if (els.engineNotice) {
      els.engineNotice.textContent = (conv.adaptiveEngine && conv.adaptiveEngine.note) || "";
      els.engineNotice.hidden = !els.engineNotice.textContent;
    }
  }

  function appendBubble(m) {
    var div = document.createElement("div");
    div.className = "bubble " + (m.role === "client" ? "client" : m.role === "system" ? "system" : "assistant") + (m.language === "ur" ? " urdu" : "");
    div.setAttribute("dir", m.language === "ur" ? "rtl" : "auto");
    var text = document.createElement("span");
    text.textContent = m.content || "";
    div.appendChild(text);
    if (m.role === "assistant" && m.kind === "question" && m.engine) {
      var meta = document.createElement("span");
      meta.className = "bubble-meta";
      meta.textContent = modeForEngine(m.engine).text;
      div.appendChild(meta);
    }
    els.chatLog.appendChild(div);
  }

  function renderChat(conv) {
    els.chatLog.textContent = "";
    (conv.messages || []).forEach(appendBubble);
    els.chatLog.scrollTop = els.chatLog.scrollHeight;
    els.referenceLabel.textContent = "Reference " + (conv.referenceId || "");
    els.languageLabel.textContent = "Language: " + (LANG_LABEL[conv.language] || conv.language);
    els.languageSwitch.value = conv.language || "en";
    document.documentElement.lang = conv.language === "hi" ? "hi" : conv.language === "ur" ? "ur" : "en";
    if (els.messageInput && conv.pendingQuestion && conv.pendingQuestion.focus === "confirmation") {
      els.messageInput.placeholder = conv.language === "ur" ? "جواب لکھیں…" : conv.language === "hi" ? "जवाब लिखें…" : "Type your reply…";
    } else {
      els.messageInput.placeholder = conv.language === "ur" ? "جواب لکھیں…" : conv.language === "hi" ? "जवाब लिखें…" : "Type your answer…";
    }
    renderEngine();
  }

  function block(title, lines) {
    var b = document.createElement("div"); b.className = "report-block";
    var h = document.createElement("h3"); h.textContent = title; b.appendChild(h);
    if (!lines || !lines.length) { var p = document.createElement("p"); p.textContent = "—"; b.appendChild(p); return b; }
    if (lines.length === 1) { var p1 = document.createElement("p"); p1.textContent = lines[0]; b.appendChild(p1); return b; }
    var ul = document.createElement("ul");
    lines.forEach(function (line) { var li = document.createElement("li"); li.textContent = line; ul.appendChild(li); });
    b.appendChild(ul); return b;
  }
  function money(cents, currency) {
    var n = Number(cents || 0) / 100;
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(n); }
    catch (e) { return (currency || "USD") + " " + n.toFixed(2); }
  }
  function svcLabels(list) {
    return (list || []).map(function (s) { return s && (s.label || SERVICE_LABEL[s.type] || s.type); });
  }

  function renderReport(conv) {
    var report = conv.report;
    var handoff = conv.handoff;
    if (!report) { show(els.reportPanel, false); return; }
    show(els.reportPanel, true);
    els.reportContent.textContent = "";
    var confirmed = report.confirmationStatus === "confirmed";
    els.reportContent.appendChild(block("Status", [confirmed ? "Requirements confirmed by client" : "Draft report (not yet confirmed)"]));
    els.reportContent.appendChild(block("Conversation ID", [report.conversationId]));
    els.reportContent.appendChild(block("Client reference ID", [report.clientReferenceId]));
    els.reportContent.appendChild(block("Language", [LANG_LABEL[report.language] || report.language]));
    els.reportContent.appendChild(block("Requested services", svcLabels(report.requestedServices)));
    els.reportContent.appendChild(block("Confirmed functional requirements", (report.confirmedRequirements && report.confirmedRequirements.functional) || []));
    els.reportContent.appendChild(block("Technical requirements", (report.confirmedRequirements && report.confirmedRequirements.technical) || []));
    els.reportContent.appendChild(block("Integration requirements", (report.confirmedRequirements && report.confirmedRequirements.integration) || []));
    els.reportContent.appendChild(block("Design preferences", report.designPreferences || []));
    els.reportContent.appendChild(block("Budget", [report.budget && report.budget.status === "provided" ? (report.budget.raw + (report.budget.amount ? " (" + report.budget.amount + " " + (report.budget.currency || "") + ")" : "")) : "Not provided (optional; never blocks a quotation)"]));
    els.reportContent.appendChild(block("Timeline", [report.timeline ? report.timeline.raw : "Flexible / not specified"]));
    els.reportContent.appendChild(block("Domain preference", [report.domainPreferences && report.domainPreferences.preference ? report.domainPreferences.preference + (report.domainPreferences.domainName ? " — " + report.domainPreferences.domainName : "") : "Not specified"]));
    els.reportContent.appendChild(block("Hosting preference", [report.hostingPreferences && report.hostingPreferences.payer ? report.hostingPreferences.payer + (report.hostingPreferences.provider ? " — " + report.hostingPreferences.provider : "") : "Not specified"]));
    els.reportContent.appendChild(block("Unresolved questions / notes", report.unresolvedQuestions || []));
    els.reportContent.appendChild(block("Assumptions", report.assumptions || []));
    els.reportContent.appendChild(block("Client identity", ["No identity or contact was fabricated or collected."]));
    els.reportContent.appendChild(block("Completed at", [report.completedAt || new Date().toISOString()]));

    renderQuotation(handoff);
    renderPayment(conv);
  }

  function renderQuotation(handoff) {
    if (!handoff || !handoff.quotation) { show(els.quotationBox, false); show(els.approvalBox, false); return; }
    var q = handoff.quotation;
    var cur = q.currency || "USD";
    els.quotationBox.textContent = "";
    show(els.quotationBox, true);
    var h = document.createElement("h3"); h.textContent = "Transparent draft quotation — " + (q.title || q.proposalId || ""); els.quotationBox.appendChild(h);

    var p = document.createElement("p");
    p.textContent = "Prepared internally by the existing CEO review process from your confirmed requirements. This is a planning quotation and does not start work or authorize any purchase, payment, message, call or deployment.";
    els.quotationBox.appendChild(p);

    var table = document.createElement("table"); table.className = "price-table";
    function row(k, v) {
      var tr = document.createElement("tr"); var th = document.createElement("th"); th.textContent = k; var td = document.createElement("td"); td.textContent = v; tr.appendChild(th); tr.appendChild(td); table.appendChild(tr);
    }
    row("Quotation ID", q.proposalId || "—");
    row("Status", q.status || "—");
    row("Recorded provider cost", money(q.providerCostCents, cur));
    row("Company service fee", money(q.companyFeeCents, cur));
    row("Service price (cost + fee)", money(q.serviceFeeCents, cur));
    row("Client total (including separate direct costs)", money(q.clientTotalCents, cur));
    row("Estimated direct costs paid by client (separate)", money(q.directCostsCents, cur));
    row("Estimated client out-of-pocket (renewals/pass-through, not charged here)", money(q.estimatedClientOutOfPocketCents, cur));
    if (q.domain && q.domain.mode) row("Domain preference", q.domain.mode);
    if (q.hosting && q.hosting.paidBy) row("Hosting paid by", q.hosting.paidBy);
    row("Validity", q.validity || "—");
    row("Delivery timeline", q.deliveryTimeline || "To be confirmed");
    els.quotationBox.appendChild(table);

    var total = document.createElement("p"); total.className = "price-total";
    total.textContent = "Total: " + money(q.clientTotalCents, cur) + " " + cur;
    els.quotationBox.appendChild(total);

    var note = document.createElement("p"); note.className = "small";
    note.textContent = "Provider cost, company fee and total price are shown separately. Recurring provider renewals (domain/hosting) are separate and confirmed before any purchase. Provider prices are not invented.";
    els.quotationBox.appendChild(note);

    show(els.approvalBox, handoff.status !== "client_approved_quotation" && handoff.status !== "quotation_declined");
    if (handoff.status === "client_approved_quotation") {
      var ok = document.createElement("p"); ok.className = "engine-badge"; ok.textContent = "Quotation accepted by client. No payment collected and no work started."; els.quotationBox.appendChild(ok);
    } else if (handoff.status === "quotation_declined") {
      var no = document.createElement("p"); no.className = "engine-badge fallback"; no.textContent = "Quotation declined by client. No work or payment started."; els.quotationBox.appendChild(no);
    }
  }

  function renderPayment(conv) {
    var links = conv.mockPaymentLinks || [];
    if (!links.length) { show(els.paymentBox, false); return; }
    els.paymentBox.textContent = "";
    show(els.paymentBox, true);
    var latest = links[links.length - 1];
    var banner = document.createElement("p"); banner.className = "simulation-banner"; banner.textContent = latest.simulationNotice || "SIMULATION ONLY — NO REAL PAYMENT LINK GENERATED."; els.paymentBox.appendChild(banner);
    var h = document.createElement("h3"); h.textContent = "Mock 50% advance payment link"; els.paymentBox.appendChild(h);
    var p = document.createElement("p"); p.textContent = "Simulated 50% advance: " + money(latest.amountCents, latest.currency) + " " + latest.currency + ". Planned route: " + latest.providerRoute + ". Balance after advance would be " + money((Number(latest.amountCents || 0)), latest.currency) + " before any real payment (illustrative)."; els.paymentBox.appendChild(p);
    var link = document.createElement("p"); link.className = "small"; link.textContent = "Simulated link (not real, not clickable): " + latest.simulatedLink; els.paymentBox.appendChild(link);
    var paid = document.createElement("p"); paid.className = "small"; paid.textContent = "Payment status: NOT PAID. No payment is marked paid without verified provider confirmation."; els.paymentBox.appendChild(paid);
  }

  function renderAll(conv) {
    state.conversation = conv;
    show(els.introPanel, false);
    show(els.resumePanel, false);
    if (conv.status === "completed") {
      show(els.chatPanel, false);
      renderReport(conv);
    } else {
      show(els.reportPanel, false);
      show(els.chatPanel, true);
      renderChat(conv);
    }
  }

  function refreshConfigNotice() {
    return api("GET", "/api/public/client-conversation/config").then(function (cfg) {
      if (cfg.adaptiveEngine) {
        els.engineNotice.textContent = cfg.adaptiveEngine.adaptiveAiOperational
          ? cfg.adaptiveEngine.note
          : "AI provider is not configured. Questions are generated by a clearly labelled deterministic fallback, not live AI. " + cfg.adaptiveEngine.note;
        els.engineNotice.hidden = false;
      }
    }).catch(function () {});
  }

  function loadConversation(id, token) {
    if (!id || !token) return Promise.resolve(false);
    setBusy(true); clearError();
    return api("GET", "/api/public/client-conversation/" + encodeURIComponent(id) + "?token=" + encodeURIComponent(token))
      .then(function (data) {
        state.id = id; state.token = token; saveLocal(); syncUrl(true); renderAll(data.conversation); return true;
      })
      .catch(function (err) { clearLocal(); showError("Could not resume conversation: " + err.message); return false; })
      .finally(function () { setBusy(false); });
  }

  function startConversation(lang, initialMessage) {
    setBusy(true); clearError();
    return api("POST", "/api/public/client-conversation/start", { language: lang || "en" })
      .then(function (data) {
        state.id = data.conversation.id; state.token = data.accessToken;
        saveLocal(); renderAll(data.conversation);
        var msg = initialMessage && initialMessage.trim();
        if (!msg) { syncUrl(true); els.messageInput.focus(); return; }
        return api("POST", conversationPath("/messages"), { token: state.token, content: msg })
          .then(function (msgData) {
            renderAll(msgData.conversation);
            syncUrl(true);
            els.messageInput.focus();
          });
      })
      .finally(function () { setBusy(false); });
  }

  els.languageForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    els.startError.textContent = "";
    var checked = els.languageForm.querySelector('input[name="language"]:checked');
    var lang = checked ? checked.value : "en";
    startConversation(lang, "").catch(function (err) { els.startError.textContent = err.message || "Could not start conversation."; });
  });

  els.messageForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (state.busy || !state.id) return;
    var content = els.messageInput.value.trim();
    if (!content) return;
    clearError(); setBusy(true);
    api("POST", conversationPath("/messages"), { token: state.token, content: content })
      .then(function (data) { els.messageInput.value = ""; renderAll(data.conversation); els.messageInput.focus(); })
      .catch(function (err) { showError(err.message || "Message could not be sent. Your draft is still in the box."); })
      .finally(function () { setBusy(false); });
  });

  els.messageInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); els.messageForm.requestSubmit ? els.messageForm.requestSubmit() : els.messageForm.dispatchEvent(new Event("submit", { cancelable: true })); }
  });

  els.languageSwitch.addEventListener("change", function () {
    if (!state.id || state.busy) return;
    var lang = els.languageSwitch.value;
    clearError(); setBusy(true);
    api("POST", conversationPath("/language"), { token: state.token, language: lang })
      .then(function (data) { renderAll(data.conversation); })
      .catch(function (err) { showError(err.message || "Could not change language."); })
      .finally(function () { setBusy(false); });
  });

  els.newChatBtn.addEventListener("click", function () {
    if (state.busy) return;
    if (!window.confirm("Start a new conversation? Your existing link will remain valid if you saved it.")) return;
    state.id = null; state.token = null; state.conversation = null; clearLocal();
    history.replaceState(null, "", window.location.pathname);
    els.chatLog.textContent = ""; els.reportContent.textContent = ""; els.quotationBox.textContent = ""; els.paymentBox.textContent = "";
    show(els.chatPanel, false); show(els.reportPanel, false); show(els.introPanel, true); show(els.resumePanel, true);
    clearError();
  });

  els.resumeInfoBtn.addEventListener("click", function () {
    var url = shareUrl();
    var done = function () { els.savedNote.textContent = "Conversation link ready. Keep it private."; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { window.prompt("Copy your private conversation link:", url); });
    } else { window.prompt("Copy your private conversation link:", url); }
    syncUrl(true);
  });

  els.copyReportBtn.addEventListener("click", function () {
    var text = (els.reportContent.innerText || "").trim() + "\n\n" + (els.quotationBox.innerText || "").trim();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () {});
  });

  function quoteDecision(accepted) {
    if (!state.id || state.busy) return;
    clearError(); setBusy(true);
    api("POST", conversationPath("/quotation-acceptance"), { token: state.token, accepted: accepted })
      .then(function (data) {
        renderAll(data.conversation);
        if (accepted) {
          return api("POST", conversationPath("/mock-payment-link"), { token: state.token }).then(function (payData) {
            renderAll(payData.conversation);
          });
        }
      })
      .catch(function (err) { els.reportError.textContent = err.message || "Could not record quotation decision."; els.reportError.hidden = false; })
      .finally(function () { setBusy(false); });
  }
  els.acceptQuoteBtn.addEventListener("click", function () { quoteDecision(true); });
  els.declineQuoteBtn.addEventListener("click", function () { quoteDecision(false); });

  els.resumeForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    els.resumeError.textContent = "";
    try {
      var u = new URL(els.resumeLink.value.trim());
      var id = u.searchParams.get("c"); var token = u.searchParams.get("token");
      if (!id || !token) throw new Error("Link is missing conversation details.");
      loadConversation(id, token);
    } catch (e) { els.resumeError.textContent = "Enter the full conversation link you saved."; }
  });

  function boot() {
    refreshConfigNotice();
    var params = new URLSearchParams(window.location.search);
    var id = params.get("c"); var token = params.get("token");
    var startMsg = params.get("start");
    var startLang = params.get("lang") || "en";
    if (startMsg && (!id || !token)) {
      show(els.introPanel, false);
      startConversation(startLang, startMsg).catch(function (err) {
        show(els.chatPanel, false); show(els.reportPanel, false);
        show(els.introPanel, true); show(els.resumePanel, true);
        els.startError.textContent = err.message || "Could not start conversation.";
        history.replaceState(null, "", window.location.pathname);
      });
      return;
    }
    if (!id || !token) {
      try { var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); if (saved && saved.id && saved.token) { id = saved.id; token = saved.token; } } catch (e) {}
    }
    if (id && token) {
      loadConversation(id, token).then(function (ok) {
        if (!ok) { show(els.introPanel, true); show(els.resumePanel, true); if (window.location.search) history.replaceState(null, "", window.location.pathname); }
      });
    } else {
      show(els.introPanel, true); show(els.resumePanel, true);
    }
  }
  boot();
})();
