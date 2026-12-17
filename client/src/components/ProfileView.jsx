import { useEffect, useState } from "react";
import { fetchProfile, saveProfile } from "../api.js";

/**
 * Minimal user profile page for SPEC-4 (name, email, age).
 * Save remains disabled until both required fields (name and email) are entered.
 */
export default function ProfileView({ onAuthExpired }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const profile = await fetchProfile();
        if (!cancelled) {
          setName(profile.name || "");
          setEmail(profile.email || "");
          setAge(profile.age ?? "");
        }
      } catch (err) {
        if (!cancelled) {
          if (err.status === 401) {
            onAuthExpired();
          } else {
            setError(err.message || "Failed to load profile.");
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [onAuthExpired]);

  const canSave = Boolean(name.trim() && email.trim());

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSave || saving) return;

    setSaving(true);
    setError("");
    setSavedMessage("");
    try {
      const updated = await saveProfile({ name, email, age });
      setName(updated.name);
      setEmail(updated.email);
      setAge(updated.age ?? "");
      setSavedMessage("Profile saved.");
    } catch (err) {
      if (err.status === 401) {
        onAuthExpired();
      } else {
        setError(err.message || "Could not save profile.");
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="empty-state">Loading profile...</p>;
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}
      {savedMessage && (
        <div className="notice-banner" role="status">
          <span>{savedMessage}</span>
        </div>
      )}

      <label className="field">
        <span>Name *</span>
        <input
          type="text"
          className="add-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          required
        />
      </label>

      <label className="field">
        <span>Email *</span>
        <input
          type="email"
          className="add-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          required
        />
      </label>

      <label className="field">
        <span>Age</span>
        <input
          type="number"
          className="add-input"
          value={age}
          onChange={(e) => setAge(e.target.value)}
          placeholder="Optional"
          min={0}
          max={150}
        />
      </label>

      <div className="auth-actions">
        <span className="field-hint">Name and email are required</span>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!canSave || saving}
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}
