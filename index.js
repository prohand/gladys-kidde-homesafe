// -----------------------------------------------------------------------------
// Entry point of the Kidde HomeSafe integration for Gladys Assistant.
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR from the environment the Gladys supervisor
// gives the container. Every handler is registered by src/app.js before
// connect(); the Kidde logic lives in src/hub.js and src/kidde.js.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerHandlers } from './src/app.js';

const gladys = new GladysIntegration();
const hub = registerHandlers(gladys);

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  hub.stop();
});

logger.info('Starting the Kidde HomeSafe integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
