const env = require('./config/env');
const { validateProductionEnv } = require('./config/env');
const { connectDatabase } = require('./config/database');
const { app } = require('./app');

async function startServer() {
  try {
    validateProductionEnv();
    await connectDatabase();
    app.listen(env.port, () => {
      console.log(`Server listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
