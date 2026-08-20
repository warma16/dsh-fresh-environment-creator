import os from 'node:os';
import path from 'node:path';

/**
 * Resolve the DSH home directory. Precedence:
 *   1. explicit option
 *   2. $DSH_HOME
 *   3. ~/.dsh
 */
export function resolveDshHome(explicit) {
  if (explicit) return path.resolve(explicit);
  if (process.env.DSH_HOME) return path.resolve(process.env.DSH_HOME);
  return path.join(os.homedir(), '.dsh');
}

/** Absolute path to a profile's directory under a dsh home. */
export function profileDir(dshHome, name) {
  return path.join(dshHome, 'profiles', name);
}

/** Absolute path to the user agent-presets root. */
export function userPresetsDir(dshHome) {
  return path.join(dshHome, '.agent-presets');
}
