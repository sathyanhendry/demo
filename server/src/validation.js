const USERNAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_.-]{2,29}$/;
const PHONE_DIGITS_REGEX = /^\+?[1-9]\d{9,14}$/;

/**
 * Validates username format for signup, availability checks, and password reset.
 * Enforces 3-30 characters starting with an ASCII letter so usernames are URL- and display-safe.
 */
export function validateUsername(value) {
  if (typeof value !== "string") {
    return { valid: false, error: "Username must be a string." };
  }
  const trimmed = value.trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      error:
        "Username must be 3-30 characters, start with a letter, and contain only letters, numbers, '.', '_', or '-'.",
    };
  }
  return { valid: true, username: trimmed };
}

/**
 * Normalizes and validates a phone number string (10-15 digits, optional leading '+').
 */
export function normalizePhone(value) {
  if (typeof value !== "string") {
    return { valid: false, error: "Phone number must be a string." };
  }
  const stripped = value.replace(/[\s()-]/g, "").trim();
  if (!PHONE_DIGITS_REGEX.test(stripped)) {
    return {
      valid: false,
      error:
        "Phone number must contain 10 to 15 digits (optionally starting with '+').",
    };
  }
  // Canonicalize to a leading '+' so formatting differences map to the same verification record.
  const normalized = stripped.startsWith("+") ? stripped : `+${stripped}`;
  return { valid: true, phone: normalized };
}

/**
 * Validates and normalizes a todo title string.
 * Returns null if the value is not a non-empty string after trimming.
 */
export function parseTodoTitle(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 200) {
    return null;
  }
  return trimmed;
}
