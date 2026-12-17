import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App.jsx";

describe("SPEC-5 Header Logout UI", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders Log out button in the header, calls /api/auth/logout, and clears session", async () => {
    localStorage.setItem("todo_demo_auth_token", "demo-session-token");

    const fetchMock = vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ user: { id: "u1", username: "jane_doe" } }),
        };
      }
      if (url === "/api/todos") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ todos: [] }),
        };
      }
      if (url === "/api/auth/logout") {
        return { ok: true, status: 204 };
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    const header = await screen.findByRole("banner");
    const logoutBtn = within(header).getByRole("button", { name: "Log out" });
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Log In" })).toBeTruthy();
    });

    expect(localStorage.getItem("todo_demo_auth_token")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST" })
    );
  });
});
