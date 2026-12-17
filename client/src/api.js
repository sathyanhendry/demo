const TODOS_BASE = "/api/todos";
const AUTH_BASE = "/api/auth";
const TOKEN_STORAGE_KEY = "todo_demo_auth_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function fetchCurrentUser() {
  const data = await request(`${AUTH_BASE}/me`);
  return data.user;
}

export async function checkUsername(username) {
  return request(`${AUTH_BASE}/check-username`, {
    method: "POST",
    body: JSON.stringify({ username }),
  });
}

export async function sendSmsCode(phone) {
  return request(`${AUTH_BASE}/sms/send`, {
    method: "POST",
    body: JSON.stringify({ phone }),
  });
}

export async function verifySmsCode(phone, code) {
  return request(`${AUTH_BASE}/sms/verify`, {
    method: "POST",
    body: JSON.stringify({ phone, code }),
  });
}

export async function signup({ username, phone, password, verificationToken }) {
  const data = await request(`${AUTH_BASE}/signup`, {
    method: "POST",
    body: JSON.stringify({ username, phone, password, verificationToken }),
  });
  setStoredToken(data.token);
  return data.user;
}

export async function login({ username, password }) {
  const data = await request(`${AUTH_BASE}/login`, {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  setStoredToken(data.token);
  return data.user;
}

export async function requestPasswordReset(username) {
  return request(`${AUTH_BASE}/forgot-password`, {
    method: "POST",
    body: JSON.stringify({ username }),
  });
}

export async function resetPassword({ username, resetCode, newPassword }) {
  return request(`${AUTH_BASE}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ username, resetCode, newPassword }),
  });
}

export async function logout() {
  try {
    await request(`${AUTH_BASE}/logout`, { method: "POST" });
  } finally {
    setStoredToken(null);
  }
}

export async function fetchTodos() {
  const data = await request(TODOS_BASE);
  return data.todos;
}

export async function createTodo(title) {
  const data = await request(TODOS_BASE, {
    method: "POST",
    body: JSON.stringify({ title }),
  });
  return data.todo;
}

export async function updateTodo(id, patch) {
  const data = await request(`${TODOS_BASE}/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return data.todo;
}

export async function deleteTodo(id) {
  await request(`${TODOS_BASE}/${id}`, {
    method: "DELETE",
  });
}

export async function clearCompletedTodos() {
  return request(`${TODOS_BASE}/completed`, {
    method: "DELETE",
  });
}

export async function sendSupportEmail({ email, message }) {
  return request("/api/support", {
    method: "POST",
    body: JSON.stringify({ email, message }),
  });
}

export async function fetchProfile() {
  const data = await request("/api/profile");
  return data.profile;
}

export async function saveProfile({ name, email, age }) {
  const data = await request("/api/profile", {
    method: "PUT",
    body: JSON.stringify({
      name,
      email,
      age: age === "" ? null : Number(age),
    }),
  });
  return data.profile;
}
