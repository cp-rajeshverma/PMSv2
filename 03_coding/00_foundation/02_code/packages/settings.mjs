// Settings of the server come from environment variables. A wrong one stops the start (S08-5).
import { isIP } from 'node:net';
import { normalize } from 'node:path';
import { isComplete } from './paths.mjs';
import { hasHidden } from './text.mjs';

/**
 * Reads the wanted settings, for example { PORT: { read: port }, HOST: { read: ipAddress, default: '127.0.0.1' } }.
 * Names everything that is wrong at once. Values are never repeated, because one can be a password.
 */
export function readSettings(env, wanted) {
  const problems = [];
  const settings = {};
  for (const [name, { read, default: preset }] of Object.entries(wanted)) {
    const value = env[name] ?? '';
    if (value.trim() === '') {
      if (preset === undefined) problems.push(`${name} is missing`);
      settings[name] = preset;
      continue;
    }
    try {
      settings[name] = read(value);
    } catch (error) {
      problems.push(`${name} ${error.message}`);
    }
  }
  if (problems.length > 0) throw Object.assign(new Error('The settings are wrong'), { problems });
  return settings;
}

/** Not a name: "localhost" stands for two addresses, and stopping would wait only for the requests of one. */
export function ipAddress(value) {
  if (!isIP(value)) throw new Error('must be an IP address, for example 127.0.0.1');
  return value;
}

/** Not relative, because the folder or the disk in which the server starts can change. */
export function absolutePath(value) {
  if (!isComplete(value)) throw new Error('must be a complete path, on Windows with the letter of the disk');
  return normalize(value);
}

/** Where people open the application, for example https://sia.example.com. Without HTTPS only on this computer. */
export function webAddress(value) {
  const { protocol, hostname, origin, href } = URL.parse(value) ?? {};
  const isHere = ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname?.endsWith('.localhost');
  if (protocol !== 'https:' && !(protocol === 'http:' && isHere)) {
    throw new Error('must start with https://, or http:// for an address of this computer like localhost');
  }
  if (href !== `${origin}/`) throw new Error('must be only the address of the server, without anything after it');
  return origin;
}

/** A name that people see, for example of an organization. */
export function shortName(value) {
  const name = value.trim().replace(/ +/g, ' ').normalize('NFC');
  if (name.length > 80 || hasHidden(name)) throw new Error('must be a name in one line, with at most 80 characters');
  return name;
}

/** 0 takes any free port. */
export function port(value) {
  if (!/^\d{1,5}$/.test(value) || Number(value) > 65535) throw new Error('must be a whole number from 0 to 65535');
  return Number(value);
}
