// PM2 config for the PRODUCTION nuxcall.com frontend (Next.js standalone server).
// Runs from /opt/nuxcall-prod/current (a symlink to the active release);
// server.js is the standalone entrypoint produced by STANDALONE_BUILD=1.
// Cluster mode spreads across all vCPUs. No build/install happens on the box.
module.exports = {
  apps: [
    {
      name: 'nuxcall-frontend',
      script: 'server.js',
      cwd: '/opt/nuxcall-prod/current',
      instances: 'max',
      exec_mode: 'cluster',
      max_memory_restart: '600M',
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
        HOSTNAME: '0.0.0.0',
      },
    },
  ],
};
