/**
 * Service for interacting with Google Sheets
 */
import fetch from 'node-fetch';

/**
 * Log product data to Google Sheets
 * @param {string} storefrontId - Storefront identifier
 * @param {string} asin - Amazon product ASIN
 * @param {string} name - Product name
 * @param {string|number} price - Product price
 * @param {number} retries - Number of retry attempts
 * @returns {Promise<void>}
 */
export async function logToGoogleSheets(storefrontId, asin, name, price, retries = 3) {
  console.log(`Attempting to log ASIN ${asin} to Google Sheets for storefront ${storefrontId}`);
  try {
    const response = await fetch(process.env.SHEETS_LOGGER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        storefront: storefrontId,
        asin: asin,
        name: name,
        price: price || 'N/A'
      }),
    });

    if (response.ok) {
      console.log(`Successfully logged ASIN ${asin} to Google Sheets`);
    } else {
      console.error(`Failed to log ASIN ${asin} to Google Sheets. Status: ${response.status}, StatusText: ${response.statusText}`);
      throw new Error(`Failed with status: ${response.status}`);
    }
  } catch (error) {
    if (retries > 0) {
      console.log(`Retrying log to Google Sheets for ASIN ${asin}. Attempts remaining: ${retries}`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return logToGoogleSheets(storefrontId, asin, name, price, retries - 1);
    }
    console.error(`Failed to log ASIN ${asin} to Google Sheets after all retries. Error: ${error.message}`);
  }
}

export default {
  logToGoogleSheets
};