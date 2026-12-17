import express from "express";
import cors from "cors";
import {
  normalizePhone,
  parseSupportMessage,
  parseTodoTitle,
  validateEmail,
  validateProfile,
  validateUsername,
} from "./validation.js";

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) {
    return null;
  }
  return header.slice("Bearer ".length).trim() || null;
}

/**
 * Builds the Express application with injected persistence so routes can be
 * tested against isolated temporary stores without binding a fixed port.
 */
export function createApp(store, authStore) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Public contact support endpoint for SPEC-3 so users can reach support
  // from both the login/signup page and the authenticated todo workspace.
  app.post("/api/support", (req, res) => {
    const emailCheck = validateEmail(req.body?.email);
    if (!emailCheck.valid) {
      return res.status(400).json({ error: emailCheck.error });
    }
    const messageCheck = parseSupportMessage(req.body?.message);
    if (!messageCheck.valid) {
      return res.status(400).json({ error: messageCheck.error });
    }
    return res.status(200).json({
      ok: true,
      email: emailCheck.email,
      message: "Thank you! Our support team will contact in 24 hours.",
    });
  });

  async function requireAuth(req, res, next) {
    try {
      const token = extractBearerToken(req);
      const user = await authStore.getUserByToken(token);
      if (!user) {
        return res.status(401).json({ error: "Authentication required." });
      }
      req.user = user;
      req.authToken = token;
      return next();
    } catch (error) {
      return next(error);
    }
  }

  // Shared handler for GET and POST username format + availability checks (TC-2-1).
  async function handleCheckUsername(req, res, next) {
    try {
      const raw =
        req.method === "GET" ? req.query?.username : req.body?.username;
      const result = validateUsername(raw);
      if (!result.valid) {
        return res.status(400).json({
          valid: false,
          available: false,
          error: result.error,
        });
      }
      const available = await authStore.isUsernameAvailable(result.username);
      return res.status(200).json({
        valid: true,
        available,
        username: result.username,
      });
    } catch (error) {
      return next(error);
    }
  }

  app.get("/api/auth/check-username", handleCheckUsername);
  app.post("/api/auth/check-username", handleCheckUsername);

  // Send SMS OTP for signup phone verification (AC-2 / TC-2-2).
  app.post("/api/auth/sms/send", async (req, res, next) => {
    try {
      const phoneCheck = normalizePhone(req.body?.phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({ error: phoneCheck.error });
      }
      const result = await authStore.createSmsVerification(phoneCheck.phone);
      // Demo-only: expose demoCode because no external SMS provider is configured.
      return res.status(200).json({
        sent: true,
        phone: result.phone,
        expiresInSeconds: result.expiresInSeconds,
        demoCode: result.code,
      });
    } catch (error) {
      return next(error);
    }
  });

  // Verify SMS OTP before account creation (AC-2 / TC-2-2).
  app.post("/api/auth/sms/verify", async (req, res, next) => {
    try {
      const phoneCheck = normalizePhone(req.body?.phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({ error: phoneCheck.error });
      }
      const code = req.body?.code;
      if (typeof code !== "string" && typeof code !== "number") {
        return res.status(400).json({ error: "Verification code is required." });
      }
      const verification = await authStore.verifySmsCode(
        phoneCheck.phone,
        String(code)
      );
      if (!verification.ok) {
        return res.status(400).json({ error: verification.error });
      }
      return res.status(200).json({
        verified: true,
        phone: verification.phone,
        verificationToken: verification.verificationToken,
      });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/auth/signup", async (req, res, next) => {
    try {
      const usernameCheck = validateUsername(req.body?.username);
      if (!usernameCheck.valid) {
        return res.status(400).json({ error: usernameCheck.error });
      }
      const phoneCheck = normalizePhone(req.body?.phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({ error: phoneCheck.error });
      }
      const password = req.body?.password;
      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({
          error: "Password must be at least 8 characters.",
        });
      }
      const verificationToken = req.body?.verificationToken;
      if (typeof verificationToken !== "string" || !verificationToken.trim()) {
        return res.status(400).json({
          error: "Phone number must be verified via SMS before signing up.",
        });
      }

      const created = await authStore.registerUser({
        username: usernameCheck.username,
        phone: phoneCheck.phone,
        password,
        verificationToken: verificationToken.trim(),
      });
      if (!created.ok) {
        return res.status(created.status).json({ error: created.error });
      }
      return res.status(201).json({
        user: created.user,
        token: created.token,
      });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/auth/login", async (req, res, next) => {
    try {
      const username = req.body?.username;
      const password = req.body?.password;
      if (
        typeof username !== "string" ||
        !username.trim() ||
        typeof password !== "string" ||
        !password
      ) {
        return res
          .status(400)
          .json({ error: "Username and password are required." });
      }

      const session = await authStore.authenticate(username.trim(), password);
      if (!session) {
        return res
          .status(401)
          .json({ error: "Invalid username or password." });
      }
      return res.status(200).json(session);
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.get("/api/profile", requireAuth, async (req, res, next) => {
    try {
      const profile = await authStore.getProfile(req.user.id);
      if (!profile) {
        return res.status(404).json({ error: "User not found." });
      }
      return res.status(200).json({ profile });
    } catch (error) {
      return next(error);
    }
  });

  app.put("/api/profile", requireAuth, async (req, res, next) => {
    try {
      const check = validateProfile(req.body ?? {});
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const profile = await authStore.updateProfile(req.user.id, check.profile);
      if (!profile) {
        return res.status(404).json({ error: "User not found." });
      }
      return res.status(200).json({ profile });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/auth/logout", requireAuth, async (req, res, next) => {
    try {
      await authStore.revokeToken(req.authToken);
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  });

  // Initiate password reset (AC-1).
  app.post("/api/auth/forgot-password", async (req, res, next) => {
    try {
      const usernameCheck = validateUsername(req.body?.username);
      if (!usernameCheck.valid) {
        return res.status(400).json({ error: usernameCheck.error });
      }
      const result = await authStore.requestPasswordReset(usernameCheck.username);
      // Demo-only: expose demoResetCode for local testing while keeping response status uniform.
      return res.status(200).json({
        ok: true,
        message:
          "If an account exists for that username, a password reset code has been generated.",
        demoResetCode: result.resetCode,
      });
    } catch (error) {
      return next(error);
    }
  });

  // Complete password reset using issued reset code (AC-1).
  app.post("/api/auth/reset-password", async (req, res, next) => {
    try {
      const usernameCheck = validateUsername(req.body?.username);
      if (!usernameCheck.valid) {
        return res.status(400).json({ error: usernameCheck.error });
      }
      const resetCode = req.body?.resetCode;
      if (typeof resetCode !== "string" && typeof resetCode !== "number") {
        return res.status(400).json({ error: "Reset code is required." });
      }
      const newPassword = req.body?.newPassword;
      if (typeof newPassword !== "string" || newPassword.length < 8) {
        return res.status(400).json({
          error: "New password must be at least 8 characters.",
        });
      }

      const updated = await authStore.resetPassword({
        username: usernameCheck.username,
        resetCode: String(resetCode),
        newPassword,
      });
      if (!updated.ok) {
        return res.status(400).json({ error: updated.error });
      }
      return res.status(200).json({
        ok: true,
        message: "Password updated. You can now log in.",
      });
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/todos", requireAuth, async (req, res, next) => {
    try {
      const todos = await store.list(req.user.id);
      res.json({ todos });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/todos", requireAuth, async (req, res, next) => {
    try {
      const title = parseTodoTitle(req.body?.title);
      if (!title) {
        return res.status(400).json({
          error: "Title must be a non-empty string up to 200 characters.",
        });
      }
      const todo = await store.create(title, req.user.id);
      return res.status(201).json({ todo });
    } catch (error) {
      return next(error);
    }
  });

  app.patch("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const patch = {};

      if (Object.hasOwn(req.body ?? {}, "title")) {
        const title = parseTodoTitle(req.body.title);
        if (!title) {
          return res.status(400).json({
            error: "Title must be a non-empty string up to 200 characters.",
          });
        }
        patch.title = title;
      }

      if (Object.hasOwn(req.body ?? {}, "completed")) {
        if (typeof req.body.completed !== "boolean") {
          return res.status(400).json({
            error: "Completed must be a boolean.",
          });
        }
        patch.completed = req.body.completed;
      }

      if (Object.keys(patch).length === 0) {
        return res.status(400).json({
          error: "Provide at least one field to update (title or completed).",
        });
      }

      const todo = await store.update(req.params.id, patch, req.user.id);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found." });
      }
      return res.json({ todo });
    } catch (error) {
      return next(error);
    }
  });

  app.delete("/api/todos/completed", requireAuth, async (req, res, next) => {
    try {
      const result = await store.clearCompleted(req.user.id);
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });

  app.delete("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const removed = await store.remove(req.params.id, req.user.id);
      if (!removed) {
        return res.status(404).json({ error: "Todo not found." });
      }
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  });

  // Return JSON errors for malformed JSON payloads or unexpected server faults
  // instead of Express's default HTML error page.
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON payload." });
    }
    console.error("Unhandled server error:", err);
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
