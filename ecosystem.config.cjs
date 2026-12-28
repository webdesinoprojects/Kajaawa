/**
 * pm2 on the VPS (BOOKING_AND_PAYMENT.md 7c, phase 5): the website and the job worker,
 * side by side, restarted together after an update. See README.md, "Jobs (Redis + worker)".
 *
 * Started by scripts/deploy.sh, which passes the folder of the live version in APP_DIR.
 *
 * Both read their settings from .env.local (or .env) in this folder, like in development.
 */
const cwd = process.env.APP_DIR || __dirname;

module.exports = {
  apps: [
    {
      name: "kajaawa-web",
      cwd,
      script: "node_modules/next/dist/bin/next",
      // Only reachable through Nginx (127.0.0.1), on the port its proxy_pass names.
      args: "start -H 127.0.0.1 -p 3120",
      env: { NODE_ENV: "production" },
      // A crash loop backs off (0.1 s, 0.15 s, … up to 15 s) instead of spinning.
      exp_backoff_restart_delay: 100,
    },
    {
      name: "kajaawa-worker",
      cwd,
      // tsx is a dev dependency: install with plain `npm ci` (the build needs dev
      // dependencies too), not with --omit=dev.
      script: "node_modules/tsx/dist/cli.mjs",
      args: "--conditions=react-server --tsconfig tsconfig.json scripts/worker.ts",
      env: { NODE_ENV: "production" },
      exp_backoff_restart_delay: 100,
      // On stop or reload pm2 sends SIGINT; the worker finishes the jobs in hand (an
      // email waits at most 15 s for Resend) before it exits. Give it time before SIGKILL.
      kill_timeout: 30_000,
    },
  ],
};
