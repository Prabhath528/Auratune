/* Audio engine for the bottom player bar.
   Streaming requires a logged-in user, so we fetch the audio as an
   authenticated blob (Authorization header) rather than pointing <audio>
   straight at the API URL -- a plain <audio src> can't carry a Bearer token. */

const Player = {
  audioEl: null,
  queue: [],
  currentIndex: -1,
  currentTrack: null,
  isPlaying: false,
  shuffle: false,
  repeatMode: "none", // none | one | all
  currentObjectUrl: null,
  likedIds: new Set(),

  init() {
    this.audioEl = document.getElementById("audio-element");
    if (!this.audioEl) return;

    // Seed the static button icons (kept in JS so config.js is the single source of truth).
    const iconMap = {
      "player-play-pause": ICONS.play,
      "player-prev": ICONS.prev,
      "player-next": ICONS.next,
      "player-shuffle": ICONS.shuffle,
      "player-repeat": ICONS.repeat,
      "player-like-btn": ICONS.heart,
    };
    Object.entries(iconMap).forEach(([id, svg]) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = svg;
    });

    this.audioEl.addEventListener("timeupdate", () => this.onTimeUpdate());
    this.audioEl.addEventListener("ended", () => this.onEnded());
    this.audioEl.addEventListener("loadedmetadata", () => this.onTimeUpdate());

    document.getElementById("player-play-pause")?.addEventListener("click", () => this.togglePlay());
    document.getElementById("player-next")?.addEventListener("click", () => this.next());
    document.getElementById("player-prev")?.addEventListener("click", () => this.prev());
    document.getElementById("player-shuffle")?.addEventListener("click", () => this.toggleShuffle());
    document.getElementById("player-repeat")?.addEventListener("click", () => this.cycleRepeat());
    document.getElementById("player-like-btn")?.addEventListener("click", () => this.toggleLikeCurrent());

    const progressTrack = document.getElementById("player-progress-track");
    progressTrack?.addEventListener("click", (e) => this.seekFromClick(e, progressTrack));

    const volumeTrack = document.getElementById("player-volume-track");
    volumeTrack?.addEventListener("click", (e) => this.setVolumeFromClick(e, volumeTrack));

    this.audioEl.volume = 0.7;

    if (Auth.isLoggedIn()) {
      API.myFavorites().then((tracks) => {
        this.likedIds = new Set(tracks.map((t) => t.id));
      }).catch(() => {});
    }
  },

  // queueList: array of track objects; startIndex: which one to play first
  async playQueue(queueList, startIndex) {
    if (!requireLogin(() => {})) return;
    this.queue = queueList;
    await this.loadAndPlay(startIndex);
  },

  async loadAndPlay(index) {
    if (index < 0 || index >= this.queue.length) return;
    this.currentIndex = index;
    this.currentTrack = this.queue[index];
    this.renderNowPlaying();

    try {
      if (this.currentObjectUrl) {
        URL.revokeObjectURL(this.currentObjectUrl);
        this.currentObjectUrl = null;
      }
      const blob = await API.fetchStreamBlob(this.currentTrack.id);
      this.currentObjectUrl = URL.createObjectURL(blob);
      this.audioEl.src = this.currentObjectUrl;
      await this.audioEl.play();
      this.isPlaying = true;
      this.updatePlayPauseIcon();
      API.logPlay(this.currentTrack.id).catch(() => {});
    } catch (err) {
      if (err.status === 401) {
        requireLogin(() => {});
      } else {
        showToast("Couldn't play that track. " + (err.message || ""), true);
      }
    }
  },

  togglePlay() {
    if (!this.currentTrack) return;
    if (this.isPlaying) {
      this.audioEl.pause();
      this.isPlaying = false;
    } else {
      this.audioEl.play();
      this.isPlaying = true;
    }
    this.updatePlayPauseIcon();
  },

  next() {
    if (!this.queue.length) return;
    let nextIndex;
    if (this.shuffle) {
      nextIndex = Math.floor(Math.random() * this.queue.length);
    } else {
      nextIndex = this.currentIndex + 1;
      if (nextIndex >= this.queue.length) {
        if (this.repeatMode === "all") nextIndex = 0;
        else return;
      }
    }
    this.loadAndPlay(nextIndex);
  },

  prev() {
    if (!this.queue.length) return;
    if (this.audioEl.currentTime > 4) {
      this.audioEl.currentTime = 0;
      return;
    }
    let prevIndex = this.currentIndex - 1;
    if (prevIndex < 0) prevIndex = this.repeatMode === "all" ? this.queue.length - 1 : 0;
    this.loadAndPlay(prevIndex);
  },

  onEnded() {
    if (this.repeatMode === "one") {
      this.audioEl.currentTime = 0;
      this.audioEl.play();
      return;
    }
    this.next();
  },

  toggleShuffle() {
    this.shuffle = !this.shuffle;
    document.getElementById("player-shuffle")?.classList.toggle("active", this.shuffle);
  },

  cycleRepeat() {
    const order = ["none", "all", "one"];
    this.repeatMode = order[(order.indexOf(this.repeatMode) + 1) % order.length];
    const btn = document.getElementById("player-repeat");
    btn?.classList.toggle("active", this.repeatMode !== "none");
    btn?.setAttribute("title", `Repeat: ${this.repeatMode}`);
  },

  async toggleLikeCurrent() {
    if (!this.currentTrack) return;
    if (!requireLogin(() => {})) return;
    const id = this.currentTrack.id;
    try {
      if (this.likedIds.has(id)) {
        await API.removeFavorite(id);
        this.likedIds.delete(id);
      } else {
        await API.addFavorite(id);
        this.likedIds.add(id);
      }
      this.updateLikeIcon();
      document.dispatchEvent(new CustomEvent("favorites-changed"));
    } catch (err) {
      showToast(err.message || "Couldn't update favorite.", true);
    }
  },

  seekFromClick(e, track) {
    if (!this.audioEl.duration) return;
    const rect = track.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    this.audioEl.currentTime = fraction * this.audioEl.duration;
  },

  setVolumeFromClick(e, track) {
    const rect = track.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    this.audioEl.volume = fraction;
    const fill = track.querySelector(".fill");
    if (fill) fill.style.width = `${fraction * 100}%`;
  },

  onTimeUpdate() {
    const cur = document.getElementById("player-current-time");
    const dur = document.getElementById("player-duration");
    const fill = document.querySelector("#player-progress-track .fill");
    if (cur) cur.textContent = formatDuration(this.audioEl.currentTime);
    if (dur) dur.textContent = formatDuration(this.audioEl.duration);
    if (fill && this.audioEl.duration) {
      fill.style.width = `${(this.audioEl.currentTime / this.audioEl.duration) * 100}%`;
    }
  },

  updatePlayPauseIcon() {
    const btn = document.getElementById("player-play-pause");
    if (!btn) return;
    btn.innerHTML = this.isPlaying ? ICONS.pause : ICONS.play;
  },

  updateLikeIcon() {
    const btn = document.getElementById("player-like-btn");
    if (!btn || !this.currentTrack) return;
    const liked = this.likedIds.has(this.currentTrack.id);
    btn.classList.toggle("active", liked);
    btn.innerHTML = liked ? ICONS.heartFilled : ICONS.heart;
  },

  renderNowPlaying() {
    const thumb = document.getElementById("player-thumb");
    const title = document.getElementById("player-title");
    const artist = document.getElementById("player-artist");
    if (thumb) thumb.src = this.currentTrack.thumbnail_url || fallbackThumb(this.currentTrack.title);
    if (title) title.textContent = this.currentTrack.title;
    if (artist) artist.textContent = this.currentTrack.creator_name || "Unknown artist";
    this.updateLikeIcon();
  },
};

document.addEventListener("DOMContentLoaded", () => Player.init());
