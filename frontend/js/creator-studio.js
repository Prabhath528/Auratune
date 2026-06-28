/* Creator Studio logic: gate non-creators, load stats + own tracks,
   handle the upload form (with a tag-chip input), edit/delete, and a
   lightweight inline audio preview (separate from the main player). */

let tagChips = [];

document.addEventListener("DOMContentLoaded", async () => {
  if (!Auth.isLoggedIn()) {
    window.location.href = "login.html";
    return;
  }

  const user = await API.me().catch(() => null);
  if (!user) {
    Auth.logout();
    return;
  }
  Auth.setUser(user);

  if (!user.is_creator) {
    document.getElementById("not-creator-gate").style.display = "";
    document.getElementById("studio-content").style.display = "none";
    return;
  }

  document.getElementById("not-creator-gate").style.display = "none";
  document.getElementById("studio-content").style.display = "";
  document.getElementById("studio-channel-name").textContent = user.channel_name || "Your channel";
  renderAvatar(document.getElementById("studio-avatar"), user);

  loadStats();
  loadTracks();
  wireTagInput();
  wireFileDrops();
  wireUploadForm();
});

async function loadStats() {
  try {
    const stats = await API.creatorStats();
    document.getElementById("stat-track-count").textContent = stats.track_count;
    document.getElementById("stat-total-plays").textContent = stats.total_plays;
    document.getElementById("stat-channel-name").textContent = stats.channel_name || "—";
  } catch {
    /* non-critical */
  }
}

async function loadTracks() {
  const body = document.getElementById("studio-tracks-body");
  const empty = document.getElementById("studio-tracks-empty");
  try {
    const tracks = await API.myUploadedTracks();
    if (!tracks.length) {
      body.innerHTML = "";
      empty.style.display = "";
      return;
    }
    empty.style.display = "none";
    body.innerHTML = tracks.map(trackRow).join("");
  } catch (err) {
    showToast(err.message || "Couldn't load your tracks.", true);
  }
}

function trackRow(track) {
  const meta = weatherMeta(track.weather_type);
  const date = new Date(track.created_at);
  const dateLabel = date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  return `
    <tr data-track-id="${track.id}">
      <td>
        <div class="track-cell">
          <button type="button" class="preview-play" data-action="preview" data-track-id="${track.id}" style="border:none;background:none;color:var(--color-text-muted);display:flex;">
            ${ICONS.play}
          </button>
          <img src="${track.thumbnail_url || fallbackThumb(track.title)}" alt="">
          <div>
            <div class="title">${escapeHtml(track.title)}</div>
            <div class="tags">${track.tags.map((t) => "#" + escapeHtml(t)).join(" ")}</div>
          </div>
        </div>
      </td>
      <td>${meta.icon} ${meta.label}</td>
      <td>${track.play_count}</td>
      <td>${dateLabel}</td>
      <td>
        <div class="row-actions">
          <button type="button" data-action="edit-track" data-track-id="${track.id}" title="Edit">${ICONS.edit}</button>
          <button type="button" class="delete" data-action="delete-track" data-track-id="${track.id}" title="Delete">${ICONS.trash}</button>
        </div>
      </td>
    </tr>`;
}

// ---------------- Inline preview playback ----------------

const PreviewPlayer = {
  audioEl: null,
  currentId: null,

  get el() {
    if (!this.audioEl) this.audioEl = document.getElementById("preview-audio");
    return this.audioEl;
  },

  async toggle(trackId, btn) {
    if (this.currentId === trackId && !this.el.paused) {
      this.el.pause();
      btn.innerHTML = ICONS.play;
      return;
    }
    if (this.currentId === trackId && this.el.paused) {
      this.el.play();
      btn.innerHTML = ICONS.pause;
      return;
    }
    document.querySelectorAll(".preview-play").forEach((b) => (b.innerHTML = ICONS.play));
    try {
      const blob = await API.fetchStreamBlob(trackId);
      this.el.src = URL.createObjectURL(blob);
      this.currentId = trackId;
      await this.el.play();
      btn.innerHTML = ICONS.pause;
      this.el.onended = () => (btn.innerHTML = ICONS.play);
    } catch (err) {
      showToast(err.message || "Couldn't preview this track.", true);
    }
  },
};

document.addEventListener("click", (e) => {
  const previewBtn = e.target.closest("[data-action='preview']");
  if (previewBtn) {
    PreviewPlayer.toggle(parseInt(previewBtn.getAttribute("data-track-id"), 10), previewBtn);
  }

  const deleteBtn = e.target.closest("[data-action='delete-track']");
  if (deleteBtn) {
    const id = deleteBtn.getAttribute("data-track-id");
    if (confirm("Delete this track? This can't be undone.")) {
      API.deleteTrack(id)
        .then(() => {
          showToast("Track deleted.");
          loadTracks();
          loadStats();
        })
        .catch((err) => showToast(err.message || "Couldn't delete track.", true));
    }
  }

  const editBtn = e.target.closest("[data-action='edit-track']");
  if (editBtn) {
    openEditModal(parseInt(editBtn.getAttribute("data-track-id"), 10));
  }
});

// ---------------- Edit modal ----------------

