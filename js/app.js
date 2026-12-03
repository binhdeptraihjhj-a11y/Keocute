
(() => {
const $ = id => document.getElementById(id);
const client = window.supabase.createClient(
  window.SUPABASE_URL,
  window.SUPABASE_ANON_KEY
);

let mode = "login", user = null, couple = null, ticker = null;

const say = (id, msg) => $(id).textContent = msg || "";

const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[c]));

function setMode(m) {
  mode = m;
  $("loginTab").classList.toggle("active", m === "login");
  $("signupTab").classList.toggle("active", m === "signup");
  $("authSubmit").textContent = m === "login" ? "Đăng nhập" : "Tạo tài khoản";
  say("authMsg", "");
}

$("loginTab").onclick = () => setMode("login");
$("signupTab").onclick = () => setMode("signup");

$("authForm").onsubmit = async e => {
  e.preventDefault();
  say("authMsg", "Đang xử lý...");

  let email = $("email").value.trim();
  let password = $("password").value;

  let r = mode === "login"
    ? await client.auth.signInWithPassword({email, password})
    : await client.auth.signUp({email, password});

  if (r.error) return say("authMsg", r.error.message);

  if (mode === "signup" && !r.data.session) {
    return say("authMsg", "Đăng ký thành công. Hãy kiểm tra email để xác nhận tài khoản, sau đó đăng nhập.");
  }

  say("authMsg", "Thành công!");
  await refreshSession();
};

$("logoutBtn").onclick = async () => {
  await client.auth.signOut();
  location.reload();
};

async function refreshSession() {
  const {data} = await client.auth.getSession();
  user = data.session?.user || null;

  $("authView").classList.toggle("hidden", !!user);
  $("appView").classList.toggle("hidden", !user);
  $("logoutBtn").classList.toggle("hidden", !user);

  if (user) await loadCouple();
}

client.auth.onAuthStateChange((_event, session) => {
  user = session?.user || null;
  $("authView").classList.toggle("hidden", !!user);
  $("appView").classList.toggle("hidden", !user);
  $("logoutBtn").classList.toggle("hidden", !user);

  if (user) setTimeout(loadCouple, 0);
});

async function loadCouple() {
  if (!user) return;

  let {data, error} = await client
    .from("couples")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error) {
    say("coupleMsg", "Không tải được dữ liệu: " + error.message);
    return;
  }

  couple = data;

  if (couple) {
    $("name1").value = couple.name1 || "";
    $("name2").value = couple.name2 || "";
    $("startDate").value = couple.start_at
      ? new Date(couple.start_at).toISOString().slice(0, 16)
      : "";
  }

  renderCounter();
  await Promise.all([loadMemories(), loadPhotos()]);
}

$("coupleForm").onsubmit = async e => {
  e.preventDefault();

  let payload = {
    owner_id: user.id,
    name1: $("name1").value.trim(),
    name2: $("name2").value.trim(),
    start_at: new Date($("startDate").value).toISOString()
  };

  let q = couple
    ? client.from("couples").update(payload).eq("id", couple.id).select().single()
    : client.from("couples").insert(payload).select().single();

  let {data, error} = await q;

  if (error) return say("coupleMsg", error.message);

  couple = data;
  say("coupleMsg", "Đã lưu thông tin của hai bạn ❤️");
  renderCounter();
};

function renderCounter() {
  if (!couple) {
    $("coupleTitle").textContent = "Tên hai bạn ❤️";
    $("startLabel").textContent = "Chưa thiết lập";
    return;
  }

  $("coupleTitle").textContent = `${couple.name1} & ${couple.name2} ❤️`;

  let start = new Date(couple.start_at);
  $("startLabel").textContent = start.toLocaleString("vi-VN");

  if (ticker) clearInterval(ticker);

  const tick = () => {
    let diff = Math.max(0, Date.now() - start.getTime());

    let days = Math.floor(diff / 86400000);
    let hours = Math.floor(diff % 86400000 / 3600000);
    let mins = Math.floor(diff % 3600000 / 60000);
    let secs = Math.floor(diff % 60000 / 1000);

    $("days").textContent = days.toLocaleString("vi-VN");
    $("hours").textContent = String(hours).padStart(2, "0");
    $("minutes").textContent = String(mins).padStart(2, "0");
    $("seconds").textContent = String(secs).padStart(2, "0");
  };

  tick();
  ticker = setInterval(tick, 1000);
}

