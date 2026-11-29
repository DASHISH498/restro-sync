const fs = require("fs");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const outStandaloneDir = path.join(rootDir, "build-resources", "standalone");

fs.rmSync(path.join(rootDir, "build-resources"), { recursive: true, force: true });
fs.mkdirSync(outStandaloneDir, { recursive: true });

const nextStandalone = path.join(rootDir, ".next", "standalone");
if (!fs.existsSync(nextStandalone)) {
  console.error("Missing .next/standalone. Run `next build` first.");
  process.exit(1);
}

// Copy standalone server + node_modules (dereferencing symlinks)
fs.cpSync(nextStandalone, outStandaloneDir, {
  recursive: true,
  dereference: true,
});

// Next.js standalone does not copy .next/static or public automatically
const staticSrc = path.join(rootDir, ".next", "static");
const staticDest = path.join(outStandaloneDir, ".next", "static");
if (fs.existsSync(staticSrc)) {
  fs.cpSync(staticSrc, staticDest, { recursive: true, dereference: true });
}

const publicSrc = path.join(rootDir, "public");
const publicDest = path.join(outStandaloneDir, "public");
if (fs.existsSync(publicSrc)) {
  fs.cpSync(publicSrc, publicDest, { recursive: true, dereference: true });
}

const envSrc = path.join(rootDir, ".env.local");
const envDest = path.join(rootDir, "build-resources", ".env.local");
if (fs.existsSync(envSrc)) {
  fs.copyFileSync(envSrc, envDest);
}

console.log("Prepared standalone bundle at:", outStandaloneDir);