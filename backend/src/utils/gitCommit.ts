import { execSync } from 'child_process';
import { ENV } from '../config/env';

let cachedCommit: string | null = null;

/**
 * Resolves the active Git commit hash for GET /health.
 * Checks hosting platform env vars first (Render, Vercel), then local git.
 */
export function getGitCommitHash(): string {
  if (cachedCommit) return cachedCommit;

  const fromEnv =
    ENV.GIT_COMMIT_SHA ||
    process.env.RENDER_GIT_COMMIT ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    '';

  if (fromEnv) {
    cachedCommit = fromEnv.trim().slice(0, 7);
    return cachedCommit;
  }

  try {
    const hash = execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    })
      .toString()
      .trim();
    cachedCommit = hash || 'unknown';
    return cachedCommit;
  } catch {
    cachedCommit = 'unknown';
    return cachedCommit;
  }
}
