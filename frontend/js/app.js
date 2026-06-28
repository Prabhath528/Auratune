/* View router + renderers for the single-page app shell (index.html).
   Views are plain <section class="view"> blocks that get shown/hidden --
   this keeps the audio player alive while browsing between sections. */

const TrackLists = {}; // listKey -> array of track objects (used as "queue" context for Play)

// ---------------- View switching ----------------

function showView(name, breadcrumbText) {
  document.querySelectorAll(".view").forEach((el) => {
    el.style.display = el.id === `view-${name}` ? "" : "none";
  });
  document.querySelectorAll("[data-view]").forEach((el) => {
    el.classList.toggle("active", el.getAttribute("data-view") === name);
  });
  const crumb = document.getElementById("breadcrumb-current");
  if (crumb) crumb.textContent = breadcrumbText || name.charAt(0).toUpperCase() + name.slice(1);
  window.scrollTo({ top: 0 });
  document.querySelector(".sidebar")?.classList.remove("open");
}

// ---------------- Track card / row markup ----------------

function renderTrackCard(track, listKey, index) {
  const thumb = track.thumbnail_url || fallbackThumb(track.title);
  const meta = weatherMeta(track.weather_type);
  return `
    <div class="track-card" data-list="${listKey}" data-index="${index}">
      <div class="thumb-wrap">
        <img src="${thumb}" alt="${escapeHtml(track.title)}" loading="lazy">
        <div class="play-overlay">
          <button type="button" data-action="play" data-list="${listKey}" data-index="${index}" aria-label="Play ${escapeHtml(track.title)}">
            ${ICONS.play}
          </button>
        </div>
      </div>
      <h4>${escapeHtml(track.title)}</h4>
      <p>${escapeHtml(track.creator_name || "Unknown artist")}</p>
      <span class="weather-pill">${meta.icon} ${meta.label}</span>
    </div>`;
}

function renderTrackRow(track, listKey, index, opts = {}) {
  const thumb = track.thumbnail_url || fallbackThumb(track.title);
  const liked = Player.likedIds && Player.likedIds.has(track.id);
  const removeBtn = opts.playlistId
    ? `<button type="button" class="remove" data-action="remove-from-playlist" data-playlist-id="${opts.playlistId}" data-track-id="${track.id}" title="Remove from playlist">${ICONS.trash}</button>`
    : "";
  return `
    <div class="track-list-row" data-list="${listKey}" data-index="${index}">
      <img src="${thumb}" alt="${escapeHtml(track.title)}" loading="lazy">
      <div class="meta" data-action="play" data-list="${listKey}" data-index="${index}">
        <h4>${escapeHtml(track.title)}</h4>
        <p>${escapeHtml(track.creator_name || "Unknown artist")} &middot; ${weatherMeta(track.weather_type).label}</p>
      </div>
      <div class="row-actions">
        <span>${formatDuration(track.duration_seconds)}</span>
        <button type="button" class="like ${liked ? "active" : ""}" data-action="toggle-favorite" data-track-id="${track.id}" title="Like">
          ${liked ? ICONS.heartFilled : ICONS.heart}
        </button>
        ${removeBtn}
      </div>
    </div>`;
}

function renderRowInto(containerId, tracks, listKey, useCards = true) {
  TrackLists[listKey] = tracks;
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!tracks.length) {
    container.innerHTML = `<div class="empty-state"><p>Nothing here yet.</p></div>`;
    return;
  }
  container.innerHTML = tracks
    .map((t, i) => (useCards ? renderTrackCard(t, listKey, i) : renderTrackRow(t, listKey, i)))
    .join("");
}

// ---------------- Delegated click handling (play / like / remove) ----------------

document.addEventListener("click", async (e) => {
  const playEl = e.target.closest("[data-action='play']");
  if (playEl) {
    const list = TrackLists[playEl.getAttribute("data-list")] || [];
    const idx = parseInt(playEl.getAttribute("data-index"), 10);
    Player.playQueue(list, idx);
    return;
  }

  const likeBtn = e.target.closest("[data-action='toggle-favorite']");
  if (likeBtn) {
    e.stopPropagation();
    const trackId = parseInt(likeBtn.getAttribute("data-track-id"), 10);
    if (!requireLogin(() => {})) return;
    try {
      const nowLiked = !likeBtn.classList.contains("active");
      if (nowLiked) {
        await API.addFavorite(trackId);
        Player.likedIds.add(trackId);
      } else {
        await API.removeFavorite(trackId);
        Player.likedIds.delete(trackId);
      }
      likeBtn.classList.toggle("active", nowLiked);
      likeBtn.innerHTML = nowLiked ? ICONS.heartFilled : ICONS.heart;
      if (Player.currentTrack && Player.currentTrack.id === trackId) Player.updateLikeIcon();
    } catch (err) {
      showToast(err.message || "Couldn't update favorite.", true);
    }
    return;
  }

  const removeBtn = e.target.closest("[data-action='remove-from-playlist']");
  if (removeBtn) {
    e.stopPropagation();
    const playlistId = removeBtn.getAttribute("data-playlist-id");
    const trackId = removeBtn.getAttribute("data-track-id");
    try {
      await API.removeTrackFromPlaylist(playlistId, trackId);
      showToast("Removed from playlist.");
      renderPlaylistDetailView(playlistId);
    } catch (err) {
      showToast(err.message || "Couldn't remove track.", true);
    }
    return;
  }

  const navEl = e.target.closest("[data-view]");
  if (navEl) {
    e.preventDefault();
    routeTo(navEl.getAttribute("data-view"));
  }
});

