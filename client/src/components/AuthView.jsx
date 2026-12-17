import { useState } from "react";
import {
  checkUsername,
  login,
  requestPasswordReset,
  resetPassword,
  sendSmsCode,
  signup,
  verifySmsCode,
} from "../api.js";

/**
 * Handles Login, Sign Up (with username format check and SMS phone verification),
 * and Forgot Password recovery flows for SPEC-2.
 */
export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "signup" | "forgot"
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Login state
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Signup state
  const [signupUsername, setSignupUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState(null); // { valid, available, message }
  const [phone, setPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [smsSent, setSmsSent] = useState(false);
  const [demoSmsCode, setDemoSmsCode] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  // Forgot password state
  const [forgotUsername, setForgotUsername] = useState("");
  const [resetRequested, setResetRequested] = useState(false);
  const [demoResetCode, setDemoResetCode] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setNotice("");
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const user = await login({
        username: loginUsername.trim(),
        password: loginPassword,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckUsername() {
    const trimmed = signupUsername.trim();
    if (!trimmed) {
      setUsernameStatus({
        valid: false,
        available: false,
        message: "Enter a username first.",
      });
      return;
    }
    setError("");
    try {
      const res = await checkUsername(trimmed);
      setUsernameStatus({
        valid: true,
        available: res.available,
        message: res.available
          ? "Username format is valid and available."
          : "Username format is valid, but it is already taken.",
      });
    } catch (err) {
      setUsernameStatus({
        valid: false,
        available: false,
        message: err.message,
      });
    }
  }

  async function handleSendSms() {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await sendSmsCode(phone);
      setPhone(res.phone);
      setSmsSent(true);
      setVerificationToken("");
      setDemoSmsCode(res.demoCode || "");
      setNotice("SMS verification code sent.");
    } catch (err) {
      setError(err.message || "Could not send SMS code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifySms() {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await verifySmsCode(phone, smsCode);
      setVerificationToken(res.verificationToken);
      setNotice("Phone number verified.");
    } catch (err) {
      setError(err.message || "SMS verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignupSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const user = await signup({
        username: signupUsername.trim(),
        phone,
        password: signupPassword,
        verificationToken,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(err.message || "Sign up failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotRequest(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await requestPasswordReset(forgotUsername.trim());
      setResetRequested(true);
      setDemoResetCode(res.demoResetCode || "");
      setNotice(res.message);
    } catch (err) {
      setError(err.message || "Could not start password reset.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await resetPassword({
        username: forgotUsername.trim(),
        resetCode,
        newPassword,
      });
      setResetRequested(false);
      setDemoResetCode("");
      setResetCode("");
      setNewPassword("");
      setLoginUsername(forgotUsername.trim());
      setLoginPassword("");
      setMode("login");
      setNotice(res.message);
    } catch (err) {
      setError(err.message || "Could not reset password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-label="Authentication">
      <header className="header">
        <h1>To-Do List</h1>
        <p className="subtitle">Sign in or create an account to manage tasks</p>
      </header>

      <div className="auth-tabs" role="tablist" aria-label="Auth mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={`filter-btn ${mode === "login" ? "active" : ""}`}
          onClick={() => switchMode("login")}
        >
          Log In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          className={`filter-btn ${mode === "signup" ? "active" : ""}`}
          onClick={() => switchMode("signup")}
        >
          Sign Up
        </button>
        {mode === "forgot" && (
          <button
            type="button"
            role="tab"
            aria-selected
            className="filter-btn active"
          >
            Forgot Password
          </button>
        )}
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn-link"
            onClick={() => setError("")}
          >
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="notice-banner" role="status">
          <span>{notice}</span>
        </div>
      )}

      {mode === "login" && (
        <form className="auth-form" onSubmit={handleLoginSubmit}>
          <label className="field">
            <span>Username</span>
            <input
              type="text"
              className="add-input"
              value={loginUsername}
              onChange={(e) => setLoginUsername(e.target.value)}
              placeholder="e.g. jane_doe"
              autoComplete="username"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              className="add-input"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
            />
          </label>

          <div className="auth-actions">
            <button
              type="button"
              className="btn-link"
              onClick={() => {
                setForgotUsername(loginUsername);
                switchMode("forgot");
              }}
            >
              Forgot password?
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || !loginUsername.trim() || !loginPassword}
            >
              {busy ? "Logging in..." : "Log In"}
            </button>
          </div>
        </form>
      )}

      {mode === "signup" && (
        <form className="auth-form" onSubmit={handleSignupSubmit}>
          <div className="field">
            <label htmlFor="signup-username">Username</label>
            <div className="inline-group">
              <input
                id="signup-username"
                type="text"
                className="add-input"
                value={signupUsername}
                onChange={(e) => {
                  setSignupUsername(e.target.value);
                  setUsernameStatus(null);
                }}
                onBlur={handleCheckUsername}
                placeholder="3-30 chars, starts with a letter"
                autoComplete="username"
                required
              />
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleCheckUsername}
              >
                Check
              </button>
            </div>
            {usernameStatus && (
              <small
                className={`field-hint ${
                  usernameStatus.valid && usernameStatus.available
                    ? "hint-ok"
                    : "hint-error"
                }`}
              >
                {usernameStatus.message}
              </small>
            )}
          </div>

          <div className="field">
            <label htmlFor="signup-phone">Phone Number (SMS Verification)</label>
            <div className="inline-group">
              <input
                id="signup-phone"
                type="tel"
                className="add-input"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setVerificationToken("");
                }}
                placeholder="+14155552671"
                disabled={Boolean(verificationToken)}
                required
              />
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleSendSms}
                disabled={busy || !phone.trim() || Boolean(verificationToken)}
              >
                {smsSent ? "Resend SMS" : "Send SMS"}
              </button>
            </div>
          </div>

          {smsSent && !verificationToken && (
            <div className="field">
              <label htmlFor="signup-sms-code">SMS Code</label>
              <div className="inline-group">
                <input
                  id="signup-sms-code"
                  type="text"
                  className="add-input"
                  value={smsCode}
                  onChange={(e) => setSmsCode(e.target.value)}
                  placeholder="6-digit code"
                  maxLength={6}
                />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleVerifySms}
                  disabled={busy || !smsCode.trim()}
                >
                  Verify Code
                </button>
              </div>
              {demoSmsCode && (
                <small className="field-hint">
                  Demo SMS code: <code>{demoSmsCode}</code>
                </small>
              )}
            </div>
          )}

          {verificationToken && (
            <div className="verified-badge">Phone verified</div>
          )}

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              className="add-input"
              value={signupPassword}
              onChange={(e) => setSignupPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>

          <div className="auth-actions">
            <button
              type="button"
              className="btn-link"
              onClick={() => switchMode("login")}
            >
              Already have an account?
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                busy ||
                !signupUsername.trim() ||
                !verificationToken ||
                signupPassword.length < 8
              }
            >
              {busy ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
      )}

      {mode === "forgot" && (
        <div className="auth-form">
          <form className="auth-form" onSubmit={handleForgotRequest}>
            <label className="field">
              <span>Account Username</span>
              <div className="inline-group">
                <input
                  type="text"
                  className="add-input"
                  value={forgotUsername}
                  onChange={(e) => setForgotUsername(e.target.value)}
                  placeholder="Enter your username"
                  required
                />
                <button
                  type="submit"
                  className="btn btn-ghost"
                  disabled={busy || !forgotUsername.trim()}
                >
                  Send Code
                </button>
              </div>
            </label>
          </form>

          {resetRequested && (
            <form className="auth-form" onSubmit={handleResetSubmit}>
              {demoResetCode && (
                <small className="field-hint">
                  Demo reset code: <code>{demoResetCode}</code>
                </small>
              )}
              <label className="field">
                <span>Reset Code</span>
                <input
                  type="text"
                  className="add-input"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-digit reset code"
                  required
                />
              </label>

              <label className="field">
                <span>New Password</span>
                <input
                  type="password"
                  className="add-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  required
                />
              </label>

              <div className="auth-actions">
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => switchMode("login")}
                >
                  Back to Log In
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !resetCode.trim() || newPassword.length < 8}
                >
                  {busy ? "Resetting..." : "Reset Password"}
                </button>
              </div>
            </form>
          )}

          {!resetRequested && (
            <div className="auth-actions">
              <button
                type="button"
                className="btn-link"
                onClick={() => switchMode("login")}
              >
                Back to Log In
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
