import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  randomBytes,
  randomInt,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

const EMPTY_AUTH_STATE = {
  users: [],
  sessions: [],
  smsVerifications: [],
  passwordResets: [],
};

const SMS_TTL_MS = 5 * 60 * 1000;
const RESET_TTL_MS = 10 * 60 * 1000;

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, originalHex] = String(storedHash).split(":");
  if (!salt || !originalHex) {
    return false;
  }
  const derived = scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) {
    return false;
  }
  return timingSafeEqual(derived, original);
}

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    phone: user.phone,
    phoneVerified: Boolean(user.phoneVerified),
    createdAt: user.createdAt,
  };
}

/**
 * JSON file-backed authentication store supporting user accounts, sessions,
 * SMS phone verification codes, and password reset tokens.
 */
export function createAuthStore(filePath) {
  // Serialize file reads/writes to prevent lost updates across concurrent auth requests.
  let writeQueue = Promise.resolve();

  async function readState() {
    await mkdir(dirname(filePath), { recursive: true });
    try {
      const raw = await readFile(filePath, "utf8");
      const parsed = JSON.parse(raw);
      return {
        users: parsed.users ?? [],
        sessions: parsed.sessions ?? [],
        smsVerifications: parsed.smsVerifications ?? [],
        passwordResets: parsed.passwordResets ?? [],
      };
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
      await writeFile(
        filePath,
        JSON.stringify(EMPTY_AUTH_STATE, null, 2),
        "utf8"
      );
      return structuredClone(EMPTY_AUTH_STATE);
    }
  }

  async function saveState(state) {
    await writeFile(filePath, JSON.stringify(state, null, 2), "utf8");
  }

  function enqueue(operation) {
    const next = writeQueue.then(operation, operation);
    writeQueue = next.catch(() => {});
    return next;
  }

  return {
    isUsernameAvailable(username) {
      return enqueue(async () => {
        const state = await readState();
        const lower = username.toLowerCase();
        return !state.users.some((u) => u.username.toLowerCase() === lower);
      });
    },

    createSmsVerification(phone) {
      return enqueue(async () => {
        const state = await readState();
        const now = Date.now();
        const code = String(randomInt(100000, 1000000));
        // Replace any previous pending verification for the same phone number.
        state.smsVerifications = state.smsVerifications.filter(
          (entry) => entry.phone !== phone && entry.expiresAt > now
        );
        state.smsVerifications.push({
          phone,
          code,
          expiresAt: now + SMS_TTL_MS,
          verified: false,
          verificationToken: null,
        });
        await saveState(state);
        return { phone, code, expiresInSeconds: Math.floor(SMS_TTL_MS / 1000) };
      });
    },

    verifySmsCode(phone, code) {
      return enqueue(async () => {
        const state = await readState();
        const now = Date.now();
        const entry = state.smsVerifications.find(
          (item) => item.phone === phone
        );
        if (!entry || entry.expiresAt <= now) {
          return {
            ok: false,
            error: "Verification code expired or not requested.",
          };
        }
        if (entry.code !== String(code).trim()) {
          return { ok: false, error: "Invalid SMS verification code." };
        }
        entry.verified = true;
        entry.verificationToken = randomBytes(24).toString("hex");
        await saveState(state);
        return {
          ok: true,
          phone,
          verificationToken: entry.verificationToken,
        };
      });
    },

    registerUser({ username, phone, password, verificationToken }) {
      return enqueue(async () => {
        const state = await readState();
        const now = Date.now();

        const lower = username.toLowerCase();
        if (state.users.some((u) => u.username.toLowerCase() === lower)) {
          return { ok: false, status: 409, error: "Username is already taken." };
        }
        if (state.users.some((u) => u.phone === phone)) {
          return {
            ok: false,
            status: 409,
            error: "Phone number is already registered.",
          };
        }

        const smsEntry = state.smsVerifications.find(
          (item) =>
            item.phone === phone &&
            item.verified &&
            item.verificationToken === verificationToken &&
            item.expiresAt > now
        );
        if (!smsEntry) {
          return {
            ok: false,
            status: 400,
            error: "Phone number must be verified via SMS before signing up.",
          };
        }

        const user = {
          id: randomUUID(),
          username,
          phone,
          passwordHash: hashPassword(password),
          phoneVerified: true,
          createdAt: new Date().toISOString(),
        };
        const token = randomBytes(32).toString("hex");

        state.users.push(user);
        state.sessions.push({
          token,
          userId: user.id,
          createdAt: new Date().toISOString(),
        });
        // Consume the verification record so the same token cannot be replayed.
        state.smsVerifications = state.smsVerifications.filter(
          (item) => item.phone !== phone
        );
        await saveState(state);

        return { ok: true, user: toPublicUser(user), token };
      });
    },

    authenticate(username, password) {
      return enqueue(async () => {
        const state = await readState();
        const lower = username.toLowerCase();
        const user = state.users.find(
          (u) => u.username.toLowerCase() === lower
        );
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return null;
        }
        const token = randomBytes(32).toString("hex");
        state.sessions.push({
          token,
          userId: user.id,
          createdAt: new Date().toISOString(),
        });
        await saveState(state);
        return { user: toPublicUser(user), token };
      });
    },

    getUserByToken(token) {
      return enqueue(async () => {
        if (!token) {
          return null;
        }
        const state = await readState();
        const session = state.sessions.find((s) => s.token === token);
        if (!session) {
          return null;
        }
        const user = state.users.find((u) => u.id === session.userId);
        return user ? toPublicUser(user) : null;
      });
    },

    revokeToken(token) {
      return enqueue(async () => {
        const state = await readState();
        const before = state.sessions.length;
        state.sessions = state.sessions.filter((s) => s.token !== token);
        if (state.sessions.length !== before) {
          await saveState(state);
        }
      });
    },

    requestPasswordReset(username) {
      return enqueue(async () => {
        const state = await readState();
        const now = Date.now();
        const lower = username.toLowerCase();
        const user = state.users.find(
          (u) => u.username.toLowerCase() === lower
        );
        if (!user) {
          return { issued: false, resetCode: null };
        }
        const resetCode = String(randomInt(100000, 1000000));
        state.passwordResets = state.passwordResets.filter(
          (item) => item.userId !== user.id && item.expiresAt > now
        );
        state.passwordResets.push({
          userId: user.id,
          username: user.username,
          resetCode,
          expiresAt: now + RESET_TTL_MS,
        });
        await saveState(state);
        return { issued: true, resetCode };
      });
    },

    resetPassword({ username, resetCode, newPassword }) {
      return enqueue(async () => {
        const state = await readState();
        const now = Date.now();
        const lower = username.toLowerCase();
        const user = state.users.find(
          (u) => u.username.toLowerCase() === lower
        );
        if (!user) {
          return { ok: false, error: "Invalid or expired reset code." };
        }
        const resetEntry = state.passwordResets.find(
          (item) => item.userId === user.id && item.expiresAt > now
        );
        if (!resetEntry || resetEntry.resetCode !== String(resetCode).trim()) {
          return { ok: false, error: "Invalid or expired reset code." };
        }

        user.passwordHash = hashPassword(newPassword);
        // Invalidate existing sessions and consumed reset tokens after a password change.
        state.sessions = state.sessions.filter((s) => s.userId !== user.id);
        state.passwordResets = state.passwordResets.filter(
          (item) => item.userId !== user.id
        );
        await saveState(state);
        return { ok: true };
      });
    },

    getProfile(userId) {
      return enqueue(async () => {
        const state = await readState();
        const user = state.users.find((u) => u.id === userId);
        if (!user) {
          return null;
        }
        return (
          user.profile ?? {
            name: "",
            email: "",
            age: null,
          }
        );
      });
    },

    updateProfile(userId, profile) {
      return enqueue(async () => {
        const state = await readState();
        const user = state.users.find((u) => u.id === userId);
        if (!user) {
          return null;
        }
        user.profile = {
          name: profile.name,
          email: profile.email,
          age: profile.age,
        };
        await saveState(state);
        return user.profile;
      });
    },
  };
}
