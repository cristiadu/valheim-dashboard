import { appendFile, mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LogTail } from '#/lib/server/log-tail';

/** Writes [text] into the file at [path] starting at byte [position], keeping the rest of the file as it is. */
const writeOver = async (path: string, text: string, position: number): Promise<void> => {
  const file = await open(path, 'r+');
  try {
    await file.write(text, position);
  } finally {
    await file.close();
  }
};

describe('LogTail', () => {
  let folder: string;
  let path: string;
  let lines: string[];
  let newFiles: number;
  let tail: LogTail;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'log-tail-'));
    path = join(folder, 'logs.txt');
    lines = [];
    newFiles = 0;
    tail = new LogTail(path, { onLine: (line) => lines.push(line), onNewFile: () => newFiles++ });
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('reads only the lines added since the last poll', async () => {
    // GIVEN a log that was read once
    await writeFile(path, 'first\nsecond\n');
    await tail.poll();

    // WHEN a line is added and the log is read again
    await appendFile(path, 'third\n');
    await tail.poll();

    // THEN each line came once, in order
    expect(lines).toEqual(['first', 'second', 'third']);
  });

  it('holds back a line until it is complete', async () => {
    // GIVEN a log whose last line is still being written
    await writeFile(path, 'done\nhalf');
    await tail.poll();

    // WHEN the rest of the line arrives
    await appendFile(path, ' line\r\n');
    await tail.poll();

    // THEN the line comes whole, without the Windows line ending
    expect(lines).toEqual(['done', 'half line']);
  });

  it('starts again from the top when the log is replaced', async () => {
    // GIVEN a long log that was read
    await writeFile(path, 'old run line one\nold run line two\n');
    await tail.poll();

    // WHEN the server starts and writes a new, shorter log
    await writeFile(path, 'new run\n');
    await tail.poll();

    // THEN the listener hears about the new file and gets its line
    expect(newFiles).toBe(1);
    expect(lines).toEqual(['old run line one', 'old run line two', 'new run']);
  });

  it('reads lines written over empty bytes without the file growing', async () => {
    // GIVEN a log a dying server stretched with empty bytes, with the new run's first line already in it
    const padding = Buffer.alloc(100_000);
    await writeFile(path, Buffer.concat([Buffer.from('first\n'), padding]));
    await tail.poll();

    // WHEN the new run writes its next line over the empty bytes, so the file stays the same size
    await writeOver(path, 'second\n', 'first\n'.length);
    await tail.poll();

    // THEN the line comes once, without the empty bytes
    expect(lines).toEqual(['first', 'second']);
  });

  it('leaves the old server lines after the empty bytes unread until the new run reaches them', async () => {
    // GIVEN a log with a line, empty bytes, and the old server's last line at the end
    await writeFile(path, Buffer.concat([Buffer.from('first\n'), Buffer.alloc(10), Buffer.from('old run last line\n')]));

    // WHEN it is read
    await tail.poll();

    // THEN only the new run's line comes
    expect(lines).toEqual(['first']);
  });

  it('reads a log longer than one read at a time', async () => {
    // GIVEN a log of 100 lines of 1,000 characters, longer than one read
    const longLines = Array.from({ length: 100 }, (_, index) => `${index}`.padEnd(1_000, 'x'));
    await writeFile(path, `${longLines.join('\n')}\n`);

    // WHEN it is read
    await tail.poll();

    // THEN every line comes whole, in order
    expect(lines).toEqual(longLines);
  });

  it('waits quietly while the log does not exist', async () => {
    // GIVEN no log file
    // WHEN it is polled
    await tail.poll();

    // THEN nothing is read
    expect(lines).toEqual([]);
    expect(newFiles).toBe(0);
  });
});
