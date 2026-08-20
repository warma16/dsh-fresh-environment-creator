#!/usr/bin/env node
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createProfile, DEFAULT_MODEL } from './index.js';

const HELP = [
  '',
  'dsh-fresh-environment-creator — scaffold a fully-isolated fresh dsh profile.',
  '',
  'Usage:',
  '  dsh-fresh <name> [options]',
  '',
  'Options:',
  '  --dsh-home <path>         DSH home (default: $DSH_HOME or ~/.dsh)',
  '  --bundles a,b,c           bundle ids (default: @deepseek-ai/dsh-base,@deepseek-ai/dsh-web-app)',
  '  --preset <name>           no-skill agent preset to install + set default (default: code-noskill)',
  '  --no-preset               do not install/set any custom default preset',
  '  --host-skills / --no-host-skills  include host-layer skill disables (default: included)',
  '  --web / --no-web          include the webserver port override (default: web)',
  '  --port <n>                WebUI port override (default: 5000)',
  '  --model <provider:model>  default model (default: deepseek-official:deepseek-v4-pro)',
  '  --credential K=V          write a literal credential (repeatable)',
  '  --credential-env K=ENVVAR write a credential from the current environment (repeatable)',
  '  --install                 run "pnpm install" inside the profile after writing',
  '  --force                   overwrite an existing profile directory',
  '  --dry-run                 print the files that would be written, write nothing',
  '  -h, --help                show this help',
  '',
].join('\n');

function parseArgs(argv) {
  const opts = { credentials: {}, bundles: null, preset: undefined };
  const positional = [];
  const modelFlags = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '-h': case '--help': opts.help = true; break;
      case '--force': opts.force = true; break;
      case '--dry-run': opts.dryRun = true; break;
      case '--install': opts.install = true; break;
      case '--web': opts.web = true; break;
      case '--no-web': opts.web = false; break;
      case '--host-skills': opts.hostSkills = true; break;
      case '--no-host-skills': opts.hostSkills = false; break;
      case '--no-preset': opts.preset = false; break;
      case '--preset': opts.preset = argv[++i]; break;
      case '--dsh-home': opts.dshHome = argv[++i]; break;
      case '--port': opts.port = Number(argv[++i]); break;
      case '--bundles': opts.bundles = String(argv[++i]).split(',').map((s) => s.trim()).filter(Boolean); break;
      case '--model': modelFlags.push(argv[++i]); break;
      case '--credential': {
        const kv = String(argv[++i]);
        const idx = kv.indexOf('=');
        if (idx < 0) throw new Error('--credential expects KEY=VALUE');
        opts.credentials[kv.slice(0, idx)] = kv.slice(idx + 1);
        break;
      }
      case '--credential-env': {
        const kv = String(argv[++i]);
        const idx = kv.indexOf('=');
        if (idx < 0) throw new Error('--credential-env expects KEY=ENVVAR');
        const envName = kv.slice(idx + 1);
        const val = process.env[envName];
        if (val == null) console.warn('warn: env var not set; skipped ' + envName + ' for key ' + kv.slice(0, idx));
        else opts.credentials[kv.slice(0, idx)] = val;
        break;
      }
      default:
        if (a.startsWith('-')) {
          console.error('unknown option: ' + a);
          process.exitCode = 2;
        } else {
          positional.push(a);
        }
    }
  }
  opts.name = positional[0];
  if (modelFlags.length) {
    const parts = modelFlags[modelFlags.length - 1].split(':');
    opts.model = {
      provider: parts[0] || DEFAULT_MODEL.provider,
      model: parts[1] || DEFAULT_MODEL.model,
      reasoningEffort: 'off',
    };
  }
  return opts;
}

function printReport(r) {
  const lines = [];
  lines.push('');
  lines.push('Created fresh dsh profile: ' + r.profile);
  lines.push('  dsh home: ' + r.dshHome);
  lines.push('  profile dir: ' + r.dir);
  lines.push('  bundles: ' + r.bundles.join(', '));
  if (r.preset) lines.push('  agent preset: ' + r.preset.dir + (r.preset.existed ? ' (already existed)' : ' (written)'));
  lines.push('  files:');
  for (const f of r.files) lines.push('    - ' + path.join(r.dir, f));
  lines.push('    - ' + path.join(r.dir, 'storages') + ' (empty, created)');
  lines.push('    - ' + path.join(r.dir, 'sessions') + ' (empty, created)');
  lines.push('');
  lines.push('Next steps:');
  lines.push('  1) Edit '.concat(r.dir, path.sep, '.credentials.yaml fill in your API keys'));
  lines.push('  2) Run "dsh --profile ' + r.profile + ' --dump-config" to verify the isolation layer');
  lines.push('  3) Start a NEW session with the profile; restart the process first (config + preset');
  lines.push('     changes only apply to fresh sessions).');
  lines.push('');
  console.log(lines.join('\n'));
}

function pnpmInstall(dir) {
  return new Promise((resolve) => {
    const child = spawn('pnpm', ['install'], {
      cwd: dir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('exit', (code) => {
      console.log('pnpm install finished with exit code: ' + code);
      resolve();
    });
    child.on('error', (e) => {
      console.error('could not run pnpm: ' + e.message);
      resolve();
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || process.exitCode === 2) {
    console.log(HELP);
    return;
  }
  if (!opts.name) {
    console.error('error: profile name is required');
    console.log(HELP);
    process.exitCode = 1;
    return;
  }
  const result = await createProfile(opts);
  if (result.dryRun) {
    console.log('DRY RUN — would write ' + result.files.length + ' files under ' + result.dir);
    console.log('Bundles: ' + result.bundles.join(', '));
    for (const name of Object.keys(result.fileContents)) {
      console.log('');
      console.log('----- ' + name + ' -----');
      console.log(result.fileContents[name]);
    }
    return;
  }
  printReport(result);
  if (opts.install) await pnpmInstall(result.dir);
}

// Only run as a CLI when invoked as the entry point; importing the module has no side effects.
const isEntry = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntry) {
  main().catch((e) => {
    console.error('error: ' + (e && e.message ? e.message : String(e)));
    process.exitCode = 1;
  });
}
