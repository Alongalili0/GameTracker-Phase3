import { isDemo, service } from "./api.js";

const error = document.querySelector("#auth-error");
function showError(problem) {
  error.textContent = problem.message || "Please try again.";
  error.hidden = false;
}

document.querySelector(isDemo ? "#demo-auth" : "#live-auth").hidden = false;
if (isDemo) document.querySelector("#auth-title").textContent = "Try Game Tracker";
document.querySelector("#demo-login").addEventListener("click", () => {
  try {
    service.enterDemo();
    location.replace("index.html");
  } catch (problem) {
    showError(problem);
  }
});

const form = document.querySelector("#auth-form");
const submit = document.querySelector("#auth-submit");
const toggle = document.querySelector("#auth-toggle");
let register = false;

toggle.addEventListener("click", () => {
  register = !register;
  document.querySelector("#username-field").hidden = !register;
  form.elements.username.required = register;
  form.elements.username.disabled = !register;
  form.elements.password.autocomplete = register ? "new-password" : "current-password";
  document.querySelector("#auth-title").textContent = register ? "Create an account" : "Sign in";
  submit.textContent = register ? "Create account" : "Sign in";
  toggle.textContent = register ? "Back to sign in" : "Create an account";
  error.hidden = true;
});
form.elements.username.disabled = true;

form.addEventListener("submit", async event => {
  event.preventDefault();
  error.hidden = true;
  submit.disabled = toggle.disabled = true;
  const credentials = Object.fromEntries(new FormData(form));
  credentials.email = credentials.email.trim();
  if (register) credentials.username = credentials.username.trim();
  try {
    if (register && !credentials.username) throw new Error("Enter a username.");
    await service.signIn(credentials, register);
    location.replace("index.html");
  } catch (problem) {
    showError(problem);
    submit.disabled = toggle.disabled = false;
  }
});
