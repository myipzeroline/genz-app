// PM2: the member site as two processes on one server (cluster mode: both answer on port 3000), running
// `next start` from this checkout. After `npm run build`:
//   pm2 delete pussymobi; pm2 start ecosystem.config.cjs; pm2 save
// More processes use more CPU cores; set `instances` to the core count left after the back office's two.
// Each process keeps its own few-second caches (src/server/memo.ts); money rate limits live in the database.
// Variables from .env.production.local in this folder are loaded by Next.js at start.
module.exports = {
  apps: [
    {
      name: "pussymobi",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000",
      instances: 2,
      exec_mode: "cluster",
      max_memory_restart: "1G",
      env: { NODE_ENV: "production" },
    },
  ],
};
