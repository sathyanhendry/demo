import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

const DEFAULT_TODOS = [
  {
    id: randomUUID(),
    title: "Explore the Express API endpoints",
    completed: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: randomUUID(),
    title: "Add a new task using the form above",
    completed: false,
    createdAt: new Date().toISOString(),
  },
];

/**
 * Creates a JSON file-backed todo store.
 * Keeping persistence isolated behind a factory allows tests to use temporary
 * files instead of mutating local development data.
 *
 * @param {string} filePath - Path to the JSON file storing the todos array.
 * @param {object} [options]
 * @param {boolean} [options.seedDefaults=true] - Seed initial demo todos when the store file does not yet exist.
 */
export function createTodoStore(filePath, { seedDefaults = true } = {}) {
  // Serialize file reads/writes through a promise chain to avoid lost updates
  // when multiple HTTP requests modify the JSON file concurrently.
  let writeQueue = Promise.resolve();

  async function ensureInitialized() {
    await mkdir(dirname(filePath), { recursive: true });
    try {
      await readFile(filePath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
      const initial = seedDefaults ? DEFAULT_TODOS : [];
      await writeFile(filePath, JSON.stringify(initial, null, 2), "utf8");
    }
  }

  async function readAll() {
    await ensureInitialized();
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw);
  }

  function enqueue(operation) {
    const next = writeQueue.then(operation, operation);
    // Keep the queue alive even if a single operation rejects.
    writeQueue = next.catch(() => {});
    return next;
  }

  return {
    list(userId) {
      return enqueue(async () => {
        const todos = await readAll();
        return todos.filter((item) => !userId || item.userId === userId);
      });
    },

    create(title, userId) {
      return enqueue(async () => {
        const todos = await readAll();
        const newTodo = {
          id: randomUUID(),
          userId,
          title,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        todos.unshift(newTodo);
        await writeFile(filePath, JSON.stringify(todos, null, 2), "utf8");
        return newTodo;
      });
    },

    update(id, patch, userId) {
      return enqueue(async () => {
        const todos = await readAll();
        const index = todos.findIndex(
          (item) => item.id === id && (!userId || item.userId === userId)
        );
        if (index === -1) {
          return null;
        }
        const updated = {
          ...todos[index],
          ...patch,
        };
        todos[index] = updated;
        await writeFile(filePath, JSON.stringify(todos, null, 2), "utf8");
        return updated;
      });
    },

    remove(id, userId) {
      return enqueue(async () => {
        const todos = await readAll();
        const nextTodos = todos.filter(
          (item) => !(item.id === id && (!userId || item.userId === userId))
        );
        if (nextTodos.length === todos.length) {
          return false;
        }
        await writeFile(filePath, JSON.stringify(nextTodos, null, 2), "utf8");
        return true;
      });
    },

    clearCompleted(userId) {
      return enqueue(async () => {
        const todos = await readAll();
        const remaining = todos.filter(
          (item) => !((!userId || item.userId === userId) && item.completed)
        );
        const removedCount = todos.length - remaining.length;
        if (removedCount > 0) {
          await writeFile(filePath, JSON.stringify(remaining, null, 2), "utf8");
        }
        return {
          removedCount,
          todos: remaining.filter((item) => !userId || item.userId === userId),
        };
      });
    },
  };
}
