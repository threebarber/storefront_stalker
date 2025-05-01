/**
 * Main entry point for Storefront Stalker Cloud Functions
 */
import { processStorefronts } from './handlers/storefrontHandler.js';

/**
 * Cloud Function triggered by Pub/Sub to check storefronts
 * @param {Object} message - The Pub/Sub message
 * @param {Object} context - The event context
 * @returns {Promise<void>}
 */
export const checkStorefronts = async (message, context) => {
  const pubSubMessage = message.data
    ? Buffer.from(message.data, 'base64').toString()
    : 'No data in Pub/Sub message';

  console.log(`Received Pub/Sub message: ${pubSubMessage}`);

  try {
    // Process storefronts when the job is triggered
    await processStorefronts();
    console.log('Storefront check completed successfully');
  } catch (error) {
    console.error('Error in checkStorefronts function:', error);
    throw error; // Let GCP handle the failure
  }
};

// For local testing
if (process.env.NODE_ENV === 'development') {
  (async () => {
    console.log('Running in development mode');
    try {
      await processStorefronts();
      console.log('Local execution completed');
    } catch (error) {
      console.error('Error in local execution:', error);
    }
  })();
}

export default {
  checkStorefronts
};