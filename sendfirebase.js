import { db, auth } from "./firebase.js";
import { getAuthData } from "./app-auth.js";
import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

function getWeekNumber(date) {
  const d = new Date(Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

// Năm của tuần ISO (khác năm lịch ở các ngày cuối/cận đầu năm).
function getWeekYear(date) {
  const d = new Date(Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  return d.getUTCFullYear();
}

function normalizeBuoi(value) {
  const s = String(value || "").trim().toLowerCase();
  return s.includes("chiều") || s.includes("chieu") ? "chieu" : "sang";
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "vp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 12);
}

// "YYYY-MM-DD" → Date theo giờ LOCAL; từ chối ngày sai/không tồn tại.
// KHÔNG dùng ngày hôm nay làm giá trị dự phòng.
function parseDateOnly(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
  if (!m) throw new Error("Ngày phải có dạng YYYY-MM-DD.");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (
    isNaN(dt.getTime()) ||
    dt.getFullYear() !== y ||
    dt.getMonth() !== mo - 1 ||
    dt.getDate() !== d
  ) {
    throw new Error("Ngày không hợp lệ.");
  }
  return dt;
}

// Kiểm tra trùng với dữ liệu ĐÃ GỬI trong cùng ngày (1 truy vấn coso+ngay).
export async function hasSentViolation({ coso, ngay, maSV, buoi }) {
  if (!coso || !ngay || !maSV) return false;
  const snap = await getDocs(
    query(
      collection(db, "violations"),
      where("coso", "==", coso),
      where("ngay", "==", ngay)
    )
  );
  const b = normalizeBuoi(buoi);
  return snap.docs.some((d) => {
    const v = d.data() || {};
    return String(v.maSV || "") === String(maSV) &&
      normalizeBuoi(v.buoi) === b;
  });
}

export async function sendViolations(violationList) {
  const BATCH = 400; // Firestore giới hạn 500 thao tác / nhóm
  const data = await getAuthData();
  const profile = data && data.profile;
  if (!profile || !profile.coso) {
    throw new Error("Chưa xác định được cơ sở của tài khoản đang đăng nhập.");
  }
  // Tài khoản Khách có email ảo g_...@guest.local, vẫn khớp rules như email thường.
  const email = (auth.currentUser && auth.currentUser.email) || profile.email || "";
  const nguoiNhap = profile.displayName || email || "Người dùng";

  // Gửi theo lô; lô nào commit THÀNH CÔNG thì mới xóa khỏi danh sách local.
  // Mỗi dòng có id cố định → gửi lại không tạo trùng.
  let rowIndex = 0;
  while (violationList.length > 0) {
    const chunk = violationList.slice(0, BATCH);
    const batch = writeBatch(db);

    // Nếu id đã tồn tại (lần gửi trước commit xong nhưng chưa kịp xóa local),
    // bỏ qua để không ghi đè/không bị rules update (chỉ admin) chặn.
    const existingIds = new Set();
    const dayKeys = new Set(
      chunk.map((v) => String(v["Ngày"] || "").trim()).filter(Boolean)
    );
    for (const ngay of dayKeys) {
      const snap = await getDocs(
        query(
          collection(db, "violations"),
          where("coso", "==", profile.coso),
          where("ngay", "==", ngay)
        )
      );
      snap.forEach((d) => existingIds.add(d.id));
    }

    let pendingWrites = 0;
    let offset = 0;
    for (const v of chunk) {
      const ngay = String(v["Ngày"] || "").trim();
      let dt;
      try {
        dt = parseDateOnly(ngay);
      } catch (e) {
        throw new Error("Dòng thứ " + (rowIndex + offset + 1) + ": " + e.message);
      }
      offset++;

      const id = String(v.id || "").trim() || makeId();
      v.id = id; // giữ lại để lần gửi sau không đổi id
      if (existingIds.has(id)) continue;

      const buoi = normalizeBuoi(v["Buổi"]);
      batch.set(doc(db, "violations", id), {
        maSV: v["Mã SV"],
        hoTen: v["Họ tên"],
        lop: v["Lớp"],
        khoaHoc: v["Khóa"],
        khoa: v["Khoa"],
        ngay,

        buoi,
        vipham: v["Vi phạm"],

        createdAt: serverTimestamp(),

        // ✅ PHÂN LOẠI ĐÚNG (dùng cho lịch vi phạm)
        year: dt.getFullYear(),
        month: dt.getMonth() + 1,
        day: dt.getDate(),
        week: getWeekNumber(dt),
        weekYear: getWeekYear(dt),
        dateKey: ngay,
        // Tên hiển thị để đọc cho dễ; email là trường duy nhất rules tin cậy.
        nguoiNhap,
        nguoiNhapEmail: email,
        coso: profile.coso
      });
      pendingWrites++;
    }

    if (pendingWrites > 0) await batch.commit();
    violationList.splice(0, chunk.length); // đã gửi chắc chắn → gỡ khỏi danh sách local
    rowIndex += chunk.length;
  }
}
