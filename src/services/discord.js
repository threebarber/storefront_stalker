/**
 * Service for sending notifications to Discord
 */
import fetch from 'node-fetch';
import { DISCORD_WEBHOOK_URL } from '../config/constants.js';
import { generateKeepaChartUrl } from './keepa.js';

/**
 * Helper function to send Discord webhook messages with retry logic
 * @param {Object} payload - The webhook payload to send
 * @param {number} attempts - Maximum number of retry attempts
 * @returns {Promise<void>}
 */
export async function sendWithRetry(payload, attempts = 5) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(DISCORD_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (response.ok) {
        return; // Success!
      }
      
      // Handle rate limiting
      if (response.status === 429) {
        // Get retry-after header or default to 5 seconds
        const retryAfter = parseInt(response.headers.get('retry-after') || '5');
        console.log(`Rate limited. Waiting ${retryAfter}s before retry ${attempt+1}/${attempts}`);
        await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
        continue; // Try again after waiting
      }
      
      // Handle other errors
      throw new Error(`Discord API error: ${response.status} ${response.statusText}`);
    } catch (error) {
      const backoff = Math.pow(2, attempt) * 1000; // Exponential backoff
      console.log(`Attempt ${attempt+1} failed: ${error.message}. Retrying in ${backoff}ms`);
      
      if (attempt < attempts - 1) {
        // Wait with exponential backoff before retrying
        await new Promise(resolve => setTimeout(resolve, backoff));
      } else {
        // Last attempt failed
        throw error;
      }
    }
  }
  
  throw new Error(`Failed to send to Discord after ${attempts} attempts`);
}

/**
 * Send ASIN details to the Discord webhook with retry logic for rate limits.
 * @param {Array} asins - List of ASINs to send.
 * @param {string} storefrontId - The storefront ID associated with the ASINs.
 * @param {Object} asinData - Object containing ASIN details including names and prices.
 */
export async function sendToDiscord(asins, storefrontId, asinData) {
  // Process each ASIN individually with proper rate limit handling
  for (const asin of asins) {
    try {
      const productInfo = asinData[asin];
      if (!productInfo) continue;
      
      // Calculate a reasonable price range based on the product's price
      const price = productInfo.price ? parseFloat(productInfo.price) : 0;
      const keepaChartUrl = generateKeepaChartUrl(asin, price);

      // Check if this is an FBM listing
      const isFBM = productInfo.offers.some(offer => 
        offer.sellerId === storefrontId && !offer.isFBA
      );

      // Check for replenishment pattern
      const hasReplenishment = productInfo.offers.some(offer => 
        offer.stockAnalysis?.hasReplenishmentPattern
      );

      // Get highest confidence level from all offers
      const highestConfidence = productInfo.offers.reduce((highest, offer) => {
        if (!offer.stockAnalysis?.hasReplenishmentPattern) return highest;
        const currentLevel = offer.stockAnalysis.confidenceLevel;
        if (currentLevel === 'high') return 'high';
        if (currentLevel === 'medium' && highest !== 'high') return 'medium';
        return highest;
      }, 'low');

      // Create a single embed for this ASIN
      const embed = {
        title: productInfo.title + (productInfo.isNew ? ' 🆕' : ''),
        color: 0x00FF00, // Uniform green color for all embeds
        image: {
          url: keepaChartUrl
        },
        fields: [
          // Links first
          {
            name: "Links",
            value: `[Keepa](https://keepa.com/#!product/1-${asin}) | [SellerAMP](https://sas.selleramp.com/sas/lookup?search_term=${asin})`,
            inline: true
          },
          // Price
          {
            name: "Price",
            value: productInfo.price ? `$${productInfo.price}` : 'N/A',
            inline: true
          },
          // Monthly Sales
          {
            name: "Monthly Sales",
            value: productInfo.monthlySold >= 300 ? `🟢 ${productInfo.monthlySold}+` :
                   productInfo.monthlySold >= 100 ? `🟡 ${productInfo.monthlySold}+` :
                   productInfo.monthlySold >= 50 ? `🟠 ${productInfo.monthlySold}+` :
                   `🔴 ${productInfo.monthlySold}`,
            inline: true
          }
        ]
      };

      // Only add sales rank field if available
      if (productInfo.salesRank90) {
        embed.fields.push({
          name: "90-Day Sales Rank",
          value: productInfo.salesRank90 <= 100000 ? `🟢 ${productInfo.salesRank90.toLocaleString()}` :
                 productInfo.salesRank90 <= 150000 ? `🟡 ${productInfo.salesRank90.toLocaleString()}` :
                 productInfo.salesRank90 <= 200000 ? `🟠 ${productInfo.salesRank90.toLocaleString()}` :
                 `🔴 ${productInfo.salesRank90.toLocaleString()}`,
          inline: true
        });
      }

      // Only add FBM indicator if it's FBM
      if (isFBM) {
        embed.fields.push({
          name: "Fulfillment",
          value: '📬 FBM',
          inline: true
        });
      }

      // Add replenishment pattern if detected
      if (hasReplenishment) {
        const confidenceEmoji = highestConfidence === 'high' ? '🟢' : '🟡';
        embed.fields.push({
          name: "Replenishment Pattern",
          value: `${confidenceEmoji} Detected`,
          inline: true
        });
      }

      // Add storefront field
      embed.fields.push({
        name: "Storefront",
        value: storefrontId,
        inline: true
      });

      // Add brand and ASIN fields at the end
      embed.fields.push({
        name: "Brand",
        value: productInfo.brand || 'N/A',
        inline: true
      });
      embed.fields.push({
        name: "ASIN",
        value: asin,
        inline: true
      });

      // Try to send with retry logic
      await sendWithRetry({ embeds: [embed] });
      
      // Add delay between messages to avoid rate limits
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      console.log(`ASIN ${asin} sent to Discord successfully`);
    } catch (error) {
      console.error(`Error processing ASIN ${asin} for Discord:`, error);
    }
  }
  
  console.log(`All ${asins.length} ASINs processed for storefront: ${storefrontId}`);
}

export default {
  sendToDiscord,
  sendWithRetry
};