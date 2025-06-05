/**
 * Handler for processing storefronts
 */
import { getStorefrontsToCheck, getNewAsinsAndUpdateLastSeen, batchUpdateStorefronts } from '../services/firestore.js';
import { fetchStorefrontASINs } from '../services/keepa.js';
import { sendToDiscord } from '../services/discord.js';
import { processAsinBatch } from './asinHandler.js';

/**
 * Main function to process storefronts.
 * @param {number} maxStorefronts - Maximum number of storefronts to process
 * @returns {Promise<void>}
 */
export async function processStorefronts(maxStorefronts = 7) {
  try {
    const storefrontsToCheck = await getStorefrontsToCheck(maxStorefronts);
    const currentTime = Date.now();
    const storefront_updates = [];
 
    for (const storefront of storefrontsToCheck) {
      const isFirstCheck = !storefront.lastChecked || storefront.lastChecked === 0;
      if (isFirstCheck) {
        console.log(`Skipping notifications for first-time check of storefront: ${storefront.id}`);
      }
 
      const asinList = await fetchStorefrontASINs(storefront.id);
      const newAsins = await getNewAsinsAndUpdateLastSeen(asinList, storefront.id);
 
      if (newAsins.length > 0 && !isFirstCheck) {
        const { filteredAsins, asinData } = await processAsinBatch(newAsins, storefront.id);
        
        if (filteredAsins.length > 0) {
          // Check if this is an A2A storefront
          const isA2A = storefront.isA2A || false;
          await sendToDiscord(filteredAsins, storefront.id, asinData, isA2A);
        }
      }
 
      storefront_updates.push({
        id: storefront.id,
        timestamp: currentTime
      });
    }
 
    // Batch update all storefront lastChecked timestamps
    await batchUpdateStorefronts(storefront_updates);
    
    console.log(`Successfully processed ${storefrontsToCheck.length} storefronts`);
  } catch (error) {
    console.error('Error processing storefronts:', error);
    throw error; // Re-throw to allow Cloud Function to handle the error
  }
}

export default {
  processStorefronts
};