/* Login + signup form handling. Both pages include this file; each block
   only wires up if its form actually exists on the current page. */

document.addEventListener("DOMContentLoaded", () => {
  // If already logged in, no reason to see the auth pages again.
  if (Auth.isLoggedIn()) {
    window.location.href = "index.html";
    return;
  }

  document.querySelectorAll("[data-oauth]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showToast("Social login isn't wired up in this starter project yet — please use email below.");
    });
  });

  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("login-error");
      const submitBtn = document.getElementById("login-submit");
      errBox.classList.remove("visible");
      submitBtn.disabled = true;
      submitBtn.textContent = "Logging in...";
      try {
        const res = await API.login({
          email: document.getElementById("login-email").value.trim(),
          password: document.getElementById("login-password").value,
        });
        Auth.setSession(res.access_token, res.user);
        window.location.href = "index.html";
      } catch (err) {
        errBox.textContent = err.message || "Couldn't log in. Please try again.";
        errBox.classList.add("visible");
        submitBtn.disabled = false;
        submitBtn.textContent = "Log in";
      }
    });
  }

  const signupForm = document.getElementById("signup-form");
  if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("signup-error");
      const submitBtn = document.getElementById("signup-submit");
      errBox.classList.remove("visible");

      const password = document.getElementById("signup-password").value;
      if (password.length < 8) {
        errBox.textContent = "Password must be at least 8 characters long.";
        errBox.classList.add("visible");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Creating account...";
      try {
        const res = await API.signup({
          first_name: document.getElementById("signup-first-name").value.trim(),
          last_name: document.getElementById("signup-last-name").value.trim(),
          email: document.getElementById("signup-email").value.trim(),
          password,
        });
        Auth.setSession(res.access_token, res.user);
        window.location.href = "index.html";
      } catch (err) {
        errBox.textContent = err.message || "Couldn't create your account. Please try again.";
        errBox.classList.add("visible");
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign up";
      }
    });
  }
});
