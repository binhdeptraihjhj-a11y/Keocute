
// KẸO YÊU LINH - DÙNG CHUNG, KHÔNG CẦN ĐĂNG NHẬP
(() => {
  "use strict";

  const url = window.SUPABASE_URL;
  const key = window.SUPABASE_ANON_KEY;
  const tables = window.TABLES || {
    couples: "couples",
    memories: "memories",
    photos: "photos"
  };
  const bucket = window.STORAGE_BUCKET || "love-photos";
  const $ = id => document.getElementById(id);

  function message(id, text, error = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.style.color = error ? "#c03955" : "";
  }

  function fail(id, error) {
    console.error(error);
    message(id, error?.message || "Có lỗi xảy ra.", true);
  }

  if (!url || !key || !window.supabase?.createClient) {
    document.addEventListener("DOMContentLoaded", () => {
      message("coupleMsg", "Không tải được Supabase. Kiểm tra config.js.", true);
    });
    return;
  }

  const db = window.supabase.createClient(url, key);
  let coupleId = null;
  let timer = null;

  function updateCounter(value) {
    if (timer) clearInterval(timer);
    const start = value ? new Date(value) : null;

    if (!start || Number.isNaN(start.getTime())) {
      ["days", "hours", "minutes", "seconds"].forEach(id => {
        if ($(id)) $(id).textContent = id === "days" ? "0" : "00";
      });
      if ($("startLabel")) $("startLabel").textContent = "Chưa thiết lập";
      return;
    }

    if ($("startLabel")) {
      $("startLabel").textContent = start.toLocaleString("vi-VN");
    }

    function tick() {
      const total = Math.max(0, Math.floor((Date.now() - start.getTime()) / 1000));
      if ($("days")) $("days").textContent = Math.floor(total / 86400);
      if ($("hours")) $("hours").textContent = String(Math.floor(total % 86400 / 3600)).padStart(2, "0");
      if ($("minutes")) $("minutes").textContent = String(Math.floor(total % 3600 / 60)).padStart(2, "0");
      if ($("seconds")) $("seconds").textContent = String(total % 60).padStart(2, "0");
    }

    tick();
    timer = setInterval(tick, 1000);
  }

  async function loadCouple() {
    const { data, error } = await db
      .from(tables.couples)
      .select("*")
      .limit(1);

    if (error) throw error;

    const row = data?.[0];
    if (!row) {
      coupleId = null;
      updateCounter(null);
      return;
    }

    coupleId = row.id;

    if ($("name1")) $("name1").value = row.name1 || "";
    if ($("name2")) $("name2").value = row.name2 || "";

    if ($("startDate") && row.start_date) {
      const d = new Date(row.start_date);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      $("startDate").value = local.toISOString().slice(0, 16);
    }

    if ($("coupleTitle")) {
      $("coupleTitle").textContent = `${row.name1} ❤️ ${row.name2}`;
    }

    updateCounter(row.start_date);
  }

  async function saveCouple(event) {
    event.preventDefault();

    const name1 = $("name1")?.value.trim();
    const name2 = $("name2")?.value.trim();
    const date = $("startDate")?.value;

    if (!name1 || !name2 || !date) {
      message("coupleMsg", "Hãy nhập đủ tên và ngày bắt đầu yêu.", true);
      return;
    }

    message("coupleMsg", "Đang lưu...");

    const payload = {
      name1,
      name2,
      start_date: new Date(date).toISOString()
    };

    let result;

    if (coupleId) {
      result = await db.from(tables.couples)
        .update(payload)
        .eq("id", coupleId);
    } else {
      result = await db.from(tables.couples)
        .insert(payload)
        .select("id")
        .limit(1);

      if (!result.error && result.data?.[0]) {
        coupleId = result.data[0].id;
      }
    }

    if (result.error) {
      fail("coupleMsg", result.error);
      return;
    }

    $("coupleTitle").textContent = `${name1} ❤️ ${name2}`;
    updateCounter(payload.start_date);
    message("coupleMsg", "Đã lưu thông tin chung ❤️");
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);
  }

  async function loadMemories() {
    const target = $("memories");
    if (!target) return;

    const { data, error } = await db
      .from(tables.memories)
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    target.innerHTML = (data || []).map(item => `
      <article class="memory">
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.body || "")}</p>
        <small>${item.created_at ? new Date(item.created_at).toLocaleString("vi-VN") : ""}</small>
        <p><button type="button" data-delete-memory="${escapeHtml(item.id)}">Xóa</button></p>
      </article>
    `).join("") || '<p class="muted">Chưa có kỷ niệm nào ❤️</p>';
  }

  async function saveMemory(event) {
    event.preventDefault();

    const title = $("memoryTitle")?.value.trim();
    const body = $("memoryBody")?.value.trim() || "";

    if (!title) return;

    message("coupleMsg", "Đang lưu kỷ niệm...");

    const { error } = await db.from(tables.memories).insert({ title, body });

    if (error) {
      fail("coupleMsg", error);
      return;
    }

    $("memoryForm").reset();
    message("coupleMsg", "Đã lưu kỷ niệm ❤️");
    await loadMemories();
  }

  async function deleteMemory(id) {
    if (!confirm("Xóa kỷ niệm này khỏi album chung?")) return;

    const { error } = await db.from(tables.memories).delete().eq("id", id);

    if (error) {
      fail("coupleMsg", error);
      return;
    }

    await loadMemories();
    message("coupleMsg", "Đã xóa kỷ niệm.");
  }

  async function loadPhotos() {
    const target = $("photos");
    if (!target) return;

    const { data, error } = await db
      .from(tables.photos)
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    target.innerHTML = (data || []).map(photo => `
      <article class="photo">
        <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || "Ảnh kỷ niệm")}" loading="lazy">
        <p>${escapeHtml(photo.caption || "")}</p>
        <button type="button" data-delete-photo="${escapeHtml(photo.id)}">Xóa ảnh</button>
      </article>
    `).join("") || '<p class="muted">Chưa có ảnh nào ❤️</p>';
  }

  async function uploadPhoto(event) {
    event.preventDefault();

    const file = $("photoFile")?.files?.[0];
    const caption = $("photoCaption")?.value.trim() || "";

    if (!file) {
      message("photoMsg", "Bạn hãy chọn một ảnh trước.", true);
      return;
    }

    if (!file.type.startsWith("image/")) {
      message("photoMsg", "Tệp được chọn không phải hình ảnh.", true);
      return;
    }

    message("photoMsg", "Đang tải ảnh lên...");

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}-${safeName}`;

    const { error: uploadError } = await db.storage
      .from(bucket)
      .upload(path, file, { upsert: false });

    if (uploadError) {
      fail("photoMsg", uploadError);
      return;
    }

    const { data: publicData } = db.storage
      .from(bucket)
      .getPublicUrl(path);

    const { error: insertError } = await db.from(tables.photos).insert({
      url: publicData.publicUrl,
      caption,
      storage_path: path
    });

    if (insertError) {
      await db.storage.from(bucket).remove([path]);
      fail("photoMsg", insertError);
      return;
    }

    $("photoForm").reset();
    message("photoMsg", "Đã tải ảnh lên thành công ❤️");
    await loadPhotos();
  }

  async function deletePhoto(id) {
    if (!confirm("Bạn có chắc muốn xóa ảnh này?")) return;

    const { data, error } = await db
      .from(tables.photos)
      .select("storage_path")
      .eq("id", id)
      .limit(1);

    if (error) {
      fail("photoMsg", error);
      return;
    }

    const path = data?.[0]?.storage_path;

    const { error: deleteError } = await db
      .from(tables.photos)
      .delete()
      .eq("id", id);

    if (deleteError) {
      fail("photoMsg", deleteError);
      return;
    }

    if (path) {
      const { error: storageError } = await db.storage
        .from(bucket)
        .remove([path]);

      if (storageError) console.error(storageError);
    }

    await loadPhotos();
    message("photoMsg", "Đã xóa ảnh.");
  }

  function setupEvents() {
    $("coupleForm")?.addEventListener("submit", event => {
      saveCouple(event).catch(error => fail("coupleMsg", error));
    });

    $("memoryForm")?.addEventListener("submit", event => {
      saveMemory(event).catch(error => fail("coupleMsg", error));
    });

    $("photoForm")?.addEventListener("submit", event => {
      uploadPhoto(event).catch(error => fail("photoMsg", error));
    });

    $("memories")?.addEventListener("click", event => {
      const button = event.target.closest("[data-delete-memory]");
      if (button) {
        deleteMemory(button.dataset.deleteMemory)
          .catch(error => fail("coupleMsg", error));
      }
    });

    $("photos")?.addEventListener("click", event => {
      const button = event.target.closest("[data-delete-photo]");
      if (button) {
        deletePhoto(button.dataset.deletePhoto)
          .catch(error => fail("photoMsg", error));
      }
    });
  }

  async function init() {
    setupEvents();

    try {
      await Promise.all([
        loadCouple(),
        loadMemories(),
        loadPhotos()
      ]);
    } catch (error) {
      fail("coupleMsg", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
