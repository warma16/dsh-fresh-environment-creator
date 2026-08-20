import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { promises as fs } from "node:fs";
import { createProfile } from "../index.js";
import { buildCordisPatch, buildSettings, buildCredentials, buildPackageJson, buildPnpmWorkspace } from "../lib/templates.js";

function tmpDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), "dsh-fresh-"));
}

const P = (p) => "dshHomePath(" + JSON.stringify(p) + ")";

test("patch routes every data root under the profile", () => {
  const y = buildCordisPatch({ name: "demo" });
  assert.ok(y.includes(P("profiles/demo/settings.yaml")));
  assert.ok(y.includes(P("profiles/demo/.credentials.yaml")));
  assert.ok(y.includes(P("profiles/demo/storages")));
  assert.ok(y.includes(P("profiles/demo/sessions")));
  assert.ok(y.includes("- id: webserver"));
  assert.ok(y.includes("?? 5000"));
  assert.ok(y.includes("- id: skill-filesystem"));
});

test("settings set default code-noskill preset and model", () => {
  const y = buildSettings({ preset: "code-noskill", model: { provider: "p", model: "m", reasoningEffort: "off" } });
  assert.ok(y.includes("agent-presets:"));
  assert.ok(y.includes("default: code-noskill"));
  assert.ok(y.includes("provider: p"));
  assert.ok(y.includes("model: m"));
});

test("credentials empty and populated", () => {
  assert.ok(buildCredentials("x", {}).includes("{}"));
  const y = buildCredentials("x", { DEEPSEEK_API_KEY: "sk-foo" });
  assert.ok(y.includes("DEEPSEEK_API_KEY: sk-foo"));
});

test("package json valid and lists bundles", () => {
  const parsed = JSON.parse(buildPackageJson({ name: "demo", bundles: ["@deepseek-ai/dsh-base"], dependencies: {} }));
  assert.deepEqual(parsed.dsh.profile.bundles, ["@deepseek-ai/dsh-base"]);
});

test("createProfile dry-run returns contents without writing", async () => {
  const dir = await tmpDir();
  const r = await createProfile({ name: "unit-dry", dshHome: dir, dryRun: true });
  assert.equal(r.dryRun, true);
  assert.ok(r.fileContents["cordis.patch.yml"]);
  assert.deepEqual(r.bundles, ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"]);
});

test("createProfile writes real files and the no-skill preset", async () => {
  const dir = await tmpDir();
  try {
    const r = await createProfile({ name: "unit-real", dshHome: dir });
    const profileDir = path.join(dir, "profiles", "unit-real");
    for (const f of ["cordis.patch.yml", "settings.yaml", ".credentials.yaml", "package.json", "pnpm-workspace.yaml"]) {
      assert.ok((await fs.stat(path.join(profileDir, f))).isFile(), f);
    }
    const presetContent = await fs.readFile(path.join(dir, ".agent-presets", "code-noskill", "agent.cordis.yml"), "utf8");
    assert.ok(presetContent.includes("disabled: true"));
    const settings = await fs.readFile(path.join(profileDir, "settings.yaml"), "utf8");
    assert.ok(settings.includes("default: code-noskill"));
    assert.ok((await fs.stat(path.join(profileDir, "storages"))).isDirectory());
    assert.ok((await fs.stat(path.join(profileDir, "sessions"))).isDirectory());
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("createProfile refuses unsafe profile names", async () => {
  const dir = await tmpDir();
  await assert.rejects(() => createProfile({ name: "../bad", dshHome: dir }));
});
