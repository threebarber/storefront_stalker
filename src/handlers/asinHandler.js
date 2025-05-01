/**
 * Handler for processing ASINs
 */
import { CONCURRENT_REQUESTS } from '../config/constants.js';
import { fetchAsinData } from '../services/keepa.js';
import { logToGoogleSheets } from '../services/sheets.js';
import { isBlacklisted, getBlacklistReasons, sleep } from '../utils/helpers.js';

/**
 * Process a batch of ASINs for a given storefront
 * @param {Array<string>} asins - List of ASINs to process
 * @param {string} storefront - Storefront ID
 * @returns {Promise<{filteredAsins: Array<string>, asinData: Object}>} - Processed ASIN results
 */
export async function processAsinBatch(asins, storefront) {
  const asinData = {};
  const filteredAsins = [];

  for (let i = 0; i < asins.length; i += CONCURRENT_REQUESTS) {
    const chunk = asins.slice(i, i + CONCURRENT_REQUESTS);
    const results = await Promise.all(
      chunk.map(async (asin) => {
        try {
          const productData = await fetchAsinData(asin);
          if (productData) {
            if (!isBlacklisted(productData)) {
              filteredAsins.push(asin);
              asinData[asin] = productData;
              await logToGoogleSheets(
                storefront, 
                asin, 
                productData.title,
                productData.price
              );
            } else {
              const reasons = getBlacklistReasons(productData);
              console.log(`Skipping ${asin}: ${reasons.join(', ')}`);
            }
          }
          return null;
        } catch (error) {
          console.error(`Error processing ASIN ${asin}:`, error);
          return null;
        }
      })
    );

    if (i + CONCURRENT_REQUESTS < asins.length) {
      await sleep(800); // Delay between batches to avoid rate limits
    }
  }

  return { filteredAsins, asinData };
}

export default {
  processAsinBatch
};