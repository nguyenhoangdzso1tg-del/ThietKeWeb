/* =========================================================
   ĐĂNG NHẬP GOOGLE + CHỜ ADMIN DUYỆT
   ========================================================= */
import { auth, googleProvider } from "./firebase.js";
import {
  signInWithPopup,
  signInAnonymously,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  loadProfile,
  applyTheme,
  getTheme,
  cacheProfile,
  DEFAULT_AVATAR,
  logout
} from "./app-auth.js";

const googleBtn = document.getElementById("googleBtn");
const guestBtn = document.getElementById("guestBtn");
const guestName = document.getElementById("guestName");
const loginView = document.getElementById("loginView");
const pendingView = document.getElementById("pendingView");
const pendingAvatar = document.getElementById("pendingAvatar");
const pendingName = document.getElementById("pendingName");
const pendingEmail = document.getElementById("pendingEmail");
const pendingStatus = document.getElementById("pendingStatus");
const pendingMsg = document.getElementById("pendingMsg");
const refreshBtn = document.getElementById("refreshBtn");
const logoutBtn = document.getElementById("logoutBtn");
const msg = document.getElementById("msg");
const themeToggle = document.getElementById("themeToggle");

/* ---------- Trình duyệt trong app (Zalo/FB/...): Google hay bị chặn ---------- */
function detectInAppBrowser() {
  const ua = navigator.userAgent || "";
  if (/Zalo/i.test(ua)) return "Zalo";
  if (/Messenger|FBAN|FBAV|FB_IAB/i.test(ua)) return "Messenger/Facebook";
  if (/MicroMessenger/i.test(ua)) return "WeChat";
  if (/Line\//i.test(ua)) return "LINE";
  if (/Telegram/i.test(ua)) return "Telegram";
  return "";
}
const inAppBrowser = detectInAppBrowser();

function showInAppWarning() {
  if (!inAppBrowser || !msg) return;
  setMsg(
    "Bạn đang mở web trong trình duyệt của <b>" + inAppBrowser + "</b>. " +
    "Google đăng nhập thường bị chặn popup/cookie ở đây.<br>" +
    "Bấm <b>⋯ / ⋮</b> → <b>Mở bằng Chrome/Safari</b> rồi thử lại.<br>" +
    '<button type="button" class="copy-link-btn" id="copyLinkBtn">Sao chép link này</button>',
    "error"
  );
}

if (msg) {
  msg.addEventListener("click", async (e) => {
    if (!e.target.closest("#copyLinkBtn")) return;
    try {
      await navigator.clipboard.writeText(location.href);
      e.target.textContent = "Đã sao chép ✅";
    } catch (_) {
      window.prompt("Sao chép link này:", location.href);
    }
  });
}

/* ---------- Trang sẽ quay lại sau khi đăng nhập ---------- */
function safeNext() {
  const raw = new URLSearchParams(location.search).get("next") || "";
  const file = raw.split("?")[0];
  // Chỉ cho phép file .html trong cùng thư mục, tránh chuyển hướng ra ngoài
  if (/^[a-zA-Z0-9._-]+\.html$/.test(file) && !file.startsWith(".")) {
    return raw;
  }
  return "index.html";
}

/* ---------- Thông báo ---------- */
function setMsg(text, type) {
  msg.className = "msg" + (type ? " " + type : "");
  msg.innerHTML = text || "";
}

// Thông báo lỗi lấy từ exception: luôn dùng textContent để không chèn HTML.
function setMsgPlain(text, type) {
  msg.className = "msg" + (type ? " " + type : "");
  msg.textContent = String(text || "");
}

/* ---------- Hiện giao diện ---------- */
function showLogin() {
  loginView.classList.remove("hidden");
  pendingView.classList.add("hidden");
  setMsg("");
  showInAppWarning();
}

function showPending(profile) {
  loginView.classList.add("hidden");
  pendingView.classList.remove("hidden");
  setMsg("");

  pendingAvatar.src = profile.photoURL || DEFAULT_AVATAR;
  pendingName.textContent = profile.displayName || "Người dùng";
  pendingEmail.textContent = profile.email || "";

  const rejected = profile.rejected === true;
  pendingStatus.className = "status-pill " + (rejected ? "rejected" : "pending");
  pendingStatus.innerHTML =
    window.appIcon(rejected ? "circle-xmark" : "hourglass-half") +
    " " +
    (rejected ? "Tài khoản bị từ chối" : "Chờ admin duyệt");

  pendingMsg.innerHTML = rejected
    ? "Tài khoản của bạn đã bị từ chối. Vui lòng liên hệ admin để được mở lại."
    : "Bạn đã đăng nhập thành công. Vui lòng chờ admin duyệt tài khoản và gán cơ sở.<br>Nhấn <b>Kiểm tra lại</b> sau khi admin đã duyệt.";
}

/* ---------- Điều hướng theo trạng thái ---------- */
let routing = false;
let lastUser = null;
let guestDisplayName = ""; // tên nhập ở nút "Vào nhanh bằng tài khoản Khách"

async function routeUser(user, forceRefresh) {
  if (routing) return;
  routing = true;

  try {
    if (!user) {
      lastUser = null;
      showLogin();
      return;
    }

    lastUser = user;

    // Với tài khoản Khách, onAuthStateChanged có thể chạy trước hoặc sau lần bấm
    // nút. Gắn tên vào Auth ngay trước khi đọc/tạo hồ sơ để tên không bị trễ.
    if (user.isAnonymous && guestDisplayName) {
      const desiredName = guestDisplayName;
      guestDisplayName = "";
      try {
        await updateProfile(user, { displayName: desiredName });
      } catch (e) {
        console.warn("Không lưu được tên Khách:", e);
      }
    }

    const profile = await loadProfile(user, { create: true });

    if (profile && profile.approved === true && profile.rejected !== true) {
      cacheProfile(profile);
      if (profile.theme) applyTheme(profile.theme);
      window.location.replace(safeNext());
      return;
    }

    showPending(profile || {});
  } catch (e) {
    console.error(e);
    setMsgPlain(
      "Không đọc được hồ sơ người dùng. Kiểm tra kết nối mạng và quyền Firestore. " +
        (e && e.code ? "(" + e.code + ")" : ""),
      "error"
    );
  } finally {
    routing = false;
  }
}

/* ---------- Đăng nhập Google ---------- */
googleBtn.addEventListener("click", async () => {
  if (inAppBrowser) {
    showInAppWarning();
    return;
  }

  setMsg("");
  googleBtn.disabled = true;
  const old = googleBtn.innerHTML;
  googleBtn.innerHTML =
    '<span class="spinner" aria-hidden="true"></span> Đang mở Google...';

  try {
    const result = await signInWithPopup(auth, googleProvider);
    await routeUser(result.user, true);
  } catch (e) {
    console.error(e);
    const code = e && e.code ? e.code : "";

    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      // Không dùng signInWithRedirect trên GitHub Pages/mobile:
      // nhiều trình duyệt chặn sessionStorage của authDomain -> lỗi "missing initial state".
      setMsg(
        "Trình duyệt đang chặn cửa sổ đăng nhập Google. " +
        "Hãy cho phép popup cho trang này rồi thử lại, hoặc mở trang bằng Chrome/Safari thường (không dùng trình duyệt trong app).",
        "error"
      );
      return;
    }

    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      setMsg("Bạn đã đóng cửa sổ đăng nhập Google.", "error");
    } else if (code === "auth/unauthorized-domain") {
      setMsg(
        "Tên miền chưa được Firebase cho phép. Vào Firebase Console → Authentication → Settings → Authorized domains để thêm tên miền này.",
        "error"
      );
    } else if (code === "auth/operation-not-allowed") {
      setMsg(
        "Chưa bật đăng nhập Google. Vào Firebase Console → Authentication → Sign-in method → bật Google.",
        "error"
      );
    } else {
      setMsgPlain("Đăng nhập thất bại: " + (code || "không rõ mã lỗi") + ".", "error");
    }
  } finally {
    googleBtn.disabled = false;
    googleBtn.innerHTML = old;
  }
});