function routeTo(view, param) {
  if (view === "home") renderHomeView();
  else if (view === "browse") renderBrowseView();
  else if (view === "favorites") renderFavoritesView();
  else if (view === "playlists") renderPlaylistsView();
  else if (view === "profile") renderProfileView();
  else if (view === "playlist") renderPlaylistDetailView(param);
  else showView(view);
}

// ---------------- Home ----------------

async function renderHomeView() {
  showView("home", "Home");
  const user = Auth.getUser();
  const heroName = document.getElementById("hero-name");
  if (heroName) heroName.textContent = user ? user.first_name : "there";

  WeatherWidget.load().then(({ tracks }) => {
    renderRowInto("row-suggested", tracks || [], "suggested");
  });

  API.newReleases(10).then((tracks) => renderRowInto("row-new-releases", tracks, "new-releases")).catch(() => {});

  const recentSection = document.getElementById("section-recently-played");
  if (Auth.isLoggedIn()) {
    if (recentSection) recentSection.style.display = "";
    API.recentlyPlayed(10)
      .then((tracks) => renderRowInto("row-recently-played", tracks, "recently-played", false))
      .catch(() => {});
  } else if (recentSection) {
    recentSection.style.display = "none";
  }
}

function onWeatherRefresh() {
  WeatherWidget.load().then(({ tracks }) => renderRowInto("row-suggested", tracks || [], "suggested"));
}

// ---------------- Browse ----------------

let activeBrowseFilter = "";

async function renderBrowseView() {
  showView("browse", "Browse");
  await loadBrowseResults(activeBrowseFilter);
  document.querySelectorAll("#browse-filters [data-filter]").forEach((chip) => {
    chip.classList.toggle("btn-primary", chip.getAttribute("data-filter") === activeBrowseFilter);
    chip.classList.toggle("btn-outline", chip.getAttribute("data-filter") !== activeBrowseFilter);
  });
}

async function loadBrowseResults(weatherType) {
  activeBrowseFilter = weatherType || "";
  const tracks = await API.browseTracks({ weather_type: weatherType || undefined, limit: 60 }).catch(() => []);
  renderRowInto("grid-browse", tracks, "browse", true);
}

document.addEventListener("click", (e) => {
  const chip = e.target.closest("#browse-filters [data-filter]");
  if (chip) {
    loadBrowseResults(chip.getAttribute("data-filter"));
    document.querySelectorAll("#browse-filters [data-filter]").forEach((c) => {
      c.classList.toggle("btn-primary", c === chip);
      c.classList.toggle("btn-outline", c !== chip);
    });
  }
});

// ---------------- Search ----------------

async function runSearch(query) {
  showView("search", `Search: ${query}`);
  const heading = document.getElementById("search-heading");
  if (heading) heading.textContent = `Results for "${query}"`;
  const tracks = await API.search({ q: query, limit: 60 }).catch(() => []);
  renderRowInto("grid-search", tracks, "search", true);
}

(function handleInitialQuery() {
  const params = new URLSearchParams(window.location.search);
  const q = params.get("q");
  if (q) {
    document.addEventListener("DOMContentLoaded", () => {
      const input = document.getElementById("global-search-input");
      if (input) input.value = q;
      runSearch(q);
    });
  }
})();

// ---------------- Favorites ----------------

async function renderFavoritesView() {
  if (!requireLogin(() => renderFavoritesView())) return;
  showView("favorites", "Liked Songs");
  const tracks = await API.myFavorites().catch(() => []);
  renderRowInto("list-favorites", tracks, "favorites", false);
}

// ---------------- Playlists ----------------

