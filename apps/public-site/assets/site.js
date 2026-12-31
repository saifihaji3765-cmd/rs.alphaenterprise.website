(function () {
  "use strict";

  var CFG = (typeof window !== "undefined" && window.ACOS_CONFIG) || {};
  var hasRemoteApi = Boolean(String(CFG.apiUrl || CFG.ceoApiUrl || "").trim());

  function $(id) { return document.getElementById(id); }

  var year = $("year");
  if (year) year.textContent = String(new Date().getFullYear());

  // The API-served same-origin preview cannot serve a separate /contact route
  // (the server owns that routing), so it uses the contact view on /site.
  // The Netlify build serves /contact.html through its /contact redirect.
  var contactHref = hasRemoteApi ? "/contact" : "/site?page=contact";
  var contactLinks = document.querySelectorAll("[data-contact-link]");
  for (var i = 0; i < contactLinks.length; i++) {
    contactLinks[i].setAttribute("href", contactHref);
  }

  var params = new URLSearchParams(window.location.search);
  if (params.get("page") === "contact" && document.body && document.body.classList.contains("site-home")) {
    document.body.classList.add("contact-route");
    document.title = "Contact | RS ALPHA ENTERPRISE";
  }

  var quick = $("quickStartForm");
  if (quick) {
    quick.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var messageEl = $("quickStartMessage");
      var langEl = $("quickStartLanguage");
      var message = messageEl ? messageEl.value.trim() : "";
      if (!message) {
        if (messageEl) messageEl.focus();
        return;
      }
      var lang = langEl ? langEl.value : "en";
      window.location.href = "/client-conversation?start=" + encodeURIComponent(message) + "&lang=" + encodeURIComponent(lang);
    });
  }

  var contact = $("contactForm");
  if (contact) {
    contact.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var nameEl = $("contactName");
      var emailEl = $("contactEmail");
      var whatsappEl = $("contactWhatsapp");
      var requirementEl = $("contactRequirement");
      var langEl = $("contactLanguage");
      var name = nameEl ? nameEl.value.trim() : "";
      var email = emailEl ? emailEl.value.trim() : "";
      var whatsapp = whatsappEl ? whatsappEl.value.trim() : "";
      var requirement = requirementEl ? requirementEl.value.trim() : "";
      if (!name || !email || !requirement) {
        var firstMissing = !name ? nameEl : !email ? emailEl : requirementEl;
        if (firstMissing) firstMissing.focus();
        return;
      }
      var lines = [
        "New project enquiry",
        "Name: " + name,
        "Email: " + email,
        "WhatsApp: " + (whatsapp || "Not provided"),
        "",
        "Project requirement:",
        requirement,
      ];
      var lang = langEl ? langEl.value : "en";
      window.location.href = "/client-conversation?start=" + encodeURIComponent(lines.join("\n")) + "&lang=" + encodeURIComponent(lang);
    });
  }
})();
