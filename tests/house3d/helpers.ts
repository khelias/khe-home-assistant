// The tests' houses are the engine package's made-up ones, read through its CLI.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = new URL('../../', import.meta.url);
const PACKAGE = new URL('node_modules/@khelias/house3d/dist/', ROOT);
export const CLI = fileURLToPath(new URL('cli.js', PACKAGE));
export const fixture = (name: string): string => fileURLToPath(new URL(`fixtures/${name}`, PACKAGE));
export const cli = (...args: string[]): string => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf-8' });
/** A fixture, every layer merged. */
export const loadModel = (name: string): any => JSON.parse(cli('model', '--layers', 'all', fixture(name)));
