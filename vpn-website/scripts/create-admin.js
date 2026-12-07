'use strict';
// Legt einen Admin an oder setzt dessen Passwort neu.
// Aufruf: npm run create-admin -- <benutzername>
const path = require('node:path');
const fs = require('node:fs');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const readline = require('node:readline');
const { db } = require('../src/db');
const { hashPassword } = require('../src/auth');

const username = (process.argv[2] || '').trim();
if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
  console.error('Aufruf: npm run create-admin -- <benutzername>  (3–32 Zeichen: Buchstaben, Ziffern, _ . -)');
  process.exit(1);
}

function ask(question) {
  if (process.env.ADMIN_PASSWORD) return Promise.resolve(process.env.ADMIN_PASSWORD);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    rl._writeToOutput = function (s) { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}

(async () => {
  const pw = await ask('Passwort (min. 12 Zeichen): ');
  if (pw.length < 12) { console.error('Passwort zu kurz.'); process.exit(1); }
  const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
  if (existing) {
    db.prepare('UPDATE admins SET pass_hash = ? WHERE id = ?').run(hashPassword(pw), existing.id);
    db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND subject_id = ?").run(existing.id);
    console.log(`Passwort für „${username}“ wurde geändert.`);
  } else {
    db.prepare('INSERT INTO admins (username, pass_hash, created_at) VALUES (?, ?, ?)').run(username, hashPassword(pw), Date.now());
    console.log(`Admin „${username}“ wurde angelegt. Anmeldung unter /admin`);
  }
  process.exit(0);
})();
