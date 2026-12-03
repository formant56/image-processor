import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { OutputFormat } from '../types';

export function outputUrl(name: string): string {
  return `/output/${encodeURIComponent(name)}`;
}

export function isOutputName(name: string): boolean {
  // Keep existing image downloads working without accepting directories or active content.
  return !name.startsWith('.') && !/[\\/:"*?<>|\u0000-\u001f]/.test(name) &&
    /\.(avif|gif|heif|jpe?g|png|tiff?|webp)$/i.test(name);
}

export async function saveOutput(directory: string, format: OutputFormat, buffer: Buffer): Promise<string> {
  const name = `${randomUUID()}.${format}`;
  const temporary = path.join(directory, `.${name}.tmp`);
  await fs.mkdir(directory, { recursive: true });

  // Publish only complete files and refuse to replace an existing result.
  const file = await fs.open(temporary, 'wx');
  try {
    try {
      await file.writeFile(buffer);
    } finally {
      await file.close();
    }
    await fs.link(temporary, path.join(directory, name));
  } finally {
    await fs.unlink(temporary);
  }
  return name;
}

export function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

export async function findOutput(directory: string, name: string) {
  try {
    const stats = await fs.lstat(path.join(directory, name));
    return stats.isFile() ? stats : undefined;
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    return undefined;
  }
}

export async function listOutputs(directory: string) {
  try {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const files = await Promise.all(entries.filter(entry => entry.isFile() && isOutputName(entry.name))
      .map(async ({ name }) => {
        const stats = await findOutput(directory, name);
        return stats && { name, size: stats.size, created: stats.birthtime, path: outputUrl(name) };
      }));
    return files.filter(file => file !== undefined)
      .sort((a, b) => b.created.getTime() - a.created.getTime());
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    return [];
  }
}
