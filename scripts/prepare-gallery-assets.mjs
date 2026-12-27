import { cp, mkdir, open, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const source = path.join(root, "gallery");
const destination = path.join(root, "public", "gallery-archive");
const expected = { jpg: 1400, mp4: 350 };

async function walk(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await walk(fullPath));
    else if (entry.isFile()) result.push(fullPath);
  }
  return result;
}

const allFiles = await walk(source);
const jpgs = allFiles.filter((file) => /\.jpe?g$/i.test(file));
const mp4s = allFiles.filter((file) => /\.mp4$/i.test(file));

if (jpgs.length !== expected.jpg || mp4s.length !== expected.mp4) {
  throw new Error(
    `Gallery archive mismatch: expected ${expected.jpg} JPG and ${expected.mp4} MP4 files; found ${jpgs.length} JPG and ${mp4s.length} MP4. Check out the complete repository and Git LFS objects before building.`,
  );
}

for (const file of [...jpgs, ...mp4s]) {
  const info = await stat(file);
  if (info.size < 1024) throw new Error(`Gallery asset is unexpectedly small: ${path.relative(root, file)}`);
  const handle = await open(file, "r");
  const sample = Buffer.alloc(200);
  try { await handle.read(sample, 0, sample.length, 0); } finally { await handle.close(); }
  if (sample.toString("utf8").startsWith("version https://git-lfs.github.com/spec/v1")) {
    throw new Error(`Unresolved Git LFS pointer: ${path.relative(root, file)}. Fetch Git LFS objects before building.`);
  }
}

await rm(destination, { recursive: true, force: true });
await mkdir(path.dirname(destination), { recursive: true });
await cp(source, destination, { recursive: true });
console.log(`Prepared repository gallery archive: ${jpgs.length} JPG + ${mp4s.length} MP4 files.`);