$("memoryForm").onsubmit = async e => {
  e.preventDefault();

  if (!couple) return say("coupleMsg", "Hãy lưu thông tin hai bạn trước.");

  let title = $("memoryTitle").value.trim();
  let body = $("memoryBody").value.trim();

  let {error} = await client.from("memories").insert({
    couple_id: couple.id,
    owner_id: user.id,
    title,
    body
  });

  if (error) return alert(error.message);

  e.target.reset();
  loadMemories();
};

async function loadMemories() {
  if (!couple) return;

  let {data, error} = await client
    .from("memories")
    .select("*")
    .eq("couple_id", couple.id)
    .order("created_at", {ascending: false});

  if (error) return say("coupleMsg", error.message);

  $("memories").innerHTML = (data || []).map(m => `
    <article class="memory">
      <button data-del-memory="${m.id}" aria-label="Xóa">×</button>
      <h3>${escapeHtml(m.title)}</h3>
      <p>${escapeHtml(m.body)}</p>
      <small>${new Date(m.created_at).toLocaleString("vi-VN")}</small>
    </article>
  `).join("") || '<p class="muted">Chưa có kỷ niệm nào. Hãy lưu khoảnh khắc đầu tiên nhé!</p>';
}

$("memories").onclick = async e => {
  let id = e.target.dataset.delMemory;
  if (!id || !confirm("Xóa kỷ niệm này?")) return;

  let {error} = await client.from("memories").delete().eq("id", id);

  if (error) alert(error.message);
  else loadMemories();
};

$("photoForm").onsubmit = async e => {
  e.preventDefault();

  if (!couple) return say("photoMsg", "Hãy lưu thông tin hai bạn trước.");

  let f = $("photoFile").files[0];
  if (!f) return;

  if (f.size > 8 * 1024 * 1024) {
    return say("photoMsg", "Ảnh tối đa 8 MB.");
  }

  say("photoMsg", "Đang tải ảnh...");

  let path = `${user.id}/${Date.now()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  let up = await client.storage.from("love-photos").upload(path, f, {
    upsert: false
  });

  if (up.error) return say("photoMsg", up.error.message);

  let {error} = await client.from("photos").insert({
    couple_id: couple.id,
    owner_id: user.id,
    storage_path: path,
    caption: $("photoCaption").value.trim()
  });

  if (error) {
    await client.storage.from("love-photos").remove([path]);
    return say("photoMsg", error.message);
  }

  e.target.reset();
  say("photoMsg", "Đã lưu ảnh kỷ niệm ❤️");
  loadPhotos();
};

async function loadPhotos() {
  if (!couple) return;

  let {data, error} = await client
    .from("photos")
    .select("*")
    .eq("couple_id", couple.id)
    .order("created_at", {ascending: false});

  if (error) return say("photoMsg", error.message);

  $("photos").innerHTML = (data || []).map(p => {
    let url = client.storage.from("love-photos")
      .getPublicUrl(p.storage_path).data.publicUrl;

    return `
      <div class="photo">
        <button data-del-photo="${p.id}" data-path="${escapeHtml(p.storage_path)}">×</button>
        <img loading="lazy" src="${url}" alt="Kỷ niệm">
        <p>${escapeHtml(p.caption || "")}</p>
      </div>
    `;
  }).join("") || '<p class="muted">Album đang chờ những bức ảnh đầu tiên.</p>';
}

$("photos").onclick = async e => {
  let id = e.target.dataset.delPhoto;
  if (!id || !confirm("Xóa ảnh này?")) return;

  let path = e.target.dataset.path;

  let r = await client.from("photos").delete().eq("id", id);

  if (r.error) return alert(r.error.message);

  await client.storage.from("love-photos").remove([path]);
  loadPhotos();
};

refreshSession();
})();
