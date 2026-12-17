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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates and normalizes an email address for contact support submissions.
 */
export function validateEmail(value) {
  if (typeof value !== "string") {
    return { valid: false, error: "Email address must be a string." };
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) {
    return { valid: false, error: "Please enter a valid email address." };
  }
  return { valid: true, email: trimmed.toLowerCase() };
}

/**
 * Validates and formats a support message body (1-1000 characters after trimming).
 */
export function parseSupportMessage(value) {
  if (typeof value !== "string") {
    return { valid: false, error: "Support message must be a string." };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 1000) {
    return {
      valid: false,
      error: "Support message must be between 1 and 1000 characters.",
    };
  }
  return { valid: true, message: trimmed };
}

/**
 * Validates profile fields for SPEC-4: name and email are required; age is optional.
 */
export function validateProfile({ name, email, age }) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
    return {
      valid: false,
      error: "Name is required and must be up to 100 characters.",
    };
  }
  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) {
    return { valid: false, error: emailCheck.error };
  }

  let parsedAge = null;
  if (age !== undefined && age !== null && age !== "") {
    const num = Number(age);
    if (!Number.isInteger(num) || num < 0 || num > 150) {
      return {
        valid: false,
        error: "Age must be a whole number between 0 and 150.",
      };
    }
    parsedAge = num;
  }

  return {
    valid: true,
    profile: {
      name: name.trim(),
      email: emailCheck.email,
      age: parsedAge,
    },
  };
}
