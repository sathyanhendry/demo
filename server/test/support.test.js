import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { createAuthStore } from "../src/authStore.js";
import { createTodoStore } from "../src/store.js";

describe("SPEC-3 Contact Support API", () => {
  let tempDir;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "todo-support-test-"));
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

  it("validates email and message formatting and returns 24-hour message", async () => {
    const badEmailRes = await fetch(`${baseUrl}/api/support`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "bad-email", message: "Help please" }),
    });
    assert.equal(badEmailRes.status, 400);

    const emptyMsgRes = await fetch(`${baseUrl}/api/support`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com", message: "   " }),
    });
    assert.equal(emptyMsgRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/support`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "  USER@Example.com ",
        message: "  Cannot reset password  ",
      }),
    });
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.ok, true);
    assert.equal(body.email, "user@example.com");
    assert.match(body.message, /will contact in 24 hours/);
  });
});
