// PM2 cluster config — run `npm run start:cluster` in production
// Requires: npm install -g pm2
module.exports = {
  apps: [
    {
      name: "memorix-backend",
      script: "node_modules/.bin/tsx",
      args: "src/index.ts",
      instances: "max",      // one process per CPU core
      exec_mode: "cluster",  // share the TCP port across all instances
      watch: false,
      max_memory_restart: "512M",
      env_production: {
        NODE_ENV: "production",
      },
    },
  ],
};
