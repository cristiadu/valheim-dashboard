import { open, stat, type FileHandle } from 'node:fs/promises';

import type { TailListener } from '#/lib/server/models';

/** Bytes read at a time, so a log stretched with empty bytes is not read whole on every poll. */
const READ_BYTES = 64 * 1024;

/**
 * Follows a growing text file, like `tail -f`.
 *
 * Each [poll] reads only what was written since the last one. When the file gets shorter, it was
 * replaced: the server writes a new `logs.txt` on every start. Then the tail starts again from the top.
 *
 * A server that starts while the old one is still shutting down can find `logs.txt` stretched to the old
 * length with empty (zero) bytes, because the old one writes its last lines at its old position. The new run then
 * writes over those empty bytes and the file never grows. So the tail reads up to the first empty byte, not to
 * the end of the file, and waits there until the server writes over it.
 */
export class LogTail {
  /** Bytes already read. */
  private offset = 0;
  /** End of the last read when it stopped mid-line. */
  private partialLine = '';

  /**
   * Creates a tail for the file at [path].
   * @param path File to follow.
   * @param listener Gets the new lines and file changes.
   */
  constructor(
    private readonly path: string,
    private readonly listener: TailListener,
  ) {}

  /** Reads what was written since the last poll. Does nothing while the file is missing. */
  async poll(): Promise<void> {
    let size: number;
    try {
      size = (await stat(this.path)).size;
    } catch {
      return;
    }
    if (size < this.offset) {
      this.offset = 0;
      this.partialLine = '';
      this.listener.onNewFile();
    }
    if (size === this.offset) {
      return;
    }
    const file = await open(this.path, 'r');
    try {
      const written = await readWritten(file, this.offset, size);
      this.offset += written.length;
      const lines = (this.partialLine + written.toString('utf8')).split(/\r?\n/);
      this.partialLine = lines.pop() ?? '';
      lines.forEach((line) => this.listener.onLine(line));
    } finally {
      await file.close();
    }
  }
}

/** Returns the bytes of [file] from [offset] up to the first empty byte, or up to [size] when there is none. */
const readWritten = async (file: FileHandle, offset: number, size: number): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  let position = offset;
  while (position < size) {
    const buffer = Buffer.alloc(Math.min(READ_BYTES, size - position));
    const { bytesRead } = await file.read(buffer, 0, buffer.length, position);
    const emptyAt = buffer.subarray(0, bytesRead).indexOf(0);
    const written = emptyAt === -1 ? bytesRead : emptyAt;
    chunks.push(buffer.subarray(0, written));
    position += written;
    if (emptyAt !== -1 || bytesRead === 0) {
      break;
    }
  }
  return Buffer.concat(chunks);
};
