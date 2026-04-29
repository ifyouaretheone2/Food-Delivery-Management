import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataFilePath = path.resolve(__dirname, "../data/data.json");

let lock = Promise.resolve();

export async function readData() {
  const content = await fs.readFile(dataFilePath, "utf-8");
  return JSON.parse(content);
}

async function writeData(data) {
  await fs.writeFile(dataFilePath, JSON.stringify(data, null, 2), "utf-8");
}

export function withDataLock(mutator) {
  lock = lock.then(async () => {
    const data = await readData();
    const result = await mutator(data);
    await writeData(data);
    return result;
  });
  return lock;
}