async function renderPlaylistsView() {
  if (!requireLogin(() => renderPlaylistsView())) return;
  showView("playlists", "Playlists");
  const playlists = await API.myPlaylists().catch(() => []);
  const container = document.getElementById("grid-playlists");
  if (!container) return;
  if (!playlists.length) {
    container.innerHTML = `<div class="empty-state"><h3>No playlists yet</h3><p>Create your first playlist to start collecting tracks.</p></div>`;
  } else {
    container.innerHTML = playlists
      .map(
        (p) => `
        <div class="track-card" data-action="open-playlist" data-playlist-id="${p.id}">
          <div class="thumb-wrap">
            <img src="${p.cover_url || fallbackThumb(p.title)}" alt="${escapeHtml(p.title)}">
          </div>
          <h4>${escapeHtml(p.title)}</h4>
          <p>${p.track_count} track${p.track_count === 1 ? "" : "s"}</p>
        </div>`
      )
      .join("");
  }
}

document.addEventListener("click", (e) => {
  const card = e.target.closest("[data-action='open-playlist']");
  if (card) renderPlaylistDetailView(card.getAttribute("data-playlist-id"));
});

document.getElementById && document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-new-playlist")?.addEventListener("click", () => openCreatePlaylistModal());
});

function ensureCreatePlaylistModal() {
  if (document.getElementById("create-playlist-modal")) return;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.id = "create-playlist-modal";
  overlay.innerHTML = `
    <div class="modal" style="text-align:left;">
      <h3 style="margin-bottom:16px;">New playlist</h3>
      <form id="create-playlist-form">
        <div class="field">
          <label>Title</label>
          <input type="text" id="new-playlist-title" required maxlength="150" placeholder="Rainy day mix">
        </div>
        <div class="field">
          <label>Description (optional)</label>
          <textarea id="new-playlist-desc" maxlength="500" placeholder="What's this playlist for?"></textarea>
        </div>
        <div class="modal-actions">
          <button type="submit" class="btn btn-primary btn-block">Create playlist</button>
          <button type="button" class="btn btn-outline btn-block" id="cancel-create-playlist">Cancel</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  document.getElementById("cancel-create-playlist").addEventListener("click", () => overlay.classList.remove("open"));
  document.getElementById("create-playlist-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("new-playlist-title").value.trim();
    const description = document.getElementById("new-playlist-desc").value.trim();
    if (!title) return;
    try {
      const playlist = await API.createPlaylist({ title, description, is_public: true });
      overlay.classList.remove("open");
      showToast("Playlist created.");
      renderPlaylistDetailView(playlist.id);
    } catch (err) {
      showToast(err.message || "Couldn't create playlist.", true);
    }
  });
}

function openCreatePlaylistModal() {
  if (!requireLogin(() => openCreatePlaylistModal())) return;
  ensureCreatePlaylistModal();
  document.getElementById("new-playlist-title").value = "";
  document.getElementById("new-playlist-desc").value = "";
  document.getElementById("create-playlist-modal").classList.add("open");
}

async function renderPlaylistDetailView(playlistId) {
  showView("playlist", "Playlist");
  const detail = await API.getPlaylist(playlistId).catch((err) => {
    showToast(err.message || "Couldn't load playlist.", true);
    return null;
  });
  if (!detail) return;

  document.getElementById("playlist-title").textContent = detail.title;
  document.getElementById("playlist-desc").textContent = detail.description || "";
  document.getElementById("playlist-cover").src = detail.cover_url || fallbackThumb(detail.title);
  document.getElementById("playlist-count").textContent = `${detail.tracks.length} track${detail.tracks.length === 1 ? "" : "s"}`;

  const user = Auth.getUser();
  const isOwner = Auth.isLoggedIn(); // simple ownership check is server-enforced; UI just shows controls optimistically
  document.getElementById("playlist-owner-controls").style.display = isOwner ? "" : "none";

  const list = document.getElementById("list-playlist-tracks");
  if (!detail.tracks.length) {
    list.innerHTML = `<div class="empty-state"><p>No tracks yet. Use the search box below to add some.</p></div>`;
  } else {
    TrackLists["playlist-" + playlistId] = detail.tracks;
    list.innerHTML = detail.tracks
      .map((t, i) => renderTrackRow(t, "playlist-" + playlistId, i, { playlistId }))
      .join("");
  }

  const coverInput = document.getElementById("playlist-cover-input");
  if (coverInput) {
    coverInput.onchange = async () => {
      if (!coverInput.files[0]) return;
      try {
        const updated = await API.updatePlaylistCover(playlistId, coverInput.files[0]);
        document.getElementById("playlist-cover").src = updated.cover_url;
      } catch (err) {
        showToast(err.message || "Couldn't update cover.", true);
      }
    };
  }

  const addInput = document.getElementById("playlist-add-search");
  const addResults = document.getElementById("playlist-add-results");
  if (addInput) {
    addInput.value = "";
    addResults.innerHTML = "";
    addInput.oninput = debounce(async () => {
      const q = addInput.value.trim();
      if (!q) {
        addResults.innerHTML = "";
        return;
      }
      const results = await API.search({ q, limit: 8 }).catch(() => []);
      addResults.innerHTML = results
        .map(
          (t) => `
          <div class="track-list-row" data-action="add-to-playlist" data-playlist-id="${playlistId}" data-track-id="${t.id}">
            <img src="${t.thumbnail_url || fallbackThumb(t.title)}" alt="">
            <div class="meta"><h4>${escapeHtml(t.title)}</h4><p>${escapeHtml(t.creator_name || "")}</p></div>
            <div class="row-actions">${ICONS.plus}</div>
          </div>`
        )
        .join("");
    }, 350);
  }
}

document.addEventListener("click", async (e) => {
  const addEl = e.target.closest("[data-action='add-to-playlist']");
  if (addEl) {
    const playlistId = addEl.getAttribute("data-playlist-id");
    const trackId = addEl.getAttribute("data-track-id");
    try {
      await API.addTrackToPlaylist(playlistId, trackId);
      showToast("Added to playlist.");
      renderPlaylistDetailView(playlistId);
    } catch (err) {
      showToast(err.message || "Couldn't add track.", true);
    }
  }
});

function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

// ---------------- Profile ----------------

async function renderProfileView() {
  if (!requireLogin(() => renderProfileView())) return;
  showView("profile", "Profile");

  const user = await API.me().catch(() => Auth.getUser());
  Auth.setUser(user);

  document.getElementById("profile-cover").src = user.cover_pic_url || "";
  document.getElementById("profile-cover").style.display = user.cover_pic_url ? "" : "none";
  document.getElementById("profile-cover-placeholder").style.display = user.cover_pic_url ? "none" : "";
  renderAvatar(document.getElementById("profile-avatar"), user);
  document.getElementById("profile-first-name").value = user.first_name || "";
  document.getElementById("profile-last-name").value = user.last_name || "";
  document.getElementById("profile-bio").value = user.bio || "";
  document.getElementById("profile-email").textContent = user.email;

  const creatorBlock = document.getElementById("become-creator-block");
  const channelBlock = document.getElementById("channel-info-block");
  if (user.is_creator) {
    creatorBlock.style.display = "none";
    channelBlock.style.display = "";
    document.getElementById("channel-name-display").textContent = user.channel_name || "";
  } else {
    creatorBlock.style.display = "";
    channelBlock.style.display = "none";
  }

  document.getElementById("profile-pic-input").onchange = async (e) => {
    if (!e.target.files[0]) return;
    try {
      const updated = await API.uploadProfilePic(e.target.files[0]);
      Auth.setUser(updated);
      renderAvatar(document.getElementById("profile-avatar"), updated);
      document.querySelectorAll("[data-user-avatar]").forEach((el) => renderAvatar(el, updated));
      showToast("Profile picture updated.");
    } catch (err) {
      showToast(err.message || "Couldn't update photo.", true);
    }
  };

  document.getElementById("cover-pic-input").onchange = async (e) => {
    if (!e.target.files[0]) return;
    try {
      const updated = await API.uploadCoverPic(e.target.files[0]);
      Auth.setUser(updated);
      document.getElementById("profile-cover").src = updated.cover_pic_url;
      document.getElementById("profile-cover").style.display = "";
      document.getElementById("profile-cover-placeholder").style.display = "none";
      showToast("Cover photo updated.");
    } catch (err) {
      showToast(err.message || "Couldn't update cover.", true);
    }
  };

  document.getElementById("profile-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const updated = await API.updateProfile({
        first_name: document.getElementById("profile-first-name").value.trim(),
        last_name: document.getElementById("profile-last-name").value.trim(),
        bio: document.getElementById("profile-bio").value.trim(),
      });
      Auth.setUser(updated);
      document.querySelectorAll("[data-user-name]").forEach((el) => (el.textContent = `${updated.first_name} ${updated.last_name}`));
      showToast("Profile saved.");
    } catch (err) {
      showToast(err.message || "Couldn't save profile.", true);
    }
  };

  document.getElementById("become-creator-form").onsubmit = async (e) => {
    e.preventDefault();
    const channelName = document.getElementById("channel-name-input").value.trim();
    const description = document.getElementById("channel-desc-input").value.trim();
    if (!channelName) return;
    try {
      const updated = await API.becomeCreator({ channel_name: channelName, description });
      Auth.setUser(updated);
      showToast("You're a creator now! Opening Creator Studio...");
      setTimeout(() => (window.location.href = "creator-studio.html"), 900);
    } catch (err) {
      showToast(err.message || "Couldn't set up your channel.", true);
    }
  };
}

// ---------------- Boot ----------------

document.addEventListener("DOMContentLoaded", () => {
  if (!new URLSearchParams(window.location.search).get("q")) {
    renderHomeView();
  }
});
