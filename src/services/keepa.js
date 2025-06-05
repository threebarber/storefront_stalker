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
 * Analyze stock history to detect replenishment patterns
 * @param {Array} stockCSV - Array of [timestamp, stock] pairs
 * @returns {Object} Analysis of stock patterns with confidence level
 */
function analyzeStockPattern(stockCSV) {
  if (!stockCSV || stockCSV.length < 4) return null;

  const stockHistory = [];
  for (let i = 0; i < stockCSV.length; i += 2) {
    stockHistory.push({
      timestamp: stockCSV[i],
      stock: stockCSV[i + 1]
    });
  }

  // Sort by timestamp to ensure chronological order
  stockHistory.sort((a, b) => a.timestamp - b.timestamp);

  let replenishmentCycles = [];
  let currentCycle = null;
  let lastStock = stockHistory[0].stock;
  let isDeclining = false;
  let cycleStartStock = null;

  for (let i = 1; i < stockHistory.length; i++) {
    const currentStock = stockHistory[i].stock;
    
    // Start of a new cycle: stock increases significantly
    // Either a sharp increase or a jump back to previous high levels
    if (currentStock > lastStock && (
      // Sharp increase (sawtooth pattern)
      currentStock >= 5 || 
      // Gradual pattern (jump back to previous high)
      (currentCycle && currentStock >= cycleStartStock * 0.8)
    )) {
      if (currentCycle) {
        replenishmentCycles.push(currentCycle);
      }
      currentCycle = {
        start: stockHistory[i],
        startStock: currentStock,
        lowestStock: currentStock,
        highestStock: currentStock,
        points: [currentStock]
      };
      cycleStartStock = currentStock;
      isDeclining = false;
    }
    // During a cycle: track stock levels
    else if (currentCycle) {
      currentCycle.points.push(currentStock);
      currentCycle.lowestStock = Math.min(currentCycle.lowestStock, currentStock);
      currentCycle.highestStock = Math.max(currentCycle.highestStock, currentStock);
      
      // Detect if we're in a decline phase
      if (currentStock < lastStock) {
        isDeclining = true;
      }
    }
    
    lastStock = currentStock;
  }

  // Add the last cycle if it exists
  if (currentCycle) {
    replenishmentCycles.push(currentCycle);
  }

  // Filter out cycles that don't show clear replenishment pattern
  const validCycles = replenishmentCycles.filter(cycle => {
    const totalPoints = cycle.points.length;
    if (totalPoints < 3) return false; // Need at least 3 points to form a pattern

    // Calculate how much the stock varied
    const stockRange = cycle.highestStock - cycle.lowestStock;
    const variationPercentage = (stockRange / cycle.highestStock) * 100;

    // Calculate the rate of decrease
    const stockDecrease = cycle.startStock - cycle.lowestStock;
    const decreaseRate = stockDecrease / totalPoints;

    // A valid cycle should either:
    // 1. Have significant variation (20% or more)
    // 2. Show a clear decrease pattern with at least 3 units dropped
    return variationPercentage >= 20 || (decreaseRate > 0 && stockDecrease >= 3);
  });

  // Calculate confidence level based on multiple factors
  let confidenceLevel = 'low';
  let confidenceScore = 0;

  if (validCycles.length >= 2) {
    // Base score from number of cycles
    confidenceScore += validCycles.length * 10;

    // Analyze cycle consistency
    const cycleVariations = validCycles.map(cycle => 
      ((cycle.highestStock - cycle.lowestStock) / cycle.highestStock) * 100
    );
    const avgVariation = cycleVariations.reduce((a, b) => a + b, 0) / cycleVariations.length;
    
    // Higher variation = higher confidence
    if (avgVariation >= 50) confidenceScore += 20;
    else if (avgVariation >= 30) confidenceScore += 15;
    else if (avgVariation >= 20) confidenceScore += 10;

    // Check cycle regularity
    const cycleLengths = validCycles.map(cycle => cycle.points.length);
    const avgLength = cycleLengths.reduce((a, b) => a + b, 0) / cycleLengths.length;
    const lengthVariation = Math.max(...cycleLengths) - Math.min(...cycleLengths);
    
    // More regular cycles = higher confidence
    if (lengthVariation <= avgLength * 0.2) confidenceScore += 15;
    else if (lengthVariation <= avgLength * 0.4) confidenceScore += 10;

    // Set confidence level based on score
    if (confidenceScore >= 50) confidenceLevel = 'high';
    else if (confidenceScore >= 30) confidenceLevel = 'medium';
  }

  const hasReplenishmentPattern = validCycles.length >= 2;

  return {
    hasReplenishmentPattern,
    confidenceLevel,
    confidenceScore,
    cycleCount: validCycles.length,
    initialStock: stockHistory[0]?.stock || 0,
    finalStock: stockHistory[stockHistory.length - 1]?.stock || 0,
    stockHistory,
    cycles: validCycles.map(cycle => ({
      startStock: cycle.startStock,
      lowestStock: cycle.lowestStock,
      highestStock: cycle.highestStock,
      variation: ((cycle.highestStock - cycle.lowestStock) / cycle.highestStock) * 100,
      points: cycle.points,
      decreaseRate: (cycle.startStock - cycle.lowestStock) / cycle.points.length
    })),
    patternDescription: hasReplenishmentPattern 
      ? `Found ${validCycles.length} replenishment cycles with ${confidenceLevel} confidence`
      : 'No clear replenishment pattern detected'
  };
}

/**
 * Fetch detailed product data for a specific ASIN
 * @param {string} asin - The ASIN to fetch data for
 * @param {number} retries - Number of retry attempts
 * @returns {Promise<Object|null>} - Product data or null if failed
 */
export async function fetchAsinData(asin, retries = 1) {
  console.log(`Starting data fetch for ASIN: ${asin}`);
  const apiURL = `https://api.keepa.com/product?key=${KEEPA_API_KEY}&domain=1&asin=${asin}&stats=180&buybox=1&offers=75&stock=1`;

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

    // Get main category sales rank (index 0)
    const mainCategoryRank = product.stats?.avg90?.[0] || -1;

    // Check if product is new (listed within last 90 days)
    const isNew = product.listedSince && (Date.now() - product.listedSince) < (90 * 24 * 60 * 60 * 1000);

    // Analyze stock patterns for each offer
    const offersWithStockAnalysis = (product.offers || []).map(offer => ({
      ...offer,
      stockAnalysis: offer.stockCSV ? analyzeStockPattern(offer.stockCSV) : null
    }));

    console.log(`Successfully retrieved data for ASIN ${asin}: "${product.title}" (${product.productGroup}) - Price: ${formattedPrice || 'N/A'}`);
    return {
      title: product.title,
      productGroup: product.productGroup,
      price: formattedPrice,
      type: product.type,
      brand: product.brand,
      monthlySold: product.monthlySold || 0,
      salesRank90: mainCategoryRank > 0 ? mainCategoryRank : null,
      isNew: isNew,
      offers: offersWithStockAnalysis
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