import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { createAuthStore } from "../src/authStore.js";
import { createTodoStore } from "../src/store.js";

describe("Todo Express API", () => {
  let tempDir;
  let server;
  let baseUrl;
  let authHeaders;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "todo-demo-test-"));
    const todoStore = createTodoStore(join(tempDir, "todos.json"), {
      seedDefaults: false,
    });
    const authStore = createAuthStore(join(tempDir, "auth.json"));
    const app = createApp(todoStore, authStore);

    // Bind to port 0 so parallel or repeated test runs never collide on a port.
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    // Sign up an authenticated user for todo CRUD tests.
    const smsRes = await fetch(`${baseUrl}/api/auth/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+14155550101" }),
    });
    const { demoCode } = await smsRes.json();

    const verifyRes = await fetch(`${baseUrl}/api/auth/sms/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+14155550101", code: demoCode }),
    });
    const { verificationToken } = await verifyRes.json();

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "todouser",
        phone: "+14155550101",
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

  it("responds to health check", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  it("rejects unauthenticated todo requests", async () => {
    const res = await fetch(`${baseUrl}/api/todos`);
    assert.equal(res.status, 401);
  });

  it("creates, lists, updates, and deletes todos", async () => {
    // Initially empty
    let res = await fetch(`${baseUrl}/api/todos`, { headers: authHeaders });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { todos: [] });

    // Create with surrounding whitespace
    res = await fetch(`${baseUrl}/api/todos`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ title: "  Write tests  " }),
    });
    assert.equal(res.status, 201);
    const { todo } = await res.json();
    assert.equal(todo.title, "Write tests");
    assert.equal(todo.completed, false);
    assert.ok(todo.id);

    // Update completion and title
    res = await fetch(`${baseUrl}/api/todos/${todo.id}`, {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify({ completed: true, title: "Ship demo" }),
    });
    assert.equal(res.status, 200);
    const updatedBody = await res.json();
    assert.equal(updatedBody.todo.completed, true);
    assert.equal(updatedBody.todo.title, "Ship demo");

    // Delete single todo
    res = await fetch(`${baseUrl}/api/todos/${todo.id}`, {
      method: "DELETE",
      headers: authHeaders,
    });
    assert.equal(res.status, 204);

    // Confirm list is empty again
    res = await fetch(`${baseUrl}/api/todos`, { headers: authHeaders });
    assert.deepEqual(await res.json(), { todos: [] });
  });

  it("validates payloads and handles missing IDs", async () => {
    let res = await fetch(`${baseUrl}/api/todos`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ title: "   " }),
    });
    assert.equal(res.status, 400);

    res = await fetch(`${baseUrl}/api/todos/non-existent-id`, {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify({ completed: true }),
    });
    assert.equal(res.status, 404);

    res = await fetch(`${baseUrl}/api/todos/non-existent-id`, {
      method: "DELETE",
      headers: authHeaders,
    });
    assert.equal(res.status, 404);
  });

  it("clears only completed todos", async () => {
    const create = async (title) => {
      const res = await fetch(`${baseUrl}/api/todos`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ title }),
      });
      return (await res.json()).todo;
    };

    const activeTodo = await create("Keep me");
    const doneTodo = await create("Clear me");

    await fetch(`${baseUrl}/api/todos/${doneTodo.id}`, {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify({ completed: true }),
    });

    const clearRes = await fetch(`${baseUrl}/api/todos/completed`, {
      method: "DELETE",
      headers: authHeaders,
    });
    assert.equal(clearRes.status, 200);
    const body = await clearRes.json();
    assert.equal(body.removedCount, 1);
    assert.equal(body.todos.length, 1);
    assert.equal(body.todos[0].id, activeTodo.id);
  });
});
