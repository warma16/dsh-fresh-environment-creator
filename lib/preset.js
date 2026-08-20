import path from 'node:path';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeFileForce, pathExists } from './scaffold.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const templatesRoot = path.join(here, '..', 'templates');

/**
 * Install (or refresh) a no-skill agent preset under $DSH_HOME/.agent-presets.
 *
 * The preset is the ONLY thing that actually suppresses skills in web mode:
 * host-layer disables are ineffective because the web bundle registers skills
 * in the preset's scope layer. This writes a self-contained `code-noskill`
 * preset (agent.cordis.yml + preset.yml) from the bundled templates.
 */
export async function ensurePreset({ dshHome, presetName = 'code-noskill', force = false }) {
  const dir = path.join(dshHome, '.agent-presets', presetName);
  const agentDst = path.join(dir, 'agent.cordis.yml');
  const presetDst = path.join(dir, 'preset.yml');

  const agentTemplate = path.join(templatesRoot, 'noskill-agent.cordis.yml');
  const presetTemplate = path.join(templatesRoot, 'noskill-preset.yml');

  const existed = await pathExists(dir);
  const agentSrc = await fs.readFile(agentTemplate, 'utf8');
  const presetSrc = await fs.readFile(presetTemplate, 'utf8');

  const agent = await writeFileForce(agentDst, agentSrc, force);
  const preset = await writeFileForce(presetDst, presetSrc, force);

  return { dir, existed, agent, preset };
}