/* ---------- Đăng nhập nhanh bằng tài khoản Khách (chỉ cần tên) ---------- */
if (guestName) {
  guestName.addEventListener("keydown", (e) => {
    if (e.key === "Enter") guestBtn.click();
  });
}

guestBtn.addEventListener("click", async () => {
  const name = String(guestName.value || "").trim().replace(/\s+/g, " ");
  if (!name) {
    setMsg("Nhập tên của bạn để vào bằng tài khoản Khách.", "error");
    guestName.focus();
    return;
  }
  if (name.length > 60) {
    setMsg("Tên quá dài. Vui lòng nhập tối đa 60 ký tự.", "error");
    guestName.focus();
    return;
  }

  setMsg("");
  guestBtn.disabled = true;
  const old = guestBtn.innerHTML;
  guestBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Đang vào...';
  guestDisplayName = name;

  try {
    // Nếu đang đăng nhập tài khoản khác, đăng xuất trước khi vào với tư cách Khách.
    if (auth.currentUser) await signOut(auth);
    const result = await signInAnonymously(auth);
    await routeUser(result.user, true);
  } catch (e) {
    console.error(e);
    guestDisplayName = "";
    const code = e && e.code ? e.code : "";
    if (code === "auth/operation-not-allowed") {
      setMsg(
        "Chưa bật đăng nhập ẩn danh. Vào Firebase Console → Authentication → " +
        "Sign-in method → bật Anonymous, rồi thử lại.",
        "error"
      );
    } else {
      setMsgPlain("Không vào được bằng tài khoản Khách: " + (code || "không rõ mã lỗi") + ".", "error");
    }
  } finally {
    guestBtn.disabled = false;
    guestBtn.innerHTML = old;
  }
});

/* ---------- Kiểm tra lại trạng thái duyệt ---------- */
refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  const old = refreshBtn.innerHTML;
  refreshBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Đang kiểm tra...';
  try {
    const user = auth.currentUser;
    if (!user) {
      showLogin();
      return;
    }
    routing = false; // cho phép chạy lại
    await routeUser(user, true);
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.innerHTML = old;
  }
});

/* ---------- Đăng xuất ---------- */
logoutBtn.addEventListener("click", async () => {
  await logout();
});

/* ---------- Theo dõi trạng thái đăng nhập ---------- */
onAuthStateChanged(auth, (user) => {
  routeUser(user);
});

/* ---------- Sáng / tối ---------- */
function renderThemeIcon() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  themeToggle.innerHTML = window.appIcon(dark ? "sun" : "moon");
}

themeToggle.addEventListener("click", () => {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  applyTheme(dark ? "light" : "dark");
  renderThemeIcon();
});

applyTheme(getTheme());
renderThemeIcon();
