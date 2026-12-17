import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { createAuthStore } from "./authStore.js";
import { createTodoStore } from "./store.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4000;
const DATA_FILE =
  process.env.TODOS_DATA_FILE || join(__dirname, "../data/todos.json");
const AUTH_FILE =
  process.env.AUTH_DATA_FILE || join(__dirname, "../data/auth.json");

const todoStore = createTodoStore(DATA_FILE, { seedDefaults: false });
const authStore = createAuthStore(AUTH_FILE);
const app = createApp(todoStore, authStore);

app.listen(PORT, () => {
  console.log(`Express API listening on http://localhost:${PORT}`);
});
