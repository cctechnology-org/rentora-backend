module.exports = {
  apps: [{
    name: 'rentoora-backend',
    script: 'index.js',
    instances: 'max', 
    autorestart: true,
    env: {
      NODE_ENV: 'production',
      PORT: 7000,
    },
  }],
};