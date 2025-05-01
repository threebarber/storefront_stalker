/**
 * Service for interacting with the Keepa API
 */
import fetch from 'node-fetch';
import { KEEPA_API_KEY } from '../config/constants.js';

/**
 * Fetch ASINs for a given storefront using Keepa API.
 * @param {string} storefrontId - The storefront ID.
 * @returns {Promise<Array>} - List of ASINs.
 */
export async function fetchStorefrontASINs(storefrontId) {
  console.log(`Fetching ASINs for storefront: ${storefrontId}`);
  const keepaUrl = `https://api.keepa.com/seller?key=${KEEPA_API_KEY}&domain=1&seller=${encodeURIComponent(storefrontId)}&storefront=1&update=0`;

  console.log(`Making Keepa API request to: ${keepaUrl.replace(KEEPA_API_KEY, 'REDACTED')}`);
  const response = await fetch(keepaUrl);
  const data = await response.json();

  if (!data.sellers || !data.sellers[storefrontId] || !data.sellers[storefrontId].asinList) {
    console.error(`Failed to fetch ASINs for storefront ${storefrontId}:
      - Has sellers object: ${!!data.sellers}
      - Has storefront data: ${!!data.sellers?.[storefrontId]}
      - Has ASIN list: ${!!data.sellers?.[storefrontId]?.asinList}`);
    return [];
  }

  const asinList = data.sellers[storefrontId].asinList;
  console.log(`Successfully fetched ${asinList.length} ASINs for storefront ${storefrontId}`);
  return asinList;
}

/**
 * Fetch detailed product data for a specific ASIN
 * @param {string} asin - The ASIN to fetch data for
 * @param {number} retries - Number of retry attempts
 * @returns {Promise<Object|null>} - Product data or null if failed
 */
export async function fetchAsinData(asin, retries = 1) {
  console.log(`Starting data fetch for ASIN: ${asin}`);
  const apiURL = `https://api.keepa.com/product?key=${KEEPA_API_KEY}&domain=1&asin=${asin}&stats=30&buybox=1`;

  try {
    console.log(`Making Keepa API request for ASIN: ${asin}`);
    const response = await fetch(apiURL);
    
    if (!response.ok) {
      throw new Error(`API request failed with status: ${response.status}`);
    }

    const data = await response.json();

    if (!data.products || !data.products[0] || !data.products[0].title) {
      throw new Error('Invalid or missing product data from Keepa API');
    }

    const product = data.products[0];
    let currentPrice = null;

    // First try to get buy box price (index 18)
    if (product.stats && product.stats.current) {
      currentPrice = product.stats.buyBoxPrice;
    }

    // If buy box price is not available or -1, try new price (index 1)
    if (!currentPrice || currentPrice === -1) {
      currentPrice = product.stats?.current?.[1] || null;
    }

    // Convert price from Keepa format (multiply by 0.01) if it exists
    const formattedPrice = currentPrice && currentPrice !== -1 ? (currentPrice * 0.01).toFixed(2) : null;

    console.log(`Successfully retrieved data for ASIN ${asin}: "${product.title}" (${product.productGroup}) - Price: ${formattedPrice || 'N/A'}`);
    
    // Get the main category sales rank (index 0)
    const mainCategoryRank = product.stats?.avg90?.[0] || -1;
    
    // If main category rank is not available, find the highest available category rank
    let highestCategoryRank = -1;
    if (mainCategoryRank === -1 && product.stats?.avg90) {
      // Start from index 3 as that's where category ranks begin
      for (let i = 3; i < product.stats.avg90.length; i++) {
        const rank = product.stats.avg90[i];
        if (rank > 0 && (highestCategoryRank === -1 || rank > highestCategoryRank)) {
          highestCategoryRank = rank;
        }
      }
    }

    return {
      title: product.title,
      productGroup: product.productGroup,
      price: formattedPrice,
      type: product.type,
      brand: product.brand,
      monthlySold: product.monthlySold || 0,
      salesRank90: mainCategoryRank !== -1 ? mainCategoryRank : highestCategoryRank
    };

  } catch (error) {
    console.error(`Error fetching data for ASIN ${asin}: ${error.message}`);
    
    if (retries > 0) {
      console.log(`Retrying fetch for ASIN ${asin}. Attempts remaining: ${retries}`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return fetchAsinData(asin, retries - 1);
    }

    console.error(`Failed to fetch data for ASIN ${asin} after all retry attempts`);
    return null;
  }
}

/**
 * Generate a Keepa chart URL for a specific ASIN
 * @param {string} asin - The ASIN to generate a chart for
 * @param {number} maxPrice - Maximum price to show on the chart
 * @returns {string} - Chart URL
 */
export function generateKeepaChartUrl(asin, maxPrice) {
  // Calculate a reasonable price range based on the product's price
  const displayMaxPrice = Math.max(Math.ceil(maxPrice * 2), 50);
  
  // Construct the Keepa chart URL with improved styling
  return `https://api.keepa.com/graphimage?key=${KEEPA_API_KEY}&domain=1&asin=${asin}&width=975&height=390&range=90&salesrank=1&amazon=1&new=1&bb=1&title=0&yzoom=0&bg=f8f2e4&grid=0&legend=1&ymaxprice=${displayMaxPrice}`;
}

export default {
  fetchStorefrontASINs,
  fetchAsinData,
  generateKeepaChartUrl
};