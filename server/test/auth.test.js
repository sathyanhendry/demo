import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { createAuthStore } from "../src/authStore.js";
import { createTodoStore } from "../src/store.js";

describe("SPEC-2 Login and Sign up API", () => {
  let tempDir;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "todo-auth-test-"));
    const todoStore = createTodoStore(join(tempDir, "todos.json"), {
      seedDefaults: false,
    });
    const authStore = createAuthStore(join(tempDir, "auth.json"));
    const app = createApp(todoStore, authStore);

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  async function verifyPhone(phone) {
    const sendRes = await fetch(`${baseUrl}/api/auth/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    assert.equal(sendRes.status, 200);
    const sendBody = await sendRes.json();

    const verifyRes = await fetch(`${baseUrl}/api/auth/sms/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, code: sendBody.demoCode }),
    });
    assert.equal(verifyRes.status, 200);
    return verifyRes.json();
  }

  it("TC-2-1 check the name format - returns 200 for valid username and 400 for invalid format", async () => {
    const validRes = await fetch(`${baseUrl}/api/auth/check-username`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "alice_01" }),
    });
    assert.equal(validRes.status, 200);
    const validBody = await validRes.json();
    assert.equal(validBody.valid, true);
    assert.equal(validBody.available, true);
    assert.equal(validBody.username, "alice_01");

    const invalidRes = await fetch(`${baseUrl}/api/auth/check-username`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "1 invalid name" }),
    });
    assert.equal(invalidRes.status, 400);
    const invalidBody = await invalidRes.json();
    assert.equal(invalidBody.valid, false);
  });

  it("TC-2-2 check sms - sends SMS code and verifies it with 200 response", async () => {
    const sendRes = await fetch(`${baseUrl}/api/auth/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+14155552671" }),
    });
    assert.equal(sendRes.status, 200);
    const sendBody = await sendRes.json();
    assert.equal(sendBody.sent, true);
    assert.match(sendBody.demoCode, /^\d{6}$/);

    const badVerifyRes = await fetch(`${baseUrl}/api/auth/sms/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+14155552671", code: "000000" }),
    });
    if (sendBody.demoCode !== "000000") {
      assert.equal(badVerifyRes.status, 400);
    }

    const verifyRes = await fetch(`${baseUrl}/api/auth/sms/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "+14155552671",
        code: sendBody.demoCode,
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.equal(verifyBody.verified, true);
    assert.ok(verifyBody.verificationToken);
  });

  it("requires verified phone during signup and supports login", async () => {
    const unverifiedRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "bob_smith",
        phone: "+14155552672",
        password: "password123",
        verificationToken: "not-verified",
      }),
    });
    assert.equal(unverifiedRes.status, 400);

    const { verificationToken } = await verifyPhone("+14155552672");
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "bob_smith",
        phone: "+14155552672",
        password: "password123",
        verificationToken,
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupBody = await signupRes.json();
    assert.equal(signupBody.user.username, "bob_smith");
    assert.equal(signupBody.user.phoneVerified, true);
    assert.ok(signupBody.token);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "bob_smith",
        password: "password123",
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.equal(loginBody.user.username, "bob_smith");
    assert.ok(loginBody.token);
  });

  it("supports forgot password reset flow", async () => {
    const { verificationToken } = await verifyPhone("+14155552673");
    await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "reset_user",
        phone: "+14155552673",
        password: "oldPassword1",
        verificationToken,
      }),
    });

    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "reset_user" }),
    });
    assert.equal(forgotRes.status, 200);
    const { demoResetCode } = await forgotRes.json();
    assert.match(demoResetCode, /^\d{6}$/);

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "reset_user",
        resetCode: demoResetCode,
        newPassword: "newPassword2",
      }),
    });
    assert.equal(resetRes.status, 200);

    const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "reset_user",
        password: "oldPassword1",
      }),
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "reset_user",
        password: "newPassword2",
      }),
    });
    assert.equal(newLogin.status, 200);
  });

  it("TC-5-1 logout test - revokes bearer token and rejects subsequent authenticated requests", async () => {
    const { verificationToken } = await verifyPhone("+14155552674");
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "logout_user",
        phone: "+14155552674",
        password: "password123",
        verificationToken,
      }),
    });
    assert.equal(signupRes.status, 201);
    const { token } = await signupRes.json();

    // Token works before logout
    const meBefore = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meBefore.status, 200);

    // Logout revokes the active session token
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(logoutRes.status, 204);

    // Revoked token is rejected on /api/auth/me, /api/todos, and /api/auth/logout
    const meAfter = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meAfter.status, 401);

    const todosAfter = await fetch(`${baseUrl}/api/todos`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(todosAfter.status, 401);

    const secondLogout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(secondLogout.status, 401);
  });
});
