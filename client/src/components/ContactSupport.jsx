import { useState } from "react";
import { sendSupportEmail } from "../api.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGE_LENGTH = 1000;

/**
 * Contact Support trigger and expandable email send box for SPEC-3.
 * Validates email and message formatting and displays the 24-hour SLA notice on send.
 */
export default function ContactSupport() {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [sending, setSending] = useState(false);

  function openBox() {
    setIsOpen(true);
    setError("");
    setConfirmation("");
  }

  function closeBox() {
    setIsOpen(false);
    setError("");
    setConfirmation("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;

    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!trimmedMessage || trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      setError(
        `Support message must be between 1 and ${MAX_MESSAGE_LENGTH} characters.`
      );
      return;
    }

    setSending(true);
    setError("");
    try {
      const res = await sendSupportEmail({
        email: trimmedEmail,
        message: trimmedMessage,
      });
      setConfirmation(
        res.message || "Thank you! Our support team will contact in 24 hours."
      );
      setEmail("");
      setMessage("");
    } catch (err) {
      setError(err.message || "Could not send support message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="support-container">
      <div className="support-trigger-row">
        <button
          type="button"
          className="btn btn-ghost support-btn"
          onClick={() => (isOpen ? closeBox() : openBox())}
          aria-expanded={isOpen}
        >
          Contact Support
        </button>
      </div>

      {isOpen && (
        <section
          className="support-box"
          role="dialog"
          aria-label="Contact Support"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              closeBox();
            }
          }}
        >
          <div className="support-box-header">
            <h2>Contact Support</h2>
            <button
              type="button"
              className="btn btn-small btn-ghost"
              onClick={closeBox}
              aria-label="Close support box"
            >
              Close
            </button>
          </div>

          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
            </div>
          )}

          {confirmation ? (
            <div className="notice-banner" role="status">
              <p className="support-confirmation">{confirmation}</p>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <label className="field">
                <span>Your Email</span>
                <input
                  type="email"
                  className="add-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  aria-label="Your Email"
                  required
                />
              </label>

              <label className="field">
                <span>Message</span>
                <textarea
                  className="add-input support-textarea"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe how we can help..."
                  maxLength={MAX_MESSAGE_LENGTH}
                  rows={4}
                  aria-label="Message"
                  required
                />
                <small className="field-hint support-char-count">
                  {message.length}/{MAX_MESSAGE_LENGTH} characters
                </small>
              </label>

              <div className="auth-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={closeBox}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={sending}
                >
                  {sending ? "Sending..." : "Send"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
