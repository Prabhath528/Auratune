/* Thin wrapper around fetch() that attaches the JWT and parses errors. */

const Auth = {
  getToken() {
    return localStorage.getItem(CONFIG.TOKEN_KEY);
  },
  setSession(token, user) {
    localStorage.setItem(CONFIG.TOKEN_KEY, token);
    localStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
  },
  getUser() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.USER_KEY) || "null");
    } catch {
      return null;
    }
  },
  setUser(user) {
    localStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
  },
  isLoggedIn() {
    return !!this.getToken();
  },
  logout() {
    localStorage.removeItem(CONFIG.TOKEN_KEY);
    localStorage.removeItem(CONFIG.USER_KEY);
    window.location.href = "login.html";
  },
};

async function apiRequest(path, { method = "GET", json, form, isBlob } = {}) {
  const headers = {};
  const token = Auth.getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    body = form; // FormData - browser sets the multipart boundary header itself
  }

  const resp = await fetch(`${CONFIG.API_BASE}${path}`, { method, headers, body });

  if (resp.status === 204) return null;

  if (!resp.ok) {
    let detail = `Request failed (${resp.status})`;
    try {
      const errJson = await resp.json();
      detail = errJson.detail || detail;
    } catch {
      /* ignore parse errors */
    }
    const err = new Error(detail);
    err.status = resp.status;
    throw err;
  }

  if (isBlob) return resp.blob();
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

const API = {
  // ---- auth ----
  signup: (data) => apiRequest("/auth/signup", { method: "POST", json: data }),
  login: (data) => apiRequest("/auth/login", { method: "POST", json: data }),
  me: () => apiRequest("/auth/me"),

  // ---- users ----
  updateProfile: (data) => apiRequest("/users/me", { method: "PUT", json: data }),
  uploadProfilePic: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiRequest("/users/me/profile-pic", { method: "POST", form: fd });
  },
  uploadCoverPic: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiRequest("/users/me/cover-pic", { method: "POST", form: fd });
  },
  becomeCreator: (data) => apiRequest("/users/me/become-creator", { method: "POST", json: data }),
  getPublicUser: (id) => apiRequest(`/users/${id}`),

  // ---- tracks ----
  browseTracks: (params = {}) => apiRequest(`/tracks${qs(params)}`),
  newReleases: (limit = 10) => apiRequest(`/tracks/new-releases${qs({ limit })}`),
  suggestedTracks: (lat, lon, limit = 12) => apiRequest(`/tracks/suggested${qs({ lat, lon, limit })}`),
  recentlyPlayed: (limit = 10) => apiRequest(`/tracks/recently-played${qs({ limit })}`),
  getTrack: (id) => apiRequest(`/tracks/${id}`),
  logPlay: (id) => apiRequest(`/tracks/${id}/play`, { method: "POST" }),
  streamUrl: (id) => `${CONFIG.API_BASE}/tracks/${id}/stream`,
  fetchStreamBlob: (id) => apiRequest(`/tracks/${id}/stream`, { isBlob: true }),
  addFavorite: (id) => apiRequest(`/tracks/${id}/favorite`, { method: "POST" }),
  removeFavorite: (id) => apiRequest(`/tracks/${id}/favorite`, { method: "DELETE" }),
  myFavorites: () => apiRequest("/tracks/favorites/mine"),

  // ---- creator studio ----
  myUploadedTracks: () => apiRequest("/creator/tracks"),
  uploadTrack: (formData) => apiRequest("/creator/tracks", { method: "POST", form: formData }),
  updateTrack: (id, data) => apiRequest(`/creator/tracks/${id}`, { method: "PUT", json: data }),
  updateTrackThumbnail: (id, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiRequest(`/creator/tracks/${id}/thumbnail`, { method: "POST", form: fd });
  },
  deleteTrack: (id) => apiRequest(`/creator/tracks/${id}`, { method: "DELETE" }),
  creatorStats: () => apiRequest("/creator/stats"),

  // ---- playlists ----
  myPlaylists: () => apiRequest("/playlists/mine"),
  createPlaylist: (data) => apiRequest("/playlists", { method: "POST", json: data }),
  getPlaylist: (id) => apiRequest(`/playlists/${id}`),
  updatePlaylist: (id, data) => apiRequest(`/playlists/${id}`, { method: "PUT", json: data }),
  updatePlaylistCover: (id, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiRequest(`/playlists/${id}/cover`, { method: "POST", form: fd });
  },
  deletePlaylist: (id) => apiRequest(`/playlists/${id}`, { method: "DELETE" }),
  addTrackToPlaylist: (playlistId, trackId) =>
    apiRequest(`/playlists/${playlistId}/tracks`, { method: "POST", json: { track_id: trackId } }),
  removeTrackFromPlaylist: (playlistId, trackId) =>
    apiRequest(`/playlists/${playlistId}/tracks/${trackId}`, { method: "DELETE" }),

  // ---- search ----
  search: (params = {}) => apiRequest(`/search${qs(params)}`),
  listTags: () => apiRequest("/search/tags"),

  // ---- weather ----
  currentWeather: (lat, lon) => apiRequest(`/weather/current${qs({ lat, lon })}`),
};

function qs(params) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (!entries.length) return "";
  const usp = new URLSearchParams();
  entries.forEach(([k, v]) => usp.append(k, v));
  return `?${usp.toString()}`;
}
