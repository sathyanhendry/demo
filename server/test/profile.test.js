import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { createAuthStore } from "../src/authStore.js";
import { createTodoStore } from "../src/store.js";

describe("SPEC-4 User Profile API", () => {
  let tempDir;
  let server;
  let baseUrl;
  let authHeaders;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "todo-profile-test-"));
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

    const smsRes = await fetch(`${baseUrl}/api/auth/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+14155550199" }),
    });
    const { demoCode } = await smsRes.json();

    const verifyRes = await fetch(`${baseUrl}/api/auth/sms/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+14155550199", code: demoCode }),
    });
    const { verificationToken } = await verifyRes.json();

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "profile_user",
        phone: "+14155550199",
        password: "password123",
        verificationToken,
      }),
    });
    const { token } = await signupRes.json();
    authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  });

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("TC-4-1 enable save after email and name added - returns 200 when name and email are saved and 400 when missing", async () => {
    const initialRes = await fetch(`${baseUrl}/api/profile`, {
      headers: authHeaders,
    });
    assert.equal(initialRes.status, 200);
    assert.deepEqual(await initialRes.json(), {
      profile: { name: "", email: "", age: null },
    });

    const missingEmailRes = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ name: "Jane Doe", email: "" }),
    });
    assert.equal(missingEmailRes.status, 400);

    const missingNameRes = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ name: " ", email: "jane@example.com" }),
    });
    assert.equal(missingNameRes.status, 400);

    const saveRes = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        name: "Jane Doe",
        email: "Jane@Example.com",
        age: 29,
      }),
    });
    assert.equal(saveRes.status, 200);
    assert.deepEqual(await saveRes.json(), {
      profile: { name: "Jane Doe", email: "jane@example.com", age: 29 },
    });
  });
});
