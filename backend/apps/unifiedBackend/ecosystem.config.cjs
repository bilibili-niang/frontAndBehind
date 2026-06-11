module.exports = {
  apps: [{
    name: 'unified-backend',
    script: './dist/main.js',
    cwd: './',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 30888
    },
    error_file: './.log/pm2-error.log',
    out_file: './.log/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true
  }]
}
