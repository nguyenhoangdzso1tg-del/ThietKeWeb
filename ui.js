/* UI dùng chung: toast + modal xác nhận (không dùng alert/confirm của trình duyệt) */
(function () {
  if (!document.getElementById("uiStyles")) {
    const style = document.createElement("style");
    style.id = "uiStyles";
    style.textContent =
      "@keyframes uiToastIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}";
    document.head.appendChild(style);
  }

  let toastHost = null;
  let confirmHost = null;

  function ensureToastHost() {
    if (toastHost && toastHost.isConnected) return toastHost;
    toastHost = document.createElement("div");
    toastHost.id = "uiToastHost";
    toastHost.setAttribute("aria-live", "polite");
    toastHost.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:9999;display:flex;flex-direction:column;gap:8px;max-width:min(92vw,380px);";
    document.body.appendChild(toastHost);
    return toastHost;
  }

  window.uiToast = function uiToast(message, type, ms) {
    type = type || "info";
    ms = ms || 3500;
    try {
      const host = ensureToastHost();
      const el = document.createElement("div");
      const colors = {
        info: "#0f172a",
        success: "#15803d",
        error: "#b91c1c",
        warn: "#b45309"
      };
      el.className = "ui-toast ui-toast-" + type;
      el.setAttribute("role", type === "error" ? "alert" : "status");
      el.textContent = String(message || "");
      el.style.cssText =
        "padding:11px 14px;border-radius:12px;color:#fff;background:" +
        (colors[type] || colors.info) +
        ";box-shadow:0 8px 24px rgba(15,23,42,.28);font-size:14px;line-height:1.45;" +
        "animation:uiToastIn .18s ease-out;";
      host.appendChild(el);
      window.setTimeout(function () {
        el.style.opacity = "0";
        el.style.transform = "translateY(6px)";
        el.style.transition = "opacity .2s ease, transform .2s ease";
        window.setTimeout(function () { el.remove(); }, 220);
      }, ms);
      return el;
    } catch (e) {
      console.warn("[uiToast]", message, e);
      return null;
    }
  };

  window.uiConfirm = function uiConfirm(message, options) {
    options = options || {};
    return new Promise(function (resolve) {
      try {
        if (confirmHost && confirmHost.isConnected) confirmHost.remove();

        const host = document.createElement("div");
        confirmHost = host;
        host.className = "ui-confirm-overlay";
        host.style.cssText =
          "position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;" +
          "padding:20px;background:rgba(15,23,42,.55);backdrop-filter:blur(4px);";

        const box = document.createElement("div");
        box.className = "ui-confirm-box";
        box.setAttribute("role", "dialog");
        box.setAttribute("aria-modal", "true");
        box.setAttribute("aria-labelledby", "uiConfirmTitle");
        box.style.cssText =
          "width:min(100%,420px);background:#fff;border-radius:16px;padding:20px;" +
          "box-shadow:0 24px 60px rgba(15,23,42,.35);font-family:inherit;color:#0f172a;";

        const title = document.createElement("h3");
        title.id = "uiConfirmTitle";
        title.textContent = options.title || "Xác nhận";
        title.style.cssText = "margin:0 0 10px;font-size:18px;font-weight:700;";

        const body = document.createElement("p");
        body.textContent = String(message || "");
        body.style.cssText = "margin:0 0 18px;font-size:14px;line-height:1.55;color:#334155;white-space:pre-line;";

        const actions = document.createElement("div");
        actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;";

        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = options.cancelText || "Hủy";
        cancel.className = "ui-confirm-cancel";
        cancel.style.cssText =
          "padding:8px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;cursor:pointer;";

        const ok = document.createElement("button");
        ok.type = "button";
        ok.textContent = options.okText || "Xác nhận";
        ok.className = "ui-confirm-ok";
        ok.style.cssText =
          "padding:8px 14px;border-radius:10px;border:none;background:" +
          (options.danger ? "#dc2626" : "#2563eb") +
          ";color:#fff;cursor:pointer;font-weight:600;";

        function done(value) {
          document.removeEventListener("keydown", onKey);
          if (host.isConnected) host.remove();
          if (confirmHost === host) confirmHost = null;
          resolve(value);
        }
        function onKey(e) {
          if (e.key === "Escape") done(false);
          if (e.key === "Enter") done(true);
        }

        cancel.onclick = function () { done(false); };
        ok.onclick = function () { done(true); };
        host.onclick = function (e) { if (e.target === host) done(false); };
        document.addEventListener("keydown", onKey);

        actions.append(cancel, ok);
        box.append(title, body, actions);
        host.appendChild(box);
        document.body.appendChild(host);
        ok.focus();
      } catch (e) {
        console.warn("[uiConfirm]", message, e);
        resolve(false);
      }
    });
  };
})();
