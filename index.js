import path from 'node:path';
import { resolveDshHome, profileDir } from './lib/paths.js';
import {
  buildCordisPatch,
  buildSettings,
  buildCredentials,
  buildPackageJson,
  buildPnpmWorkspace,
} from './lib/templates.js';
import { ensurePreset } from './lib/preset.js';
import { ensureDir, writeFileForce, pathExists } from './lib/scaffold.js';

/** Default model route written to a fresh profile's settings. */
export const DEFAULT_MODEL = { provider: 'deepseek-official', model: 'deepseek-v4-pro', reasoningEffort: 'off' };

/** Default bundle set, mirroring a fresh web profile. */
export const DEFAULT_BUNDLES = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'];

/** Empty root entry list; the whole composition is patch layers. Rewritten by dsh every boot. */
const PROFILE_ROOT = '# dsh profile root - composition is patch layers.' + String.fromCharCode(10) + '[]' + String.fromCharCode(10) + String.fromCharCode(10);

/**
 * Scaffold a fully-isolated fresh dsh profile under $DSH_HOME/profiles/<name>.
 *
 * Produces, on the reference of `profiles/arktrans-exp`:
 *   - cordis.patch.yml       per-profile id-targeted overrides (settings file,
 *                            credentials file, web port, storages root, sessions root)
 *   - settings.yaml          per-profile user settings incl. default agent preset
 *   - .credentials.yaml      per-profile credential map
 *   - package.json + pnpm-workspace.yaml   profile manifest + pnpm install root
 *   - storages/ , sessions/  empty isolated data roots
 * and, unless disabled, installs the no-skill agent preset that actually
 * suppresses skills in web mode.
 *
 * @returns a report object (files listed; full contents under fileContents
 *          only when dryRun is true).
 */
export async function createProfile(opts = {}) {
  const name = String(opts.name == null ? '' : opts.name).trim();
  if (!name) throw new Error('profile name is required');
  if (!/^[A-Za-z0-9_.-]+$/.test(name)) {
    throw new Error('invalid profile name: ' + JSON.stringify(name));
  }

  const dshHome = await resolveDshHome(opts.dshHome);
  const dir = profileDir(dshHome, name);
  const force = !!opts.force;
  const dryRun = !!opts.dryRun;

  const bundles = opts.bundles && opts.bundles.length ? opts.bundles : DEFAULT_BUNDLES.slice();
  const presetName = resolvePresetName(opts.preset);

  const files = {
    'cordis.yml': PROFILE_ROOT,
    'cordis.patch.yml': buildCordisPatch({
      name,
      web: opts.web !== false,
      port: opts.port || 5000,
      hostSkills: opts.hostSkills !== false,
      extra: opts.extraPatches || [],
    }),
    'settings.yaml': buildSettings({
      preset: presetName,
      model: opts.model || DEFAULT_MODEL,
      extra: opts.extraSettings || null,
    }),
    '.credentials.yaml': buildCredentials(name, opts.credentials || {}),
    'package.json': buildPackageJson({ name, bundles, dependencies: opts.dependencies || {} }),
    'pnpm-workspace.yaml': buildPnpmWorkspace(),
  };

  let preset = null;
  if (!dryRun) {
    if (await pathExists(dir) && !force) {
      throw new Error('profile directory already exists: ' + dir + ' (pass force to overwrite)');
    }
    if (presetName) {
      const r = await ensurePreset({ dshHome, presetName, force });
      preset = { dir: r.dir, existed: r.existed };
    }
    for (const [rel, content] of Object.entries(files)) {
      await writeFileForce(path.join(dir, rel), content, force);
    }
    await ensureDir(path.join(dir, 'storages'));
    await ensureDir(path.join(dir, 'sessions'));
  }

  return {
    profile: name,
    dshHome,
    dir,
    dryRun,
    bundles,
    preset,
    files: Object.keys(files),
    fileContents: dryRun ? files : undefined,
  };
}

function resolvePresetName(preset) {
  // Only an explicit false disables the default; undefined falls back to code-noskill.
  if (preset === false) return null;
  if (preset == null || preset === '') return 'code-noskill';
  if (preset === true) return 'code-noskill';
  return String(preset);
}
