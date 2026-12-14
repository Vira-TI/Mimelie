import { startStdio } from "./server";

const apiUrl = process.env.MIMELIE_API_URL ?? "http://localhost:8788";
const apiToken = process.env.MIMELIE_API_TOKEN ?? process.env.API_TOKEN;

if (!apiToken) {
  console.error("Defina MIMELIE_API_TOKEN (token da API Mimelie) antes de iniciar o MCP.");
  process.exit(1);
}

await startStdio({ apiUrl, apiToken });
