// PM2: the member site as two processes on one server (cluster mode: both answer on port 3100), running
// `next start` from this checkout. After `npm run build`:
//   pm2 delete vittc-app; pm2 start ecosystem.config.cjs; pm2 save
// vittc keeps its own names and ports (vittc-app 3100, vittc-console 5100) so it can share a host with
// PussyMobi (pussymobi 3000, pussymobi-admin 5001): never delete or restart the pussymobi processes from here.
// The web server in front sends vittc.com to 127.0.0.1:3100.
// More processes use more CPU cores; set `instances` to the core count left after the back office's two.
// Each process keeps its own few-second caches (src/server/memo.ts); money rate limits live in the database.
// Variables from .env.production.local in this folder are loaded by Next.js at start.
module.exports = {
  apps: [
    {
      name: "vittc-app",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3100",
      instances: 2,
      exec_mode: "cluster",
      max_memory_restart: "1G",
      env: { NODE_ENV: "production" },
    },
  ],
};
