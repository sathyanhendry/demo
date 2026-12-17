import { useEffect, useState } from "react";
import {
  clearCompletedTodos,
  createTodo,
  deleteTodo,
  fetchCurrentUser,
  fetchTodos,
  getStoredToken,
  logout,
  setStoredToken,
  updateTodo,
} from "./api.js";
import AuthView from "./components/AuthView.jsx";
import ContactSupport from "./components/ContactSupport.jsx";
import ProfileView from "./components/ProfileView.jsx";
import "./App.css";

const FILTERS = ["all", "active", "completed"];

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(Boolean(getStoredToken()));
  const [activeTab, setActiveTab] = useState("todos"); // "todos" | "profile"
  const [loggingOut, setLoggingOut] = useState(false);

  const [todos, setTodos] = useState([]);
  const [newTitle, setNewTitle] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Inline editing state tracks one item at a time to keep list interactions simple.
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");

  useEffect(() => {
    if (!getStoredToken()) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    async function restoreSession() {
      try {
        const currentUser = await fetchCurrentUser();
        if (!cancelled) {
          setUser(currentUser);
        }
      } catch {
        if (!cancelled) {
          setStoredToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
        }
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setTodos([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    async function load() {
      try {
        const items = await fetchTodos();
        if (!cancelled) {
          setTodos(items);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          if (err.status === 401) {
            setStoredToken(null);
            setUser(null);
          } else {
            setError(err.message || "Failed to load todos.");
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  function handleApiError(err, fallback) {
    if (err.status === 401) {
      setStoredToken(null);
      setUser(null);
      return;
    }
    setError(err.message || fallback);
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setUser(null);
      setTodos([]);
      setEditingId(null);
      setActiveTab("todos");
      setError("");
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleAddTodo(event) {
    event.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || submitting) {
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const created = await createTodo(trimmed);
      setTodos((prev) => [created, ...prev]);
      setNewTitle("");
    } catch (err) {
      handleApiError(err, "Could not create todo.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(todo) {
    setError("");
    try {
      const updated = await updateTodo(todo.id, { completed: !todo.completed });
      setTodos((prev) =>
        prev.map((item) => (item.id === todo.id ? updated : item))
      );
    } catch (err) {
      handleApiError(err, "Could not update todo.");
    }
  }

  function startEditing(todo) {
    setEditingId(todo.id);
    setEditingTitle(todo.title);
    setError("");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditingTitle("");
  }

  async function saveEditing(id) {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setError("Title cannot be empty.");
      return;
    }

    setError("");
    try {
      const updated = await updateTodo(id, { title: trimmed });
      setTodos((prev) => prev.map((item) => (item.id === id ? updated : item)));
      cancelEditing();
    } catch (err) {
      handleApiError(err, "Could not rename todo.");
    }
  }

  async function handleDelete(id) {
    setError("");
    try {
      await deleteTodo(id);
      setTodos((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) {
        cancelEditing();
      }
    } catch (err) {
      handleApiError(err, "Could not delete todo.");
    }
  }

  async function handleClearCompleted() {
    setError("");
    try {
      const result = await clearCompletedTodos();
      setTodos(result.todos);
    } catch (err) {
      handleApiError(err, "Could not clear completed todos.");
    }
  }

  if (authChecking) {
    return (
      <main className="page">
        <section className="card">
          <p className="empty-state">Checking session...</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="page">
        <div className="page-stack">
          <AuthView onAuthenticated={setUser} />
          <ContactSupport />
        </div>
      </main>
    );
  }

  const activeCount = todos.filter((t) => !t.completed).length;
  const completedCount = todos.length - activeCount;

  const visibleTodos = todos.filter((todo) => {
    if (filter === "active") return !todo.completed;
    if (filter === "completed") return todo.completed;
    return true;
  });

  return (
    <main className="page">
      <div className="page-stack">
        <section className="card" aria-label="To-Do Application">
        <header className="header header-row">
          <div>
            <h1>{activeTab === "profile" ? "User Profile" : "To-Do List"}</h1>
            <p className="subtitle">Signed in as {user.username}</p>
          </div>
          <div className="item-actions">
            <button
              type="button"
              className={`filter-btn ${activeTab === "todos" ? "active" : ""}`}
              onClick={() => setActiveTab("todos")}
            >
              Tasks
            </button>
            <button
              type="button"
              className={`filter-btn ${activeTab === "profile" ? "active" : ""}`}
              onClick={() => setActiveTab("profile")}
            >
              Profile
            </button>
            <button
              type="button"
              className="btn btn-small btn-ghost"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "Logging out..." : "Log out"}
            </button>
          </div>
        </header>

        {activeTab === "profile" ? (
          <ProfileView
            onAuthExpired={() => {
              setStoredToken(null);
              setUser(null);
            }}
          />
        ) : (
          <>

        <form className="add-form" onSubmit={handleAddTodo}>
          <input
            type="text"
            className="add-input"
            placeholder="What needs to be done?"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={200}
            aria-label="New todo title"
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !newTitle.trim()}
          >
            {submitting ? "Adding..." : "Add"}
          </button>
        </form>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="btn-link"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="toolbar">
          <div className="filters" role="tablist" aria-label="Filter todos">
            {FILTERS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={`filter-btn ${filter === key ? "active" : ""}`}
                onClick={() => setFilter(key)}
              >
                {key[0].toUpperCase() + key.slice(1)}
              </button>
            ))}
          </div>
          <span className="counter">
            {activeCount} {activeCount === 1 ? "item" : "items"} left
          </span>
        </div>

        {loading ? (
          <p className="empty-state">Loading tasks...</p>
        ) : visibleTodos.length === 0 ? (
          <p className="empty-state">
            {todos.length === 0
              ? "No tasks yet. Add one above to get started."
              : `No ${filter} tasks.`}
          </p>
        ) : (
          <ul className="todo-list">
            {visibleTodos.map((todo) => {
              const isEditing = editingId === todo.id;
              return (
                <li
                  key={todo.id}
                  className={`todo-item ${todo.completed ? "completed" : ""}`}
                >
                  <label className="checkbox-wrap">
                    <input
                      type="checkbox"
                      checked={todo.completed}
                      onChange={() => handleToggle(todo)}
                      aria-label={`Mark "${todo.title}" as ${
                        todo.completed ? "incomplete" : "complete"
                      }`}
                    />
                  </label>

                  {isEditing ? (
                    <form
                      className="edit-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveEditing(todo.id);
                      }}
                    >
                      <input
                        type="text"
                        className="edit-input"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            cancelEditing();
                          }
                        }}
                        maxLength={200}
                        autoFocus
                        aria-label="Edit todo title"
                      />
                      <button type="submit" className="btn btn-small">
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-ghost"
                        onClick={cancelEditing}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <span
                        className="todo-title"
                        onDoubleClick={() => startEditing(todo)}
                        title="Double-click to edit"
                      >
                        {todo.title}
                      </span>
                      <div className="item-actions">
                        <button
                          type="button"
                          className="btn btn-small btn-ghost"
                          onClick={() => startEditing(todo)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-small btn-danger"
                          onClick={() => handleDelete(todo.id)}
                          aria-label={`Delete "${todo.title}"`}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {completedCount > 0 && (
          <footer className="footer">
            <button
              type="button"
              className="btn-link"
              onClick={handleClearCompleted}
            >
              Clear completed ({completedCount})
            </button>
          </footer>
        )}
          </>
        )}
        </section>
        <ContactSupport />
      </div>
    </main>
  );
}
