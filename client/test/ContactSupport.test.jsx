import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ContactSupport from "../src/components/ContactSupport.jsx";

describe("SPEC-3 Contact Support UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("TC-3-1 check the UI and character formating - opens email box, validates formatting, shows 24h message, and closes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          message: "Thank you! Our support team will contact in 24 hours.",
        }),
      })
    );

    render(<ContactSupport />);

    // Box starts closed
    expect(screen.queryByRole("dialog", { name: "Contact Support" })).toBeNull();

    // Open email send box
    fireEvent.click(screen.getByRole("button", { name: "Contact Support" }));
    const dialog = screen.getByRole("dialog", { name: "Contact Support" });
    expect(dialog).toBeTruthy();

    const emailInput = screen.getByLabelText("Your Email");
    const messageInput = screen.getByLabelText("Message");

    // Verify invalid email formatting is rejected on submit
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });
    fireEvent.change(messageInput, { target: { value: "Hello support" } });
    expect(screen.getByText("13/1000 characters")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByRole("alert").textContent).toContain(
      "Please enter a valid email address."
    );

    // Submit valid email and message; expect 24-hour confirmation
    fireEvent.change(emailInput, { target: { value: "user@example.com" } });
    fireEvent.change(messageInput, { target: { value: "Need help with login" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "will contact in 24 hours"
      );
    });

    // Close the box
    fireEvent.click(screen.getByRole("button", { name: "Close support box" }));
    expect(screen.queryByRole("dialog", { name: "Contact Support" })).toBeNull();
  });
});