function ensureEditModal() {
  if (document.getElementById("edit-track-modal")) return;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.id = "edit-track-modal";
  overlay.innerHTML = `
    <div class="modal" style="text-align:left;width:440px;">
      <h3 style="margin-bottom:16px;">Edit track</h3>
      <form id="edit-track-form">
        <div class="field"><label>Title</label><input type="text" id="edit-title" required maxlength="200"></div>
        <div class="field"><label>Description</label><textarea id="edit-description" maxlength="1000"></textarea></div>
        <div class="field">
          <label>Weather type</label>
          <select id="edit-weather">
            <option value="any">🎵 Any weather</option>
            <option value="sunny">☀️ Sunny</option>
            <option value="cloudy">☁️ Cloudy</option>
            <option value="rainy">🌧️ Rainy</option>
            <option value="snowy">❄️ Snowy</option>
            <option value="stormy">⛈️ Stormy</option>
            <option value="clear_night">🌙 Clear night</option>
          </select>
        </div>
        <div class="field"><label>Tags (comma separated)</label><input type="text" id="edit-tags"></div>
        <div class="modal-actions">
          <button type="submit" class="btn btn-primary btn-block">Save changes</button>
          <button type="button" class="btn btn-outline btn-block" id="cancel-edit-track">Cancel</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  document.getElementById("cancel-edit-track").addEventListener("click", () => overlay.classList.remove("open"));
}

async function openEditModal(trackId) {
  ensureEditModal();
  const tracks = await API.myUploadedTracks().catch(() => []);
  const track = tracks.find((t) => t.id === trackId);
  if (!track) return;

  document.getElementById("edit-title").value = track.title;
  document.getElementById("edit-description").value = track.description || "";
  document.getElementById("edit-weather").value = track.weather_type;
  document.getElementById("edit-tags").value = track.tags.join(", ");
  document.getElementById("edit-track-modal").classList.add("open");

  document.getElementById("edit-track-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await API.updateTrack(trackId, {
        title: document.getElementById("edit-title").value.trim(),
        description: document.getElementById("edit-description").value.trim(),
        weather_type: document.getElementById("edit-weather").value,
        tags: document
          .getElementById("edit-tags")
          .value.split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      document.getElementById("edit-track-modal").classList.remove("open");
      showToast("Track updated.");
      loadTracks();
    } catch (err) {
      showToast(err.message || "Couldn't update track.", true);
    }
  };
}

// ---------------- Tag chip input ----------------

function wireTagInput() {
  const input = document.getElementById("tag-input");
  const wrap = document.getElementById("tag-input-wrap");

  input.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === ",") && input.value.trim()) {
      e.preventDefault();
      addTagChip(input.value.trim().replace(/,$/, ""));
      input.value = "";
    } else if (e.key === "Backspace" && !input.value && tagChips.length) {
      removeTagChip(tagChips[tagChips.length - 1]);
    }
  });

  function addTagChip(name) {
    name = name.toLowerCase();
    if (!name || tagChips.includes(name)) return;
    tagChips.push(name);
    renderChips();
  }

  function removeTagChip(name) {
    tagChips = tagChips.filter((t) => t !== name);
    renderChips();
  }

  function renderChips() {
    wrap.querySelectorAll(".tag-chip").forEach((c) => c.remove());
    tagChips.forEach((name) => {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.innerHTML = `${escapeHtml(name)} <button type="button" aria-label="Remove tag">&times;</button>`;
      chip.querySelector("button").addEventListener("click", () => removeTagChip(name));
      wrap.insertBefore(chip, input);
    });
  }

  window._removeTagChip = removeTagChip;
}

// ---------------- File drop labels ----------------

function wireFileDrops() {
  document.getElementById("upload-audio").addEventListener("change", (e) => {
    document.getElementById("audio-filename").textContent = e.target.files[0] ? e.target.files[0].name : "";
  });
  document.getElementById("upload-thumbnail").addEventListener("change", (e) => {
    document.getElementById("thumb-filename").textContent = e.target.files[0] ? e.target.files[0].name : "";
  });
}

// ---------------- Upload form ----------------

function wireUploadForm() {
  document.getElementById("upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const audioFile = document.getElementById("upload-audio").files[0];
    if (!audioFile) {
      showToast("Please choose an audio file.", true);
      return;
    }

    const submitBtn = document.getElementById("upload-submit");
    submitBtn.disabled = true;
    submitBtn.textContent = "Uploading...";

    const fd = new FormData();
    fd.append("title", document.getElementById("upload-title").value.trim());
    fd.append("description", document.getElementById("upload-description").value.trim());
    fd.append("weather_type", document.getElementById("upload-weather").value);
    fd.append("tags", tagChips.join(","));
    fd.append("audio", audioFile);
    const thumbFile = document.getElementById("upload-thumbnail").files[0];
    if (thumbFile) fd.append("thumbnail", thumbFile);

    try {
      await API.uploadTrack(fd);
      showToast("Track uploaded!");
      document.getElementById("upload-form").reset();
      document.getElementById("audio-filename").textContent = "";
      document.getElementById("thumb-filename").textContent = "";
      tagChips = [];
      document.querySelectorAll("#tag-input-wrap .tag-chip").forEach((c) => c.remove());
      loadTracks();
      loadStats();
    } catch (err) {
      showToast(err.message || "Upload failed.", true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Upload track";
    }
  });
}
