// Se ejecuta antes de cada commit (simple-git-hooks). Si encuentra algo con pinta de secreto, para el commit.
// Dos pasadas: secretlint con sus reglas, y unas cuantas mías para lo que usa esta web.
import { execFileSync, spawnSync } from "node:child_process";

const staged = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR"], {
  encoding: "utf8",
})
  .split("\n")
  .map((f) => f.trim())
  .filter(Boolean);

if (staged.length === 0) process.exit(0);

const problems = [];

for (const file of staged) {
  const name = file.split("/").pop();
  if (/^\.env(\..+)?$/.test(name) && name !== ".env.example") {
    problems.push(`${file}: los archivos .env no se suben nunca`);
  }
}

const patterns = [
  [/postgres(?:ql)?:\/\/[^\s'"`:@/]+:[^\s'"`@]+@/i, "URL de Postgres con contraseña"],
  [/AIza[0-9A-Za-z_-]{35}/, "clave de Google / Gemini"],
  [/\bgsk_[A-Za-z0-9]{20,}/, "clave de Groq"],
  [/\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/, "clave de Resend"],
  [/\$argon2id\$v=\d+\$m=\d+/, "hash Argon2 (el del admin va en variables de entorno)"],
  [/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/, "hash bcrypt"],
];

for (const file of staged) {
  if (/\.(png|jpe?g|gif|webp|ico|woff2?|lock)$/i.test(file) || file.endsWith("package-lock.json")) continue;
  let content;
  try {
    content = execFileSync("git", ["show", `:${file}`], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  } catch {
    continue;
  }
  for (const [re, label] of patterns) {
    if (re.test(content)) problems.push(`${file}: parece contener una ${label}`);
  }
}

// llamo al binario con node directamente: sin shell, así los nombres de archivo no se interpretan
const lint = spawnSync(process.execPath, ["node_modules/secretlint/bin/secretlint.js", "--maskSecrets", ...staged], {
  stdio: "inherit",
});
if (lint.status !== 0) problems.push("secretlint ha encontrado algo (mira arriba)");

if (problems.length) {
  console.error("\nCommit bloqueado:\n  - " + problems.join("\n  - "));
  console.error("\nSi es un falso positivo, cámbialo; no te saltes el hook.\n");
  process.exit(1);
}
