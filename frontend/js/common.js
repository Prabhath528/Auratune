/* Shared chrome behaviour used on every logged-area page:
   - fills in the avatar + user menu
   - shows/hides the Creator Studio vs Become a Creator nav links
   - wires the mobile sidebar toggle
   - provides requireLogin() for gating playback / uploads / playlists
*/

function ensureLoginModal() {
  if (document.getElementById("login-required-modal")) return;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.id = "login-required-modal";
  overlay.innerHTML = `
    <div class="modal">
      <h3>Create a free account to listen</h3>
      <p>Browsing is open to everyone, but you'll need an account to play songs, like tracks, and build playlists.</p>
      <div class="modal-actions">
        <a class="btn btn-primary btn-block" href="signup.html">Create account</a>
        <a class="btn btn-outline btn-block" href="login.html">I already have one</a>
        <button class="btn btn-outline btn-block" id="login-modal-close" type="button">Not now</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  document.getElementById("login-modal-close").addEventListener("click", () => {
    overlay.classList.remove("open");
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
}

function requireLogin(onAuthenticated) {
  if (Auth.isLoggedIn()) {
    onAuthenticated();
    return true;
  }
  ensureLoginModal();
  document.getElementById("login-required-modal").classList.add("open");
  return false;
}

function renderAvatar(el, user) {
  if (!el) return;
  if (user && user.profile_pic_url) {
    el.innerHTML = `<img src="${user.profile_pic_url}" alt="${user.first_name}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
  } else {
    el.textContent = initials(user ? user.first_name : "", user ? user.last_name : "");
  }
}

function initChrome() {
  const user = Auth.getUser();
  const loggedIn = Auth.isLoggedIn();

  document.querySelectorAll("[data-user-avatar]").forEach((el) => renderAvatar(el, user));
  document.querySelectorAll("[data-user-name]").forEach((el) => {
    el.textContent = user ? `${user.first_name} ${user.last_name}` : "Guest";
  });

  // Show creator studio link only for creators; "become a creator" only for non-creators.
  document.querySelectorAll("[data-creator-only]").forEach((el) => {
    el.style.display = loggedIn && user && user.is_creator ? "" : "none";
  });
  document.querySelectorAll("[data-non-creator-only]").forEach((el) => {
    el.style.display = loggedIn && user && !user.is_creator ? "" : "none";
  });
  document.querySelectorAll("[data-logged-in-only]").forEach((el) => {
    el.style.display = loggedIn ? "" : "none";
  });
  document.querySelectorAll("[data-logged-out-only]").forEach((el) => {
    el.style.display = loggedIn ? "none" : "";
  });

  // User menu dropdown
  const trigger = document.getElementById("user-menu-trigger");
  const dropdown = document.getElementById("user-menu-dropdown");
  if (trigger && dropdown) {
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      dropdown.classList.toggle("open");
    });
    document.addEventListener("click", () => dropdown.classList.remove("open"));
  }

  // Logout
  document.querySelectorAll("[data-logout]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      Auth.logout();
    });
  });

  // Mobile sidebar toggle
  const menuToggle = document.getElementById("menu-toggle");
  const sidebar = document.querySelector(".sidebar, .studio-sidebar");
  if (menuToggle && sidebar) {
    menuToggle.addEventListener("click", () => sidebar.classList.toggle("open"));
  }

  // Top search bar -> redirect to home with ?q= so search results render there
  const searchInput = document.getElementById("global-search-input");
  if (searchInput) {
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && searchInput.value.trim()) {
        const q = encodeURIComponent(searchInput.value.trim());
        if (window.location.pathname.endsWith("index.html") || window.location.pathname === "/") {
          if (typeof runSearch === "function") runSearch(searchInput.value.trim());
        } else {
          window.location.href = `index.html?q=${q}`;
        }
      }
    });
  }

  ensureLoginModal();
}

document.addEventListener("DOMContentLoaded", initChrome);
