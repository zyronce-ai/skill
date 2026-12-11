#!/usr/bin/env node
/**
 * Version number apne aap badhane ke liye.
 *
 * versionCode = 1000 + GitHub ka build number  -> HAR build mein badhta hai.
 * Isliye nayi APK purani ke UPAR update ki tarah install hoti hai.
 *
 * Output:
 *  - .env.production mein VITE_APP_VERSION (app ke andar dikhane ke liye)
 *  - GITHUB_OUTPUT mein version_code / version_name (gradle ke liye)
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const run = Number(process.env.GITHUB_RUN_NUMBER ?? process.env.RUN_NUMBER ?? 1);
const versionCode = 1000 + run;
const versionName = `1.0.${run}`;

const envPath = '.env.production';
const lines = existsSync(envPath)
  ? readFileSync(envPath, 'utf8').split('\n').filter((l) => l && !l.startsWith('VITE_APP_VERSION='))
  : [];
lines.push(`VITE_APP_VERSION=${versionName}`);
writeFileSync(envPath, `${lines.join('\n')}\n`);

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `version_code=${versionCode}\nversion_name=${versionName}\n`,
  );
}

console.log(`versionCode=${versionCode} versionName=${versionName}`);
