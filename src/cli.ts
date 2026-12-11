#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { predict } from './predict.js';

async function main(args: string[]): Promise<void> {
  const [command, ...options] = args;
  const files = options.filter(arg => !arg.startsWith('-'));
  const flags = options.filter(arg => arg.startsWith('-'));
  if (command !== 'predict' || files.length !== 1 ||
      flags.length > 1 || flags.some(flag => flag !== '--reverse')) {
    throw new Error('Usage: taborder predict <page.html> [--reverse]');
  }

  const html = await readFile(files[0], 'utf8');
  for (const [index, stop] of predict(html, flags.includes('--reverse')).entries()) {
    console.log(`${index + 1}. ${stop.path}\t${stop.tag}\t${stop.label}`);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
