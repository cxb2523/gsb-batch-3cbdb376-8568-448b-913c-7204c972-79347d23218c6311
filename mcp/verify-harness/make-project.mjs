// Generates a large synthetic Godot project for resource graph verification.
// Usage: node make-project.mjs <targetDir> [scriptCount=1500] [sceneCount=495]
import { mkdir, rm, symlink, writeFile, chmod } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const target = process.argv[2];
const scriptCount = Number(process.argv[3] ?? 1500);
const sceneCount = Number(process.argv[4] ?? 495);
if (!target) {
  console.error("target directory is required");
  process.exit(2);
}

await rm(target, { recursive: true, force: true });
await mkdir(join(target, "scripts"), { recursive: true });
await mkdir(join(target, "scenes"), { recursive: true });
await mkdir(join(target, "data"), { recursive: true });
await mkdir(join(target, ".godot"), { recursive: true });

await writeFile(join(target, "project.godot"), 'config_version=5\n\n[application]\nrun/main_scene="res://scenes/cycle_a.tscn"\n');

// Shared resources referenced by every file: raw reference count is huge,
// but unique edges/nodes stay bounded.
const sharedCount = 10;
const writes = [];
for (let i = 0; i < sharedCount; i += 1) {
  writes.push(writeFile(join(target, "data", `r${i}.tres`), "[gd_resource format=3]\n"));
}
writes.push(writeFile(join(target, ".godot", "ignored.gd"), "extends Node\n"));

const pad = (value) => String(value).padStart(4, "0");

for (let i = 0; i < scriptCount; i += 1) {
  const lines = ["extends Node"];
  for (let j = 0; j < sharedCount; j += 1) {
    // Repeated preloads of the same shared targets.
    lines.push(`const A${j} = preload("res://data/r${j}.tres")`);
    lines.push(`const B${j} = preload("res://data/r${j}.tres")`);
  }
  lines.push('const SharedMissing = load("res://missing/shared_missing.tres")');
  lines.push(`const BatchMissing = load("res://missing/batch_${pad(i % 50)}.tres")`);
  writes.push(writeFile(join(target, "scripts", `gd_${pad(i)}.gd`), `${lines.join("\n")}\n`));
}

for (let i = 0; i < sceneCount; i += 1) {
  const lines = ["[gd_scene format=3]", ""];
  for (let j = 0; j < sharedCount; j += 1) {
    lines.push(`[ext_resource type="Resource" path="res://data/r${j}.tres" id="${j}"]`);
    lines.push(`[ext_resource type="Resource" path="res://data/r${j}.tres" id="${j + sharedCount}"]`);
  }
  lines.push('[ext_resource type="Resource" path="res://missing/shared_missing.tres" id="99"]');
  writes.push(writeFile(join(target, "scenes", `sc_${pad(i)}.tscn`), `${lines.join("\n")}\n`));
}

// Deterministic two-node cycle.
writes.push(
  writeFile(
    join(target, "scenes", "cycle_a.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="PackedScene" path="res://scenes/cycle_b.tscn" id="1"]\n',
  ),
);
writes.push(
  writeFile(
    join(target, "scenes", "cycle_b.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="PackedScene" path="res://scenes/cycle_a.tscn" id="1"]\n',
  ),
);

// Directory reference: must be skipped with a warning, not become a node.
writes.push(
  writeFile(
    join(target, "scripts", "special_dir.gd"),
    'extends Node\nconst Dir = load("res://data")\nconst Ok = preload("res://data/r0.tres")\n',
  ),
);

// Symlink escape: must be skipped with a warning.
const outside = join(tmpdir(), `godomaster-verify-outside-${process.pid}`);
await mkdir(outside, { recursive: true });
await writeFile(join(outside, "secret.txt"), "secret");
let symlinkOk = true;
try {
  await symlink(outside, join(target, "escape"), "junction");
  writes.push(
    writeFile(
      join(target, "scripts", "special_link.gd"),
      'extends Node\nconst Outside = load("res://escape/secret.txt")\n',
    ),
  );
} catch (error) {
  symlinkOk = false;
  if (error?.code !== "EPERM") throw error;
}

// Unreadable file: must be reported as a warning instead of failing the run.
let unreadableOk = true;
const locked = join(target, "scripts", "no_read.gd");
await writeFile(locked, "extends Node\n");
if (process.platform !== "win32") {
  try {
    await chmod(locked, 0o000);
  } catch {
    unreadableOk = false;
  }
} else {
  unreadableOk = false;
}

await Promise.all(writes);
console.log(JSON.stringify({
  target,
  scriptCount,
  sceneCount,
  eligibleFiles: scriptCount + sceneCount + sharedCount + 5,
  symlinkOk,
  unreadableOk,
  outside,
}));
