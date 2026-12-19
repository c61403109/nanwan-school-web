// === Firebase 雲端資料庫初始化 ===
const firebaseConfig = {
    apiKey: "AIzaSyDwfXyfdWGuAaqnPxg7T0NjVgEVggsnn3M",
    authDomain: "nanwan-school-web.firebaseapp.com",
    projectId: "nanwan-school-web",
    storageBucket: "nanwan-school-web.firebasestorage.app",
    messagingSenderId: "324105837993",
    appId: "1:324105837993:web:9bbbc20e4757de3dfb38b8"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const siteDocRef = db.collection("nanwanSite").doc("data");
const photosColRef = db.collection("nanwanPhotos"); // 獨立照片集合，防 1MB 單檔塞爆
const cloudStatusEl = document.getElementById("cloud-status");

// === 角色與帳號密碼安全驗證 (SHA-256) ===
const TEACHER_DEFAULT_PASS_B64 = "dGVhY2hlcjIwMjY=";
const TEACHER_ROLE_MAP = {
    teacher_1d: { defaultUser: "class1d", className: "一年丁班", classIndex: 0 },
    teacher_2d: { defaultUser: "class2d", className: "二年丁班", classIndex: 1 },
    teacher_3e: { defaultUser: "class3e", className: "三年戊班", classIndex: 2 },
    teacher_4e: { defaultUser: "class4e", className: "四年戊班", classIndex: 3 },
    teacher_5e: { defaultUser: "class5e", className: "五年戊班", classIndex: 4 },
    teacher_6f: { defaultUser: "class6f", className: "六年己班", classIndex: 5 }
};

let authCredentials = {
    admin: { user: "admin", passHash: null },
    proxy: { user: "proxy", passHash: null },
    teacher_1d: { user: "class1d", passHash: null },
    teacher_2d: { user: "class2d", passHash: null },
    teacher_3e: { user: "class3e", passHash: null },
    teacher_4e: { user: "class4e", passHash: null },
    teacher_5e: { user: "class5e", passHash: null },
    teacher_6f: { user: "class6f", passHash: null }
};

async function sha256(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

const CLASS_FILTERS = ["全部", "全校性建議", "一年丁班", "二年丁班", "三年戊班", "四年戊班", "五年戊班", "六年己班"];

// === 浮動提示框 (Toast) ===
function showToast(message, type = "success") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = "0"; toast.style.transition = "opacity 0.3s";
        setTimeout(() => toast.remove(), 300);
    }, 2400);
}

// === 一鍵複製文字到剪貼簿 ===
function copyText(text, successMsg = "📋 已複製！可直接貼到 LINE 群組") {
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => showToast(successMsg, "success"));
    } else {
        const ta = document.createElement("textarea");
        ta.value = text; document.body.appendChild(ta); ta.select();
        document.execCommand("copy"); ta.remove();
        showToast(successMsg, "success");
    }
}

// === 直接跳轉至 LINE 選擇分享對象畫面 ===
function shareToLineApp(text) {
    const lineUrl = `https://line.me/R/share?text=${encodeURIComponent(text)}`;
    window.open(lineUrl, "_blank", "noopener,noreferrer");
}

// === 通用自訂彈出視窗 (Modal) ===
let modalConfirmHandler = null;
function openAppModal(title, bodyHTML, onConfirm, confirmText = "確認儲存") {
    document.getElementById("app-modal-title").textContent = title;
    document.getElementById("app-modal-body").innerHTML = bodyHTML;
    const btn = document.getElementById("app-modal-confirm");
    btn.textContent = confirmText;
    modalConfirmHandler = onConfirm;
    btn.onclick = () => { if (modalConfirmHandler) modalConfirmHandler(); };
    document.getElementById("app-modal").classList.add("open");
}
function closeAppModal(e) { if (e.target.id === "app-modal") forceCloseAppModal(); }
function forceCloseAppModal() { document.getElementById("app-modal").classList.remove("open"); modalConfirmHandler = null; }

// === 專屬留言者身分編號 ===
let myVisitorId = localStorage.getItem("nanwanVisitorId");
if (!myVisitorId) {
    myVisitorId = "user_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9);
    localStorage.setItem("nanwanVisitorId", myVisitorId);
}

// === 預設資料 ===
const defaultNews = [
    { date: "2026-12-17", tag: "重要", isHot: true, pinned: true, text: "下週四舉行「墾丁夏都用餐禮儀學習」活動，請穿著整齊服裝。" },
    { date: "2026-12-10", tag: "活動", isHot: false, pinned: false, text: "跳蚤市場義賣活動圓滿落幕，感謝所有家長與師生熱情參與！" },
    { date: "2026-12-01", tag: "公告", isHot: false, pinned: false, text: "本學期健康檢查複檢單請於截止日前交回健康中心。" }
];
const defaultCalendar = "• 週二：低年級多元文化體驗活動\n• 週三：穿著學校團體服\n• 週五：課後社團正常上課";
const defaultForms = [{ title: "📄 學生請假單下載 (PDF)", url: "#" }, { title: "📄 本學期行事曆一覽表", url: "#" }];
const defaultInfoLinks = [
    { title: "📚 適合低年級的線上閱讀資源與繪本推薦", url: "#" },
    { title: "🛡️ 兒童網路安全與健康護眼宣導", url: "#" },
    { title: "🚌 恆春半島親子週末好去處指南", url: "#" }
];
const defaultAlbums = [
    { id: 1, name: "一年丁班", desc: "記錄一年級新生學習與活力點滴", cover: "", coverPos: "50% 50%", folders: [] },
    { id: 2, name: "二年丁班", desc: "探索世界與快樂成長每一天", cover: "", coverPos: "50% 50%", folders: [] },
    { id: 3, name: "三年戊班", desc: "合作學習與多元體驗活動剪影", cover: "", coverPos: "50% 50%", folders: [] },
    { id: 4, name: "四年戊班", desc: "在地文化探索與團隊挑戰紀錄", cover: "", coverPos: "50% 50%", folders: [] },
    { id: 5, name: "五年戊班", desc: "高年級自主學習與精彩活動", cover: "", coverPos: "50% 50%", folders: [] },
    { id: 6, name: "六年己班", desc: "畢業前夕的珍貴回憶與榮耀", cover: "", coverPos: "50% 50%", folders: [] }
];
const defaultSchoolContact = {
    address: "屏東縣恆春鎮南灣路仁愛巷87號",
    phone: "08-8895590",
    mapUrl: "https://www.google.com/maps/search/?api=1&query=屏東縣恆春鎮南灣路仁愛巷87號"
};

// === 狀態變數 ===
let newsList = defaultNews;
let calendarText = defaultCalendar;
let formLinks = defaultForms;
let infoLinks = defaultInfoLinks;
let albums = defaultAlbums;
let feedbacks = [];
let honorPhotos = [];
let videoList = [];
let savedBanner = null;
let schoolContact = defaultSchoolContact;

let currentVideoIndex = 0;
let isVideoListExpanded = false;
let currentFeedbackFilter = "全部";
let currentRole = null;
let currentClassIndex = null;
let currentFolderIndex = null;
let selectedPhotoIndices = new Set();
let lightboxItems = [];
let lightboxIndex = 0;

// DOM 元素
const albumViewEl = document.getElementById("album-view");
const breadcrumbEl = document.getElementById("album-breadcrumb");
const loginBtn = document.getElementById("btn-login");
const authStatusEl = document.getElementById("auth-status");
const adminBannerEl = document.getElementById("admin-banner");
const adminBannerTextEl = document.getElementById("admin-banner-text");
const adminBannerActionsEl = document.querySelector(".admin-banner-actions");
const feedbackForm = document.getElementById("feedback-form");
const feedbackListEl = document.getElementById("feedback-list");
const feedbackListTitleEl = document.getElementById("feedback-list-title");
const videoDisplayEl = document.getElementById("video-display");
const honorDisplayEl = document.getElementById("honor-display");
const siteHeader = document.getElementById("site-header");
const resetBannerBtn = document.getElementById("btn-reset-banner");

// === 權限判斷 ===
function isSuperAdmin() { return currentRole === "admin" || currentRole === "proxy"; }
function isTeacher() { return Boolean(currentRole && TEACHER_ROLE_MAP[currentRole]); }
function hasAdminPermission() { return isSuperAdmin(); }
function isLoggedInAny() { return isSuperAdmin() || isTeacher(); }
function canManageClass(classIndex) {
    if (isSuperAdmin()) return true;
    if (isTeacher() && TEACHER_ROLE_MAP[currentRole].classIndex === classIndex) return true;
    return false;
}
function canManageFeedback(targetClass) {
    if (isSuperAdmin()) return true;
    if (isTeacher() && TEACHER_ROLE_MAP[currentRole].className === targetClass) return true;
    return false;
}
function getRoleLabel() {
    if (currentRole === "admin") return "管理者";
    if (currentRole === "proxy") return "代理管理者";
    if (isTeacher()) return `${TEACHER_ROLE_MAP[currentRole].className}導師`;
    return "";
}

