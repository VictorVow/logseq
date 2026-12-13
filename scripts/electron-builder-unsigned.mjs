#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

export const appleSigningEnvKeys = [
  "APPLE_ID",
  "APPLE_APP_SPECIFIC_PASSWORD",
  "APPLE_TEAM_ID",
  "APPLE_API_KEY",
  "APPLE_API_KEY_ID",
  "APPLE_API_ISSUER",
  "APPLE_KEYCHAIN",
  "APPLE_KEYCHAIN_PROFILE",
];

export const codeSigningEnvKeys = [
  "CSC_LINK",
  "CSC_KEY_PASSWORD",
  "CSC_NAME",
  "WIN_CSC_LINK",
  "WIN_CSC_KEY_PASSWORD",
];

const unsignedElectronBuilderBaseArgs = [
  "exec",
  "electron-builder",
  "--config",
  "electron-builder.yml",
  "--publish",
  "never",
  "-c.mac.hardenedRuntime=false",
];

export const unsignedElectronBuilderArgs = (extraArgs = []) => [
  ...unsignedElectronBuilderBaseArgs,
  ...extraArgs,
];

export const unsignedBuildEnv = (baseEnv = process.env) => {
  const env = {
    ...baseEnv,
    CSC_IDENTITY_AUTO_DISCOVERY: "false",
  };

  for (const key of [...appleSigningEnvKeys, ...codeSigningEnvKeys]) {
    delete env[key];
  }

  return env;
};

export const runUnsignedElectronBuilder = ({
  cwd = process.cwd(),
  env = process.env,
  extraArgs = process.argv.slice(2),
} = {}) => {
  const result = spawnSync("pnpm", unsignedElectronBuilderArgs(extraArgs), {
    cwd,
    env: unsignedBuildEnv(env),
    shell: process.platform === "win32",
    stdio: "inherit",
  });

  if (result.error) {
    throw result.error;
  }

  return result.status ?? 1;
};

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

// static/ lives inside the repo workspace tree but is not a workspace member.
// pnpm 10.33+ then resolves `pnpm list` against the workspace and reports zero
// deps, so electron-builder packs the AppImage without node_modules. Hiding
// pnpm-workspace.yaml for the build makes static/ resolve standalone again.
const hideWorkspaceFile = (cwd) => {
  const root = path.dirname(cwd);
  const from = path.join(root, "pnpm-workspace.yaml");
  const to = path.join(root, "pnpm-workspace.yaml.electron-build-hidden");
  try {
    fs.renameSync(from, to);
    return () => {
      try {
        fs.renameSync(to, from);
      } catch {
        // nothing to restore
      }
    };
  } catch {
    return () => {};
  }
};

if (isEntrypoint) {
  const restore = hideWorkspaceFile(process.cwd());
  try {
    process.exitCode = runUnsignedElectronBuilder();
  } finally {
    restore();
  }
}