// === 圖片自動壓縮 ===
function compressImage(file, maxWidth = 900, quality = 0.72) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement("canvas");
                let w = img.width, h = img.height;
                if (w > maxWidth) { h = Math.round((h * maxWidth) / w); w = maxWidth; }
                canvas.width = w; canvas.height = h;
                canvas.getContext("2d").drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// === 將 Base64 圖片二次壓縮為輕量縮圖 ===
function shrinkDataUrl(dataUrl, maxWidth = 480, quality = 0.6) {
    return new Promise((resolve) => {
        if (!dataUrl || !dataUrl.startsWith("data:image")) return resolve(dataUrl);
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement("canvas");
            let w = img.width, h = img.height;
            if (w > maxWidth) { h = Math.round((h * maxWidth) / w); w = maxWidth; }
            canvas.width = w; canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

// === 雲端即時同步儲存 ===
async function saveToCloud(partialData, toastMsg = "☁️ 已同步至雲端！") {
    try {
        await siteDocRef.set(partialData, { merge: true });
        if (cloudStatusEl) { cloudStatusEl.textContent = "☁️ 雲端即時同步中"; cloudStatusEl.style.color = "#2e7d32"; }
        if (toastMsg) showToast(toastMsg, "success");
    } catch (e) {
        console.error(e);
        if (cloudStatusEl) { cloudStatusEl.textContent = "⚠️ 雲端連線異常"; cloudStatusEl.style.color = "#c62828"; }
        showToast("⚠️ 雲端儲存失敗，請檢查 Firestore 設定", "error");
    }
}

// 存檔前自動剝離 folder.photos，避免單一文件超過 Firebase 1MB 上限
const saveData = async (m) => {
    const lightweightAlbums = await Promise.all(albums.map(async (a) => {
        const cleanCover = a.cover && a.cover.length > 80000 ? await shrinkDataUrl(a.cover, 500, 0.62) : (a.cover || "");
        const cleanFolders = await Promise.all((a.folders || []).map(async (fd) => {
            let rawThumb = fd.thumb || (fd.photos && fd.photos[0] ? fd.photos[0].dataUrl : "");
            const cleanThumb = rawThumb && rawThumb.length > 60000 ? await shrinkDataUrl(rawThumb, 420, 0.58) : rawThumb;
            return {
                name: fd.name,
                photoCount: fd.photoCount !== undefined ? fd.photoCount : (fd.photos ? fd.photos.length : 0),
                thumb: cleanThumb,
                thumbPos: fd.thumbPos || "50% 50%"
            };
        }));
        return {
            id: a.id,
            name: a.name,
            desc: a.desc,
            cover: cleanCover,
            coverPos: a.coverPos || "50% 50%",
            folders: cleanFolders
        };
    }));
    return saveToCloud({ albums: lightweightAlbums }, m);
};

const saveNews = (m) => saveToCloud({ newsList }, m);
const saveForms = (m) => saveToCloud({ formLinks }, m);
const saveInfoLinks = (m) => saveToCloud({ infoLinks }, m);
const saveFeedbacks = (m) => saveToCloud({ feedbacks }, m);
const saveHonorPhotos = (m) => saveToCloud({ honorPhotos }, m);
const saveVideoList = (m) => saveToCloud({ videoList }, m);

async function saveFolderPhotosToSubCol(classId, folderIdx, photos) {
    await photosColRef.doc(`c${classId}_f${folderIdx}`).set({ photos, updatedAt: Date.now() });
}
async function loadFolderPhotosFromSubCol(classId, folderIdx) {
    const snap = await photosColRef.doc(`c${classId}_f${folderIdx}`).get();
    return snap.exists ? (snap.data().photos || []) : null;
}

// === 監聽 Firebase 即時更新 ===
siteDocRef.onSnapshot((doc) => {
    if (cloudStatusEl) { cloudStatusEl.textContent = "☁️ 雲端即時同步中"; cloudStatusEl.style.color = "#2e7d32"; }
    if (doc.exists) {
        const d = doc.data();
        if (d.newsList) newsList = d.newsList;
        if (d.calendarText !== undefined) calendarText = d.calendarText;
        if (d.formLinks) formLinks = d.formLinks;
        if (d.infoLinks) infoLinks = d.infoLinks;
        if (d.albums) albums = d.albums;
        if (d.feedbacks) feedbacks = d.feedbacks;
        if (d.honorPhotos) honorPhotos = d.honorPhotos;
        if (d.videoList) videoList = d.videoList;
        if (d.headerBanner !== undefined) savedBanner = d.headerBanner;
        if (d.schoolContact) schoolContact = d.schoolContact;
        if (d.authCredentials) {
            authCredentials = { ...authCredentials, ...d.authCredentials };
        } else if (d.passwordHashes) {
            if (d.passwordHashes.admin) authCredentials.admin.passHash = d.passwordHashes.admin;
            if (d.passwordHashes.proxy) authCredentials.proxy.passHash = d.passwordHashes.proxy;
        }
    } else {
        saveToCloud({ newsList, calendarText, formLinks, infoLinks, albums, feedbacks, honorPhotos, videoList, schoolContact }, "");
    }
    renderAll();
}, () => {
    if (cloudStatusEl) { cloudStatusEl.textContent = "⚠️ 請先開啟 Firestore"; cloudStatusEl.style.color = "#e65100"; }
});

function renderAll() {
    renderNews(); renderCalendarAndForms(); renderInfoLinks(); render();
    renderFeedbackFilters(); renderFeedbackList(); renderVideo(); renderHonorPhotos();
    renderFooterInfo(); applyBanner(savedBanner);
}

// === 一鍵備份與還原 JSON ===
function exportBackupJSON() {
    if (!ensureLoggedIn()) return;
    const backup = { exportedAt: new Date().toISOString(), newsList, calendarText, formLinks, infoLinks, albums, feedbacks, honorPhotos, videoList, headerBanner: savedBanner, schoolContact };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `nanwan-school-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    showToast("💾 備份檔案已下載至電腦！", "success");
}
function triggerImportBackup() {
    if (!ensureLoggedIn()) return;
    const input = document.createElement("input"); input.type = "file"; input.accept = ".json";
    input.onchange = (ev) => {
        const file = ev.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (!confirm("確定要用這份備份檔覆蓋目前的雲端資料嗎？")) return;
                if (data.newsList) newsList = data.newsList;
                if (data.calendarText !== undefined) calendarText = data.calendarText;
                if (data.formLinks) formLinks = data.formLinks;
                if (data.infoLinks) infoLinks = data.infoLinks;
                if (data.albums) albums = data.albums;
                if (data.feedbacks) feedbacks = data.feedbacks;
                if (data.honorPhotos) honorPhotos = data.honorPhotos;
                if (data.videoList) videoList = data.videoList;
                if (data.headerBanner !== undefined) savedBanner = data.headerBanner;
                if (data.schoolContact) schoolContact = data.schoolContact;
                saveData("📂 已成功還原備份並同步！");
                saveToCloud({ newsList, calendarText, formLinks, infoLinks, feedbacks, honorPhotos, videoList, headerBanner: savedBanner, schoolContact }, "");
                renderAll();
            } catch { showToast("❌ 備份檔格式錯誤！", "error"); }
        };
        reader.readAsText(file);
    };
    input.click();
}

// === 帳號＋密碼登入驗證 ===
function ensureLoggedIn() {
    if (isSuperAdmin()) return true;
    openLoginModal();
    return false;
}
function ensureCanManageClass(classIndex) {
    if (canManageClass(classIndex)) return true;
    if (isLoggedInAny()) {
        showToast("⚠️ 權限不足：只能管理自己班級的相簿喔！", "warning");
        return false;
    }
    openLoginModal();
    return false;
}
function openLoginModal() {
    openAppModal("🔐 校園後台登入（管理員 / 導師）", `
        <div class="modal-field">
            <label>帳號：</label>
            <input type="text" id="modal-user-input" placeholder="請輸入帳號" autocomplete="off">
        </div>
        <div class="modal-field">
            <label>密碼：</label>
            <input type="password" id="modal-pwd-input" placeholder="請輸入密碼" autocomplete="new-password">
        </div>
    `, async () => {
        const user = document.getElementById("modal-user-input").value.trim();
        const pwd = document.getElementById("modal-pwd-input").value;
        if (!user || !pwd) return showToast("⚠️ 請同時輸入帳號與密碼", "warning");
        const h = await sha256(pwd);

        const adminUserOk = user === (authCredentials.admin?.user || "admin");
        const adminPassOk = authCredentials.admin?.passHash ? h === authCredentials.admin.passHash : pwd === atob("bmFud2FuMjAyNg==");
        if (adminUserOk && adminPassOk) { forceCloseAppModal(); setLoginRole("admin"); return; }

        const proxyUserOk = user === (authCredentials.proxy?.user || "proxy");
        const proxyPassOk = authCredentials.proxy?.passHash ? h === authCredentials.proxy.passHash : pwd === atob("YWdlbnQyMDI2");
        if (proxyUserOk && proxyPassOk) { forceCloseAppModal(); setLoginRole("proxy"); return; }

        for (const [roleKey, meta] of Object.entries(TEACHER_ROLE_MAP)) {
            const cred = authCredentials[roleKey] || { user: meta.defaultUser, passHash: null };
            const userOk = user === (cred.user || meta.defaultUser);
            const passOk = cred.passHash ? h === cred.passHash : pwd === atob(TEACHER_DEFAULT_PASS_B64);
            if (userOk && passOk) { forceCloseAppModal(); setLoginRole(roleKey); return; }
        }

        showToast("❌ 帳號或密碼錯誤，請再試一次", "error");
    }, "登入");
    setTimeout(() => document.getElementById("modal-user-input")?.focus(), 100);
}

// === 修改密碼 ===
function openChangePasswordModal() {
    if (!isLoggedInAny()) return openLoginModal();
    if (isTeacher()) {
        const label = getRoleLabel();
        openAppModal(`🔑 修改「${label}」密碼`, `
            <div class="modal-field">
                <label>輸入新密碼（至少 6 碼）：</label>
                <input type="password" id="m-pwd-new" placeholder="請輸入新密碼" autocomplete="new-password">
            </div>
            <div class="modal-field">
                <label>再次確認新密碼：</label>
                <input type="password" id="m-pwd-confirm" placeholder="請再次輸入新密碼" autocomplete="new-password">
            </div>
        `, async () => {
            const newPwd = document.getElementById("m-pwd-new").value.trim();
            const confirmPwd = document.getElementById("m-pwd-confirm").value.trim();
            if (newPwd.length < 6) return showToast("⚠️ 新密碼請至少輸入 6 個字元", "warning");
            if (newPwd !== confirmPwd) return showToast("⚠️ 兩次輸入的密碼不一致", "warning");
            const newHash = await sha256(newPwd);
            if (!authCredentials[currentRole]) authCredentials[currentRole] = { user: TEACHER_ROLE_MAP[currentRole].defaultUser, passHash: null };
            authCredentials[currentRole].passHash = newHash;
            await saveToCloud({ authCredentials }, "🔑 您的密碼已更新並同步至雲端！");
            forceCloseAppModal();
        });
        return;
    }

    openAppModal("🔑 修改管理帳號與密碼", `
        <div class="modal-field">
            <label>要修改哪一組身分？</label>
            <select id="m-pwd-role">
                <option value="admin">管理者</option>
                <option value="proxy">代理管理者</option>
            </select>
        </div>
        <div class="modal-field">
            <label>新帳號（留空則保留原帳號）：</label>
            <input type="text" id="m-user-new" placeholder="請輸入新帳號" autocomplete="off">
        </div>
        <div class="modal-field">
            <label>新密碼（至少 6 碼）：</label>
            <input type="password" id="m-pwd-new" placeholder="請輸入新密碼" autocomplete="new-password">
        </div>
    `, async () => {
        const role = document.getElementById("m-pwd-role").value;
        const newUser = document.getElementById("m-user-new").value.trim();
        const newPwd = document.getElementById("m-pwd-new").value.trim();
        if (newPwd.length < 6) return showToast("⚠️ 新密碼請至少輸入 6 個字元", "warning");
        const newHash = await sha256(newPwd);
        if (!authCredentials[role]) authCredentials[role] = { user: role, passHash: null };
        if (newUser) authCredentials[role].user = newUser;
        authCredentials[role].passHash = newHash;
        await saveToCloud({ authCredentials }, "🔑 帳號與密碼已安全更新並同步至雲端！");
        forceCloseAppModal();
    });
}

// === 後台專屬：還原導師密碼 ===
function openResetTeacherPasswordModal() {
    if (!ensureLoggedIn()) return;
    const optionsHTML = Object.entries(TEACHER_ROLE_MAP)
        .map(([k, v]) => `<option value="${k}">${v.className}導師</option>`)
        .join("");
    openAppModal("🔄 還原導師預設密碼", `
        <div class="modal-field">
            <label>選擇要還原的班級導師：</label>
            <select id="m-reset-role">
                ${optionsHTML}
                <option value="ALL">⚠️ 全部六個班級導師一次還原</option>
            </select>
        </div>
        <p style="font-size:0.9rem; color:#555; line-height:1.5;">
            還原後，密碼將會重設為預設密碼，導師登入後可隨時自行修改成新密碼。
        </p>
    `, async () => {
        const target = document.getElementById("m-reset-role").value;
        if (target === "ALL") {
            if (!confirm("確定要把全部六個班級導師的密碼都還原嗎？")) return;
            for (const [k, v] of Object.entries(TEACHER_ROLE_MAP)) {
                authCredentials[k] = { user: authCredentials[k]?.user || v.defaultUser, passHash: null };
            }
            await saveToCloud({ authCredentials }, "🔄 已將全部六位導師密碼還原為預設值！");
        } else {
            const meta = TEACHER_ROLE_MAP[target];
            authCredentials[target] = { user: authCredentials[target]?.user || meta.defaultUser, passHash: null };
            await saveToCloud({ authCredentials }, `🔄 已還原「${meta.className}導師」密碼為預設值！`);
        }
        forceCloseAppModal();
    }, "確認還原");
}

function logoutAdmin() { setLoginRole(null); showToast("已登出系統", "warning"); }
function setLoginRole(role) {
    currentRole = role;
    selectedPhotoIndices.clear();
    const superAdmin = isSuperAdmin();
    const anyLogin = isLoggedInAny();

    loginBtn.textContent = anyLogin ? `🔓 登出（${getRoleLabel()}）` : "🔐 管理者 / 導師登入";
    loginBtn.classList.toggle("logged-in", anyLogin);
    adminBannerEl.style.display = anyLogin ? "flex" : "none";

    if (adminBannerActionsEl) {
        if (superAdmin) {
            adminBannerActionsEl.innerHTML = `
                <button class="btn-small" onclick="openChangePasswordModal()">🔑 修改密碼</button>
                <button class="btn-small" onclick="openResetTeacherPasswordModal()">🔄 導師密碼還原</button>
                <button class="btn-small" onclick="exportBackupJSON()">💾 下載備份</button>
                <button class="btn-small" onclick="triggerImportBackup()">📂 還原備份</button>
                <button class="btn-danger" onclick="logoutAdmin()">🔓 登出</button>
            `;
        } else if (isTeacher()) {
            adminBannerActionsEl.innerHTML = `
                <button class="btn-small" onclick="openChangePasswordModal()">🔑 修改我的密碼</button>
                <button class="btn-danger" onclick="logoutAdmin()">🔓 登出</button>
            `;
        }
    }

    if (superAdmin) {
        adminBannerTextEl.textContent = `✅ 「${getRoleLabel()}」全站管理模式啟用中`;
        authStatusEl.textContent = `✅ 已進入「${getRoleLabel()}」模式，您可管理全站公告、相簿與導師密碼。`;
        authStatusEl.style.color = "#2e7d32";
        showToast(`👋 歡迎「${getRoleLabel()}」登入！`, "success");
    } else if (isTeacher()) {
        const clsName = TEACHER_ROLE_MAP[role].className;
        adminBannerTextEl.textContent = `✅ 「${clsName}導師」模式（可管理本班相簿與留言）`;
        authStatusEl.textContent = `✅ 歡迎「${clsName}導師」，您可以直接點入「${clsName}」上傳照片或回覆本班留言。`;
        authStatusEl.style.color = "#2e7d32";
        showToast(`👋 歡迎「${clsName}導師」登入！`, "success");
    } else {
        authStatusEl.textContent = "※ 點選班級即可進入瀏覽照片；若需上傳或管理，請從左側導覽欄登入。";
        authStatusEl.style.color = "#555";
    }
    ["btn-add-news", "btn-edit-calendar", "btn-add-form", "btn-add-info"].forEach(id => {
        document.getElementById(id).style.display = superAdmin ? "inline-block" : "none";
    });
    renderAll();
}

// === 1. 最新消息 ===
function renderNews() {
    const el = document.getElementById("news-list");
    const kw = (document.getElementById("news-search")?.value || "").trim().toLowerCase();
    const isAdmin = isSuperAdmin();
    let list = newsList.map((n, idx) => ({ n, idx }))
        .filter(({ n }) => !kw || n.text.toLowerCase().includes(kw) || n.tag.toLowerCase().includes(kw) || n.date.includes(kw));
    list.sort((a, b) => (b.n.pinned ? 1 : 0) - (a.n.pinned ? 1 : 0));
    if (!list.length) { el.innerHTML = `<li style="color:#777;">找不到符合條件的最新消息。</li>`; return; }
    el.innerHTML = list.map(({ n, idx }) => `
        <li class="${n.pinned ? 'pinned-item' : ''}">
            <div>
                <span class="date">${n.date}</span>
                ${n.pinned ? `<span class="tag pin">📌 置頂</span>` : ""}
                <span class="${n.isHot ? 'tag hot' : 'tag'}">${n.tag}</span>
                <span>${n.text}</span>
            </div>
            <div class="item-actions">
                <button class="btn-small" style="background:#e8f5e9; color:#1b5e20; border-color:#81c784;" onclick="shareNewsToLine(${idx})" title="直接跳轉 LINE 分享">💬 傳 LINE</button>
                <button class="btn-small" onclick="copyNewsToLine(${idx})" title="僅複製文字">📋 複製</button>
                ${isAdmin ? `
                    <button class="btn-warning" onclick="togglePinNews(${idx})">${n.pinned ? '取消置頂' : '📌 置頂'}</button>
                    <button class="btn-small" onclick="openNewsModal(${idx})">✏️ 編輯</button>
                    <button class="btn-danger" onclick="deleteNews(${idx})">🗑️</button>
                ` : ""}
            </div>
        </li>
    `).join("");
}
function shareNewsToLine(idx) {
    const n = newsList[idx];
    const msg = `【恆春國小南灣分校｜${n.tag}】\n📅 ${n.date}\n${n.text}\n\n🔗 查看網站：${window.location.href}`;
    shareToLineApp(msg);
}
function copyNewsToLine(idx) {
    const n = newsList[idx];
    copyText(`【恆春國小南灣分校｜${n.tag}】\n📅 ${n.date}\n${n.text}\n\n🔗 查看網站：${window.location.href}`);
}
function copyCalendarToLine() {
    const msg = `【恆春國小南灣分校｜本週行事曆提醒】\n${calendarText}\n\n🔗 查看網站：${window.location.href}`;
    shareToLineApp(msg);
}
function copyCalendarOnly() {
    copyText(`【恆春國小南灣分校｜本週行事曆提醒】\n${calendarText}\n\n🔗 查看網站：${window.location.href}`);
}
function openNewsModal(idx = null) {
    if (!ensureLoggedIn()) return;
    const isEdit = idx !== null;
    const cur = isEdit ? newsList[idx] : { tag: "公告", isHot: false, pinned: false, text: "" };
    openAppModal(isEdit ? "✏️ 編輯公告" : "➕ 新增最新消息", `
        <div class="modal-field">
            <label>公告標籤：</label>
            <select id="m-news-tag">
                <option value="公告" ${cur.tag === '公告' ? 'selected' : ''}>公告</option>
                <option value="重要" ${cur.tag === '重要' ? 'selected' : ''}>重要</option>
                <option value="活動" ${cur.tag === '活動' ? 'selected' : ''}>活動</option>
                <option value="提醒" ${cur.tag === '提醒' ? 'selected' : ''}>提醒</option>
            </select>
        </div>
        <div class="modal-field">
            <label><input type="checkbox" id="m-news-hot" ${cur.isHot ? 'checked' : ''} style="width:auto;"> 使用紅色醒目標籤</label>
            <label><input type="checkbox" id="m-news-pin" ${cur.pinned ? 'checked' : ''} style="width:auto;"> 置頂顯示在最上方</label>
        </div>
        <div class="modal-field">
            <label>公告內容：</label>
            <textarea id="m-news-text" rows="4" placeholder="請輸入公告內容...">${cur.text}</textarea>
        </div>
    `, () => {
        const text = document.getElementById("m-news-text").value.trim();
        if (!text) return showToast("請輸入公告內容！", "warning");
        const tag = document.getElementById("m-news-tag").value;
        const isHot = document.getElementById("m-news-hot").checked;
        const pinned = document.getElementById("m-news-pin").checked;
        if (isEdit) newsList[idx] = { ...newsList[idx], tag, isHot, pinned, text };
        else {
            const now = new Date();
            const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            newsList.unshift({ date, tag, isHot, pinned, text });
        }
        saveNews(isEdit ? "✏️ 公告已更新！" : "📢 新公告已發布！"); forceCloseAppModal(); renderNews();
    });
}
function togglePinNews(idx) { if (!ensureLoggedIn()) return; newsList[idx].pinned = !newsList[idx].pinned; saveNews(newsList[idx].pinned ? "📌 已置頂公告" : "已取消置頂"); renderNews(); }
function deleteNews(idx) { if (!ensureLoggedIn()) return; if (confirm("確定要刪除這則公告嗎？")) { newsList.splice(idx, 1); saveNews("🗑️ 公告已刪除"); renderNews(); } }

// === 2. 公佈欄與資訊分享 ===
function renderCalendarAndForms() {
    const calEl = document.getElementById("calendar-display");
    calEl.textContent = calendarText;

    let calShareBox = document.getElementById("calendar-share-actions");
    if (!calShareBox && calEl && calEl.parentNode) {
        calShareBox = document.createElement("div");
        calShareBox.id = "calendar-share-actions";
        calShareBox.style.cssText = "display:flex; gap:0.5rem; margin-top:0.75rem; flex-wrap:wrap;";
        calEl.parentNode.insertBefore(calShareBox, calEl.nextSibling);
    }
    if (calShareBox) {
        calShareBox.innerHTML = `
            <button class="btn-small" style="background:#e8f5e9; color:#1b5e20; border-color:#81c784;" onclick="copyCalendarToLine()" title="直接跳轉 LINE 分享本週行事曆">💬 傳 LINE</button>
            <button class="btn-small" onclick="copyCalendarOnly()" title="僅複製文字">📋 複製</button>
        `;
    }

    const formsEl = document.getElementById("forms-list");
    const isAdmin = isSuperAdmin();
    formsEl.innerHTML = formLinks.length ? formLinks.map((it, idx) => `
        <div class="form-link-row">
            <a href="${it.url}" target="_blank" rel="noopener noreferrer">${it.title}</a>
            ${isAdmin ? `<div class="item-actions"><button class="btn-small" onclick="openLinkModal('form', ${idx})">✏️</button><button class="btn-danger" onclick="deleteFormLink(${idx})">🗑️</button></div>` : ""}
        </div>`).join("") : `<p style="color:#777;">尚未新增表單連結。</p>`;
}
function openCalendarModal() {
    if (!ensureLoggedIn()) return;
    openAppModal("📅 編輯本週行事曆提醒", `<div class="modal-field"><label>內容（可自由換行）：</label><textarea id="m-cal-text" rows="5">${calendarText}</textarea></div>`, () => {
        calendarText = document.getElementById("m-cal-text").value;
        saveToCloud({ calendarText }, "📅 行事曆已更新！"); forceCloseAppModal(); renderCalendarAndForms();
    });
}
function renderInfoLinks() {
    const el = document.getElementById("info-list");
    const isAdmin = isSuperAdmin();
    el.innerHTML = infoLinks.length ? infoLinks.map((it, idx) => `
        <li>
            <a href="${it.url}" target="_blank" rel="noopener noreferrer">${it.title}</a>
            ${isAdmin ? `<div class="item-actions"><button class="btn-small" onclick="openLinkModal('info', ${idx})">✏️ 編輯</button><button class="btn-danger" onclick="deleteInfoLink(${idx})">🗑️</button></div>` : ""}
        </li>`).join("") : `<li style="color:#777;">尚未新增資訊分享連結。</li>`;
}
function openLinkModal(type, idx = null) {
    if (!ensureLoggedIn()) return;
    const list = type === 'form' ? formLinks : infoLinks;
    const isEdit = idx !== null;
    const cur = isEdit ? list[idx] : { title: "", url: "https://" };
    openAppModal(isEdit ? "✏️ 編輯連結" : "➕ 新增連結", `
        <div class="modal-field"><label>顯示標題：</label><input type="text" id="m-link-title" value="${cur.title}" placeholder="例如：學生請假單下載"></div>
        <div class="modal-field"><label>連結網址：</label><input type="url" id="m-link-url" value="${cur.url}" placeholder="https://..."></div>
    `, () => {
        const title = document.getElementById("m-link-title").value.trim();
        const url = document.getElementById("m-link-url").value.trim() || "#";
        if (!title) return showToast("請輸入標題！", "warning");
        if (isEdit) list[idx] = { title, url }; else list.unshift({ title, url });
        if (type === 'form') { saveForms("📎 表單連結已儲存！"); renderCalendarAndForms(); }
        else { saveInfoLinks("💡 資源連結已儲存！"); renderInfoLinks(); }
        forceCloseAppModal();
    });
}
function deleteFormLink(idx) { if (!ensureLoggedIn()) return; if (confirm("確定刪除？")) { formLinks.splice(idx, 1); saveForms("🗑️ 已刪除"); renderCalendarAndForms(); } }
function deleteInfoLink(idx) { if (!ensureLoggedIn()) return; if (confirm("確定刪除？")) { infoLinks.splice(idx, 1); saveInfoLinks("🗑️ 已刪除"); renderInfoLinks(); } }

// === 3. 班級相簿（封面 & 資料夾縮圖 皆支援「🎯 調位置」滑桿） ===
function shareAlbumToLine(classIdx, folderIdx = null) {
    const cls = albums[classIdx];
    const baseUrl = window.location.href.split("#")[0];
    let msg = "";
    if (folderIdx !== null) {
        const folder = cls.folders[folderIdx];
        const pc = folder.photoCount !== undefined ? folder.photoCount : (folder.photos ? folder.photos.length : 0);
        msg = `【恆春國小南灣分校｜班級相簿更新】\n📷 ${cls.name} —「${folder.name}」（共 ${pc} 張照片）\n\n🔗 點我瀏覽相簿：${baseUrl}#album`;
    } else {
        const fc = cls.folders ? cls.folders.length : 0;
        msg = `【恆春國小南灣分校｜班級相簿】\n📷 ${cls.name} 活動相簿（共 ${fc} 個資料夾）\n\n🔗 點我瀏覽相簿：${baseUrl}#album`;
    }
    shareToLineApp(msg);
}

function render() {
    if (currentClassIndex === null) renderClassList();
    else if (currentFolderIndex === null) renderFolderList(currentClassIndex);
    else renderPhotoList(currentClassIndex, currentFolderIndex);
}
function renderClassList() {
    breadcrumbEl.style.display = "none";
    albumViewEl.innerHTML = `<div class="grid-3">` + albums.map((album, index) => {
        const fc = album.folders ? album.folders.length : 0;
        const canEdit = canManageClass(index);
        const pos = album.coverPos || "50% 50%";
        const coverHTML = album.cover
            ? `<img src="${album.cover}" alt="${album.name}" style="object-position: ${pos};">`
            : `<span>📷 ${canEdit ? "尚未設定封面" : "精彩照片整理中"}<br>（共 ${fc} 個資料夾）</span>`;
        const adminHTML = canEdit
            ? `<div class="admin-tools">
                <button class="btn-small" onclick="triggerCoverUpload(event, ${index})">🖼️ 換封面</button>
                ${album.cover ? `<button class="btn-small" onclick="openCoverPosModal(event, ${index})">🎯 調位置</button>` : ""}
                <button class="btn-small" onclick="editClassMeta(event, ${index})">✏️ 編輯</button>
               </div>`
            : "";
        return `<div class="album-card clickable" onclick="openClass(${index})"><div><div class="placeholder-img">${coverHTML}</div><h3 class="album-title">${album.name}</h3><p>${album.desc}</p><p style="font-size:0.9rem; color:#666; margin-top:0.3rem;">📁 ${fc} 個活動資料夾</p></div>${adminHTML}</div>`;
    }).join("") + `</div>`;
}
function renderFolderList(classIdx) {
    const cls = albums[classIdx];
    const canEdit = canManageClass(classIdx);
    breadcrumbEl.style.display = "flex";
    breadcrumbEl.innerHTML = `<button class="btn-small" onclick="goHome()">⬅ 返回班級列表</button><span>｜ 📂 ${cls.name}</span>`;
    let html = `<div class="toolbar"><span>📁 <strong>${cls.name} 活動相簿</strong></span><div class="item-actions"><button class="btn-small" style="background:#e8f5e9; color:#1b5e20; border-color:#81c784;" onclick="shareAlbumToLine(${classIdx})">💬 傳 LINE</button>${canEdit ? `<button class="btn-primary" onclick="addFolder(${classIdx})">➕ 新增資料夾</button>` : ""}</div></div>`;
    if (!cls.folders || !cls.folders.length) html += `<div class="empty-msg">${canEdit ? "點選上方橘色按鈕「➕ 新增資料夾」開始建立！" : "✨ 活動照片整理中，敬請期待！"}</div>`;
    else {
        html += `<div class="grid-3">` + cls.folders.map((folder, fIdx) => {
            const pc = folder.photoCount !== undefined ? folder.photoCount : (folder.photos ? folder.photos.length : 0);
            const thumb = folder.thumb || (folder.photos && folder.photos[0] ? folder.photos[0].dataUrl : "");
            const thumbPos = folder.thumbPos || "50% 50%";
            const thumbHTML = thumb ? `<div class="placeholder-img"><img src="${thumb}" alt="${folder.name}" style="object-position: ${thumbPos};"></div>` : `<div class="folder-icon">📁</div>`;
            const adminHTML = canEdit ? `<div class="admin-tools" style="justify-content:center;">${thumb ? `<button class="btn-small" onclick="openFolderThumbPosModal(event, ${classIdx}, ${fIdx})">🎯 調位置</button>` : ""}<button class="btn-small" onclick="renameFolder(event, ${classIdx}, ${fIdx})">✏️ 改名</button><button class="btn-danger" onclick="deleteFolder(event, ${classIdx}, ${fIdx})">🗑️</button></div>` : "";
            return `<div class="folder-card clickable" onclick="openFolder(${classIdx}, ${fIdx})">${thumbHTML}<h3 class="album-title" style="text-align:center;">${folder.name}</h3><p style="text-align:center; color:#666; font-size:0.95rem;">共 ${pc} 張照片</p>${adminHTML}</div>`;
        }).join("") + `</div>`;
    }
    albumViewEl.innerHTML = html;
}
function renderPhotoList(classIdx, folderIdx) {
    const cls = albums[classIdx], folder = cls.folders[folderIdx];
    const photos = folder.photos || [];
    const canEdit = canManageClass(classIdx);
    breadcrumbEl.style.display = "flex";
    breadcrumbEl.innerHTML = `<button class="btn-small" onclick="openClass(${classIdx})">⬅ 返回 ${cls.name}</button><span>｜ 📂 ${cls.name} ／ ${folder.name}</span>`;
    let html = `<div class="toolbar"><span>🔍 點擊任一張照片可全螢幕放大瀏覽與下載</span><div class="item-actions"><button class="btn-small" style="background:#e8f5e9; color:#1b5e20; border-color:#81c784;" onclick="shareAlbumToLine(${classIdx}, ${folderIdx})">💬 傳 LINE</button>${canEdit && selectedPhotoIndices.size > 0 ? `<button class="btn-danger" onclick="batchDeletePhotos(${classIdx}, ${folderIdx})">🗑️ 刪除已選取 (${selectedPhotoIndices.size})</button>` : ""}${canEdit ? `<button class="upload-label" style="border:none;" onclick="triggerPhotoUpload(${classIdx}, ${folderIdx})">📷 選擇照片上傳</button>` : ""}</div></div>`;
    if (!photos.length) html += `<div class="empty-msg">${canEdit ? "點選上方藍色按鈕上傳照片！" : "✨ 照片上傳整理中，敬請期待！"}</div>`;
    else html += `<div class="photo-grid">` + photos.map((p, pi) => `<div class="photo-item">${canEdit ? `<input type="checkbox" class="photo-select-cb" ${selectedPhotoIndices.has(pi) ? 'checked' : ''} onchange="togglePhotoSelect(${pi}, ${classIdx}, ${folderIdx})">` : ""}<img src="${p.dataUrl}" alt="${p.name}" onclick="openAlbumLightbox(${classIdx}, ${folderIdx}, ${pi})"><p style="font-size:0.85rem; color:#555; margin-top:0.3rem; word-break:break-all;">${p.name}</p>${canEdit ? `<button class="btn-danger" style="margin-top:0.4rem;" onclick="deletePhoto(${classIdx}, ${folderIdx}, ${pi})">🗑️ 移除</button>` : ""}</div>`).join("") + `</div>`;
    albumViewEl.innerHTML = html;
}
function togglePhotoSelect(pi, ci, fi) {
    if (selectedPhotoIndices.has(pi)) selectedPhotoIndices.delete(pi);
    else selectedPhotoIndices.add(pi);
    renderPhotoList(ci, fi);
}
async function batchDeletePhotos(ci, fi) {
    if (!ensureCanManageClass(ci)) return;
    if (!selectedPhotoIndices.size) return;
    if (!confirm(`確定要刪除選取的 ${selectedPhotoIndices.size} 張照片嗎？`)) return;
    const folder = albums[ci].folders[fi];
    folder.photos = folder.photos.filter((_, i) => !selectedPhotoIndices.has(i));
    folder.photoCount = folder.photos.length;
    folder.thumb = folder.photos[0] ? folder.photos[0].dataUrl : "";
    selectedPhotoIndices.clear();
    render();
    try {
        await saveFolderPhotosToSubCol(albums[ci].id, fi, folder.photos);
        await saveData("🗑️ 已批次刪除照片！");
    } catch (e) {
        console.error(e);
        showToast("⚠️ 雲端同步失敗，請檢查 Firestore 規則", "error");
    }
}
const goHome = () => { currentClassIndex = null; currentFolderIndex = null; selectedPhotoIndices.clear(); render(); };
const openClass = (ci) => { currentClassIndex = ci; currentFolderIndex = null; selectedPhotoIndices.clear(); render(); };
async function openFolder(ci, fi) {
    currentClassIndex = ci;
    currentFolderIndex = fi;
    selectedPhotoIndices.clear();
    render();
    try {
        const cls = albums[ci], folder = cls.folders[fi];
        const subPhotos = await loadFolderPhotosFromSubCol(cls.id, fi);
        if (subPhotos !== null) {
            folder.photos = subPhotos;
            render();
        }
    } catch (e) {
        console.warn("讀取獨立相簿失敗，使用本地暫存：", e);
    }
}
function triggerCoverUpload(e, i) { e.stopPropagation(); if (!ensureCanManageClass(i)) return; const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.onchange = async ev => { const f = ev.target.files[0]; if (!f) return; albums[i].cover = await compressImage(f, 520, 0.65); albums[i].coverPos = "50% 50%"; saveData("🖼️ 封面已更新！"); render(); }; inp.click(); }

function openCoverPosModal(e, i) {
    e.stopPropagation();
    if (!ensureCanManageClass(i)) return;
    const album = albums[i];
    if (!album.cover) return showToast("請先上傳封面照片！", "warning");
    openThumbPosModalCommon("🎯 調整班級封面位置", album.cover, album.coverPos || "50% 50%", async (newPos) => {
        albums[i].coverPos = newPos;
        await saveData("🎯 班級封面位置已儲存並同步！");
        forceCloseAppModal();
        render();
    });
}

function openFolderThumbPosModal(e, ci, fi) {
    e.stopPropagation();
    if (!ensureCanManageClass(ci)) return;
    const folder = albums[ci].folders[fi];
    const thumb = folder.thumb || (folder.photos && folder.photos[0] ? folder.photos[0].dataUrl : "");
    if (!thumb) return showToast("這個資料夾還沒有縮圖喔！", "warning");
    openThumbPosModalCommon("🎯 調整活動資料夾縮圖位置", thumb, folder.thumbPos || "50% 50%", async (newPos) => {
        albums[ci].folders[fi].thumbPos = newPos;
        await saveData("🎯 資料夾縮圖位置已儲存並同步！");
        forceCloseAppModal();
        render();
    });
}

function openThumbPosModalCommon(title, imgSrc, currentPos, onSave) {
    const parts = currentPos.split(" ");
    const curX = parseInt(parts[0]) || 50;
    const curY = parseInt(parts[1]) || 50;

    openAppModal(title, `
        <div style="text-align:center; margin-bottom:1rem;">
            <div style="width:100%; max-width:320px; height:160px; margin:0 auto; border-radius:14px; overflow:hidden; border:2px solid #81c784; background:#f1f8e9;">
                <img id="cover-pos-preview" src="${imgSrc}" style="width:100%; height:100%; object-fit:cover; object-position:${curX}% ${curY}%;">
            </div>
            <p style="font-size:0.82rem; color:#666; margin-top:0.4rem;">拖動下方滑桿，將畫面重點（例如頭部/臉部）移到框內</p>
        </div>
        <div class="modal-field">
            <label>上下位置（往左拉可露出頭部）：<span id="pos-y-val">${curY}%</span></label>
            <input type="range" id="m-pos-y" min="0" max="100" value="${curY}" oninput="updateCoverPosPreview()">
        </div>
        <div class="modal-field">
            <label>左右位置：<span id="pos-x-val">${curX}%</span></label>
            <input type="range" id="m-pos-x" min="0" max="100" value="${curX}" oninput="updateCoverPosPreview()">
        </div>
    `, () => {
        const x = document.getElementById("m-pos-x").value;
        const y = document.getElementById("m-pos-y").value;
        onSave(`${x}% ${y}%`);
    }, "確認儲存位置");
}

function updateCoverPosPreview() {
    const x = document.getElementById("m-pos-x").value;
    const y = document.getElementById("m-pos-y").value;
    document.getElementById("pos-x-val").textContent = `${x}%`;
    document.getElementById("pos-y-val").textContent = `${y}%`;
    document.getElementById("cover-pos-preview").style.objectPosition = `${x}% ${y}%`;
}

function editClassMeta(e, i) { e.stopPropagation(); if (!ensureCanManageClass(i)) return; openAppModal("✏️ 編輯班級資訊", `<div class="modal-field"><label>班級名稱：</label><input id="m-cls-name" value="${albums[i].name}"></div><div class="modal-field"><label>相簿簡介：</label><input id="m-cls-desc" value="${albums[i].desc}"></div>`, () => { const n = document.getElementById("m-cls-name").value.trim(), d = document.getElementById("m-cls-desc").value.trim(); if (!n) return; albums[i].name = n; albums[i].desc = d; saveData("✏️ 班級資訊已更新！"); forceCloseAppModal(); render(); }); }
function addFolder(i) { if (!ensureCanManageClass(i)) return; openAppModal("➕ 新增活動資料夾", `<div class="modal-field"><label>資料夾名稱：</label><input id="m-folder-name" placeholder="例如：2026 校外教學"></div>`, () => { const n = document.getElementById("m-folder-name").value.trim(); if (!n) return; if (!albums[i].folders) albums[i].folders = []; albums[i].folders.push({ name: n, photos: [], photoCount: 0, thumb: "", thumbPos: "50% 50%" }); saveData("📁 新資料夾已建立！"); forceCloseAppModal(); render(); }); }
function renameFolder(e, ci, fi) { e.stopPropagation(); if (!ensureCanManageClass(ci)) return; openAppModal("✏️ 重新命名資料夾", `<div class="modal-field"><label>新名稱：</label><input id="m-folder-rename" value="${albums[ci].folders[fi].name}"></div>`, () => { const n = document.getElementById("m-folder-rename").value.trim(); if (!n) return; albums[ci].folders[fi].name = n; saveData("✏️ 已重新命名！"); forceCloseAppModal(); render(); }); }
function deleteFolder(e, ci, fi) { e.stopPropagation(); if (!ensureCanManageClass(ci)) return; if (confirm(`確定刪除「${albums[ci].folders[fi].name}」？`)) { albums[ci].folders.splice(fi, 1); saveData("🗑️ 已刪除"); render(); } }
function triggerPhotoUpload(ci, fi) {
    if (!ensureCanManageClass(ci)) return;
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.multiple = true;
    inp.onchange = async ev => {
        const files = Array.from(ev.target.files);
        if (!files.length) return;
        showToast("⏳ 正在壓縮並上傳照片中...", "warning");
        const folder = albums[ci].folders[fi];
        if (!folder.photos) folder.photos = [];
        for (const f of files) {
            folder.photos.push({ name: f.name, dataUrl: await compressImage(f, 800, 0.65) });
        }
        folder.photoCount = folder.photos.length;
        folder.thumb = folder.photos[0] ? await shrinkDataUrl(folder.photos[0].dataUrl, 420, 0.58) : "";
        render();
        try {
            await saveFolderPhotosToSubCol(albums[ci].id, fi, folder.photos);
            await saveData(`📷 已上傳 ${files.length} 張照片！`);
        } catch (err) {
            console.error(err);
            showToast("⚠️ 照片已暫時顯示，但雲端同步失敗（請檢查 Firestore 規則是否已加入 nanwanPhotos）", "error");
        }
    };
    inp.click();
}
async function deletePhoto(ci, fi, pi) {
    if (!ensureCanManageClass(ci)) return;
    if (confirm("確定移除這張照片？")) {
        const folder = albums[ci].folders[fi];
        folder.photos.splice(pi, 1);
        folder.photoCount = folder.photos.length;
        folder.thumb = folder.photos[0] ? await shrinkDataUrl(folder.photos[0].dataUrl, 420, 0.58) : "";
        render();
        try {
            await saveFolderPhotosToSubCol(albums[ci].id, fi, folder.photos);
            await saveData("🗑️ 已移除");
        } catch (e) {
            console.error(e);
            showToast("⚠️ 雲端同步失敗，請檢查 Firestore 規則", "error");
        }
    }
}

// === 燈箱 ===
function openAlbumLightbox(ci, fi, pi) { lightboxItems = albums[ci].folders[fi].photos.map(p => ({ src: p.dataUrl, caption: p.name })); lightboxIndex = pi; showLightbox(); }
function openHonorLightbox(i) { lightboxItems = honorPhotos.map(p => ({ src: p.dataUrl, caption: p.caption })); lightboxIndex = i; showLightbox(); }
function showLightbox() {
    if (!lightboxItems.length) return;
    const it = lightboxItems[lightboxIndex];
    document.getElementById("lightbox-img").src = it.src;
    document.getElementById("lightbox-caption").textContent = `${it.caption}（${lightboxIndex + 1} / ${lightboxItems.length}）`;
    const dl = document.getElementById("lightbox-download");
    dl.href = it.src;
    dl.download = (it.caption || "nanwan-photo").replace(/[\\/:*?"<>|]/g, "_") + ".jpg";
    document.getElementById("lightbox-modal").classList.add("open");
}
function changeLightboxImage(dir, e) { if (e) e.stopPropagation(); if (!lightboxItems.length) return; lightboxIndex = (lightboxIndex + dir + lightboxItems.length) % lightboxItems.length; showLightbox(); }
function closeLightbox(e) { if (e.target.id === "lightbox-modal") forceCloseLightbox(); }
function forceCloseLightbox() { document.getElementById("lightbox-modal").classList.remove("open"); }
document.addEventListener("keydown", e => { if (!document.getElementById("lightbox-modal").classList.contains("open")) return; if (e.key === "Escape") forceCloseLightbox(); if (e.key === "ArrowLeft") changeLightboxImage(-1); if (e.key === "ArrowRight") changeLightboxImage(1); });

// === 4. 親師意見回饋 ===
feedbackForm.addEventListener("submit", function(e) {
    e.preventDefault();
    const targetClass = document.getElementById("fb-class").value;
    const parentName = document.getElementById("fb-name").value.trim() || "匿名家長";
    const content = document.getElementById("fb-content").value.trim(); if (!content) return;
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    feedbacks.unshift({ authorId: myVisitorId, targetClass, parentName, content, time: timeStr, hidden: false, edited: false, reply: null });
    saveFeedbacks("📨 感謝您的回饋！已同步至雲端"); feedbackForm.reset(); renderFeedbackList();
});
function renderFeedbackFilters() {
    const bar = document.getElementById("feedback-filter-bar");
    if (!bar) return;
    bar.innerHTML = CLASS_FILTERS.map(cls => `<button class="filter-chip ${currentFeedbackFilter === cls ? 'active' : ''}" onclick="setFeedbackFilter('${cls}')">${cls === '全校性建議' ? '全校性' : cls}</button>`).join("");
}
function setFeedbackFilter(cls) { currentFeedbackFilter = cls; renderFeedbackFilters(); renderFeedbackList(); }
function renderFeedbackList() {
    const superAdmin = isSuperAdmin();
    feedbackListTitleEl.textContent = isLoggedInAny() ? `📬 意見回饋留言板（已登入：${getRoleLabel()}）` : "📬 意見回饋留言板";
    const visibleItems = feedbacks.map((fb, idx) => ({ fb, idx }))
        .filter(({ fb }) => (superAdmin || canManageFeedback(fb.targetClass) || !fb.hidden) && (currentFeedbackFilter === "全部" || fb.targetClass === currentFeedbackFilter));
    if (!visibleItems.length) { feedbackListEl.innerHTML = `<p style="color:#777; margin-top:0.5rem;">此分類目前沒有公開的留言喔。</p>`; return; }
    feedbackListEl.innerHTML = visibleItems.map(({ fb, idx }) => {
        const isAuthor = fb.authorId === myVisitorId;
        const canMod = canManageFeedback(fb.targetClass);
        let act = isAuthor ? `<button class="btn-small" onclick="openEditFeedbackModal(${idx})">✏️ 編輯</button>` : "";
        if (canMod) act += `<button class="btn-small" onclick="openReplyModal(${idx})">💬 ${fb.reply ? '修改回覆' : '回覆'}</button><button class="btn-warning" onclick="toggleHideFeedback(${idx})">${fb.hidden ? '👁️ 顯示' : '🙈 隱藏'}</button>`;
        if (superAdmin) act += `<button class="btn-danger" onclick="deleteFeedback(${idx})">🗑️</button>`;
        const replyHTML = fb.reply ? `<div class="school-reply-box"><div class="school-reply-header"><span>🏫 學校回覆（${fb.reply.role} · ${fb.reply.time}）</span>${canMod ? `<button class="btn-danger" style="padding:0.15rem 0.5rem; font-size:0.78rem;" onclick="deleteReply(${idx})">刪除</button>` : ""}</div><p style="white-space: pre-wrap;">${fb.reply.text}</p></div>` : "";
        return `<div class="feedback-item ${fb.hidden ? 'is-hidden' : ''}"><div class="feedback-meta"><div><span class="feedback-badge">${fb.targetClass}</span><strong style="margin-left:0.5rem; color:#333;">${fb.parentName}</strong><span style="margin-left:0.5rem;">${fb.time}</span>${fb.edited ? '<span class="edited-tag">（已編輯）</span>' : ''}${fb.hidden ? '<span class="hidden-badge">🙈 已隱藏</span>' : ''}</div><div class="feedback-actions">${act}</div></div><p style="white-space: pre-wrap;">${fb.content}</p>${replyHTML}</div>`;
    }).join("");
}
function openEditFeedbackModal(idx) {
    if (feedbacks[idx].authorId !== myVisitorId) return showToast("只能由本人編輯喔！", "warning");
    openAppModal("✏️ 編輯您的留言", `<div class="modal-field"><label>內容：</label><textarea id="m-fb-edit" rows="4">${feedbacks[idx].content}</textarea></div>`, () => {
        const v = document.getElementById("m-fb-edit").value.trim(); if (!v) return;
        feedbacks[idx].content = v; feedbacks[idx].edited = true; saveFeedbacks("✏️ 留言已修改！"); forceCloseAppModal(); renderFeedbackList();
    });
}
function openReplyModal(idx) {
    if (!canManageFeedback(feedbacks[idx].targetClass)) return showToast("⚠️ 只能回覆自己班級的留言喔！", "warning");
    openAppModal("💬 學校回覆", `<div class="modal-field"><label>回覆內容：</label><textarea id="m-fb-reply" rows="4">${feedbacks[idx].reply ? feedbacks[idx].reply.text : ""}</textarea></div>`, () => {
        const text = document.getElementById("m-fb-reply").value.trim(); if (!text) return;
        const now = new Date();
        const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        feedbacks[idx].reply = { text, time: timeStr, role: getRoleLabel() }; saveFeedbacks("💬 回覆已送出！"); forceCloseAppModal(); renderFeedbackList();
    });
}
function deleteReply(idx) { if (!canManageFeedback(feedbacks[idx].targetClass)) return; if (confirm("確定刪除回覆？")) { feedbacks[idx].reply = null; saveFeedbacks("🗑️ 回覆已刪除"); renderFeedbackList(); } }
function toggleHideFeedback(idx) { if (!canManageFeedback(feedbacks[idx].targetClass)) return; feedbacks[idx].hidden = !feedbacks[idx].hidden; saveFeedbacks(feedbacks[idx].hidden ? "🙈 已隱藏" : "👁️ 已顯示"); renderFeedbackList(); }
function deleteFeedback(idx) { if (!ensureLoggedIn()) return; if (confirm("確定永久刪除這則留言？")) { feedbacks.splice(idx, 1); saveFeedbacks("🗑️ 已刪除"); renderFeedbackList(); } }

// === 5. 活動精華影片 ===
function extractYoutubeId(url) { const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([^&?#\s]{11})/); return m ? m[1] : null; }
function toggleVideoListExpand() {
    isVideoListExpanded = !isVideoListExpanded;
    renderVideo();
}
function renderVideo() {
    if (!videoList.length) { videoDisplayEl.innerHTML = `<div class="placeholder-video">${isSuperAdmin() ? "（點選右上角「➕ 新增影片」新增 YouTube 影片！）" : "🎬 活動精華影片整理中，敬請期待！"}</div>`; return; }
    if (currentVideoIndex >= videoList.length) currentVideoIndex = 0;
    const v = videoList[currentVideoIndex];
    let html = `
        <div class="video-iframe-wrap">
            <iframe src="https://www.youtube.com/embed/${v.id}" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-top:0.65rem;">
            <p style="font-weight:bold; color:#e65100; margin:0; font-size:0.98rem; flex:1; min-width:180px;">🎬 目前播放：${v.title}</p>
            ${(videoList.length > 1 || isSuperAdmin()) ? `
                <button class="btn-small" onclick="toggleVideoListExpand()" style="background:#fff3e0; color:#e65100; border:1.5px solid #ffb74d; border-radius:20px; padding:0.3rem 0.85rem; font-weight:bold; cursor:pointer; white-space:nowrap;">
                    ${isVideoListExpanded ? '🔼 收合清單' : `🔽 展開影片清單（共 ${videoList.length} 支）`}
                </button>
            ` : ''}
        </div>
    `;
    if (isVideoListExpanded && (videoList.length > 1 || isSuperAdmin())) {
        html += `<div style="margin-top:0.6rem; max-height:175px; overflow-y:auto; padding-right:4px; display:flex; flex-direction:column; gap:0.45rem;">` + videoList.map((it, i) => `
            <div onclick="selectVideo(${i})" style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; background:${i === currentVideoIndex ? '#ffe0b2' : '#fffdf5'}; border:2px solid ${i === currentVideoIndex ? '#fb8c00' : '#ffe082'}; border-radius:10px; padding:0.4rem 0.7rem; cursor:pointer; font-size:0.92rem; flex-shrink:0;">
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${i === 0 ? '⭐ ' : '▶️ '}${it.title}</span>
                <div style="display:flex; gap:0.3rem; flex-shrink:0;">${isSuperAdmin() ? `${i !== 0 ? `<button class="btn-small" style="padding:0.2rem 0.5rem; font-size:0.8rem;" onclick="setCoverVideo(event, ${i})">設為首圖</button>` : ''}<button class="btn-danger" style="padding:0.2rem 0.5rem; font-size:0.8rem;" onclick="deleteVideo(event, ${i})">刪除</button>` : ''}</div>
            </div>`).join("") + `</div>`;
    }
    videoDisplayEl.innerHTML = html;
}
function selectVideo(i) { currentVideoIndex = i; renderVideo(); }
function setCoverVideo(e, i) { e.stopPropagation(); if (!ensureLoggedIn()) return; videoList.unshift(videoList.splice(i, 1)[0]); currentVideoIndex = 0; saveVideoList("⭐ 已設為首圖影片！"); renderVideo(); }
function deleteVideo(e, i) { e.stopPropagation(); if (!ensureLoggedIn()) return; if (confirm(`確定刪除「${videoList[i].title}」？`)) { videoList.splice(i, 1); currentVideoIndex = 0; saveVideoList("🗑️ 影片已刪除"); renderVideo(); } }
function openVideoModal() {
    if (!ensureLoggedIn()) return;
    openAppModal("➕ 新增 YouTube 影片", `
        <div class="modal-field"><label>YouTube 影片網址：</label><input type="url" id="m-vid-url" placeholder="https://www.youtube.com/watch?v=..."></div>
        <div class="modal-field"><label>影片標題：</label><input type="text" id="m-vid-title" placeholder="例如：115學年度運動會精華"></div>
    `, () => {
        const vid = extractYoutubeId(document.getElementById("m-vid-url").value.trim());
        if (!vid) return showToast("⚠️ 找不到有效的 YouTube 網址", "warning");
        const title = document.getElementById("m-vid-title").value.trim() || `活動影片 ${videoList.length + 1}`;
        videoList.unshift({ id: vid, title }); currentVideoIndex = 0; saveVideoList("🎵 影片已新增！"); forceCloseAppModal(); renderVideo();
    });
}

// === 6. 校園榮譽榜 ===
function renderHonorPhotos() {
    if (!honorPhotos.length) { honorDisplayEl.innerHTML = `<div class="placeholder-video">${isSuperAdmin() ? "（點選右上角「📷 上傳照片」放上合照！）" : "🌟 榮譽榜照片整理中，敬請期待！"}</div>`; return; }
    honorDisplayEl.innerHTML = `<div class="honor-grid">` + honorPhotos.map((it, i) => `<div class="honor-item"><img src="${it.dataUrl}" alt="${it.caption}" onclick="openHonorLightbox(${i})"><p>${it.caption}</p>${isSuperAdmin() ? `<button class="btn-danger" style="margin-top:0.35rem;" onclick="deleteHonorPhoto(${i})">🗑️ 移除</button>` : ""}</div>`).join("") + `</div>`;
}
function triggerHonorUpload() {
    if (!ensureLoggedIn()) return;
    openAppModal("📷 上傳榮譽榜照片", `<div class="modal-field"><label>榮譽說明（可選填）：</label><input id="m-honor-cap" placeholder="例如：115學年度民謠比賽特優"></div><div class="modal-field"><label>選擇照片（可多選）：</label><input type="file" id="m-honor-files" accept="image/*" multiple></div>`, async () => {
        const files = Array.from(document.getElementById("m-honor-files").files);
        if (!files.length) return showToast("請先選擇照片！", "warning");
        const caption = document.getElementById("m-honor-cap").value.trim() || "榮譽紀錄";
        forceCloseAppModal(); showToast("⏳ 正在壓縮上傳...", "warning");
        for (const f of files) honorPhotos.unshift({ caption, dataUrl: await compressImage(f, 550, 0.6) });
        saveHonorPhotos("🌟 榮譽榜照片已上傳！"); renderHonorPhotos();
    }, "開始上傳");
}
function deleteHonorPhoto(i) { if (!ensureLoggedIn()) return; if (confirm("確定移除？")) { honorPhotos.splice(i, 1); saveHonorPhotos("🗑️ 已移除"); renderHonorPhotos(); } }

// === 7. 頁尾學校資訊 ===
function renderFooterInfo() {
    const box = document.getElementById("footer-info-box");
    if (!box) return;
    const telClean = (schoolContact.phone || "").replace(/[^0-9+]/g, "");
    box.innerHTML = `
        <span>📍 ${schoolContact.address}</span>
        <a href="tel:${telClean}" title="點擊撥打電話">📞 ${schoolContact.phone}</a>
        <a href="${schoolContact.mapUrl}" target="_blank" rel="noopener noreferrer">🗺️ Google 地圖導航</a>
        ${isSuperAdmin() ? `<button class="btn-small" onclick="openFooterEditModal()">✏️ 編輯資訊</button>` : ""}
    `;
}
function openFooterEditModal() {
    if (!ensureLoggedIn()) return;
    openAppModal("✏️ 編輯頁尾聯絡資訊", `
        <div class="modal-field"><label>校址：</label><input id="m-ft-addr" value="${schoolContact.address}"></div>
        <div class="modal-field"><label>聯絡電話：</label><input id="m-ft-phone" value="${schoolContact.phone}"></div>
        <div class="modal-field"><label>Google 地圖連結：</label><input id="m-ft-map" value="${schoolContact.mapUrl}"></div>
    `, () => {
        schoolContact = {
            address: document.getElementById("m-ft-addr").value.trim() || schoolContact.address,
            phone: document.getElementById("m-ft-phone").value.trim() || schoolContact.phone,
            mapUrl: document.getElementById("m-ft-map").value.trim() || schoolContact.mapUrl
        };
        saveToCloud({ schoolContact }, "🏫 頁尾資訊已更新！"); forceCloseAppModal(); renderFooterInfo();
    });
}

// === 橫幅底圖與登入 ===
loginBtn.addEventListener("click", () => { if (!isLoggedInAny()) openLoginModal(); else logoutAdmin(); });
function applyBanner(dataUrl) {
    if (dataUrl) { siteHeader.style.backgroundImage = `linear-gradient(rgba(0, 0, 0, 0.3), rgba(0, 0, 0, 0.3)), url('${dataUrl}')`; resetBannerBtn.style.display = "inline-block"; }
    else { siteHeader.style.backgroundImage = "linear-gradient(135deg, #29b6f6 0%, #4dd0e1 50%, #66bb6a 100%)"; resetBannerBtn.style.display = "none"; }
}
function triggerBannerUpload() { if (!ensureLoggedIn()) return; const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.onchange = async ev => { const f = ev.target.files[0]; if (!f) return; savedBanner = await compressImage(f, 1000, 0.65); saveToCloud({ headerBanner: savedBanner }, "🖼️ 橫幅已更新！"); applyBanner(savedBanner); }; inp.click(); }
function resetBanner() { if (!ensureLoggedIn()) return; if (confirm("確定還原預設底圖？")) { savedBanner = null; saveToCloud({ headerBanner: null }, "↩ 已還原預設底圖"); applyBanner(null); } }

renderAll();

// === 8. 可愛國小風雲端訪客計數器 ===
(function initCuteVisitorCounter() {
    const style = document.createElement("style");
    style.textContent = `
        .cute-counter-wrap {
            display: flex;
            justify-content: center;
            align-items: center;
            margin: 1.5rem auto 0.5rem;
            padding: 0 1rem;
        }
        .cute-counter-badge {
            display: inline-flex;
            align-items: center;
            gap: 0.6rem;
            background: linear-gradient(135deg, #fffde7 0%, #fff3e0 100%);
            border: 3px solid #ffb74d;
            border-radius: 999px;
            padding: 0.55rem 1.25rem;
            box-shadow: 0 4px 0 #ffa726, 0 6px 14px rgba(255, 167, 38, 0.25);
            font-weight: bold;
            color: #e65100;
            font-size: 1rem;
            flex-wrap: wrap;
            justify-content: center;
        }
        .cute-counter-icon {
            font-size: 1.35rem;
            display: inline-block;
            animation: cuteBounce 1.8s infinite ease-in-out;
        }
        .cute-counter-digits {
            display: inline-flex;
            gap: 4px;
        }
        .cute-digit {
            display: inline-flex;
            justify-content: center;
            align-items: center;
            min-width: 24px;
            height: 30px;
            padding: 0 4px;
            background: #ffffff;
            color: #2e7d32;
            border: 2px solid #81c784;
            border-radius: 8px;
            font-size: 1.08rem;
            font-weight: 800;
            box-shadow: 0 2px 0 #a5d6a7;
            font-family: "Nunito", "Microsoft JhengHei", sans-serif;
        }
        @keyframes cuteBounce {
            0%, 100% { transform: translateY(0) rotate(-6deg); }
            50% { transform: translateY(-4px) rotate(6deg); }
        }
    `;
    document.head.appendChild(style);

    const wrap = document.createElement("div");
    wrap.className = "cute-counter-wrap";
    wrap.innerHTML = `
        <div class="cute-counter-badge">
            <span class="cute-counter-icon">🐾</span>
            <span>歡迎光臨！你是第</span>
            <span id="cute-visit-digits" class="cute-counter-digits">
                <span class="cute-digit">0</span>
                <span class="cute-digit">0</span>
                <span class="cute-digit">0</span>
                <span class="cute-digit">1</span>
            </span>
            <span>位小訪客</span>
            <span class="cute-counter-icon" style="animation-delay:0.4s;">🌟</span>
        </div>
    `;
    const footer = document.querySelector("footer");
    if (footer) {
        footer.parentNode.insertBefore(wrap, footer);
    } else {
        document.body.appendChild(wrap);
    }

    function renderDigits(num) {
        const el = document.getElementById("cute-visit-digits");
        if (!el) return;
        const str = String(Math.max(1, num)).padStart(4, "0");
        el.innerHTML = str.split("").map(d => `<span class="cute-digit">${d}</span>`).join("");
    }

    const counterDocRef = db.collection("nanwanSite").doc("data");
    const countedKey = "nanwan_visit_counted_session";

    if (!sessionStorage.getItem(countedKey)) {
        sessionStorage.setItem(countedKey, "1");
        counterDocRef.set({
            visitCount: firebase.firestore.FieldValue.increment(1)
        }, { merge: true }).catch(err => console.warn("計數器更新略過：", err));
    }

    counterDocRef.onSnapshot((doc) => {
        if (doc.exists && typeof doc.data().visitCount === "number") {
            renderDigits(doc.data().visitCount);
        }
    });
})();
