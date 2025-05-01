/**
 * Common utility functions used across the application
 */
import { 
    BLACKLISTED_BRANDS, 
    BLACKLISTED_GROUPS, 
    BLACKLISTED_TYPES 
  } from '../config/constants.js';
  
  /**
   * Check if a product is blacklisted based on its attributes
   * @param {Object} productData - Product data to check
   * @returns {boolean} - True if product is blacklisted
   */
  export function isBlacklisted(productData) {
    // Add debug logging
    console.log(`Checking product:
      Type: ${productData.type?.toLowerCase()}
      Group: ${productData.productGroup?.toLowerCase()}
      Brand: ${productData.brand?.toLowerCase()}`);
  
    // Check brand blacklist using brand attribute
    const hasBannedBrand = BLACKLISTED_BRANDS.includes(
      productData.brand?.toLowerCase()
    );
    
    // Check product group blacklist
    const hasBannedGroup = BLACKLISTED_GROUPS.includes(
      productData.productGroup?.toLowerCase()
    );
    
    // Check type blacklist
    const hasBannedType = BLACKLISTED_TYPES.includes(
      productData.type?.toLowerCase()
    );
    
    return hasBannedBrand || hasBannedGroup || hasBannedType;
  }
  
  /**
   * Get blacklist reasons for a product
   * @param {Object} productData - Product data
   * @returns {Array<string>} - Reasons for blacklisting
   */
  export function getBlacklistReasons(productData) {
    const reasons = [];
    
    if (BLACKLISTED_BRANDS.includes(productData.brand?.toLowerCase())) {
      reasons.push(`blacklisted brand: ${productData.brand}`);
    }
    
    if (BLACKLISTED_GROUPS.includes(productData.productGroup?.toLowerCase())) {
      reasons.push(`blacklisted product group: ${productData.productGroup}`);
    }
    
    if (BLACKLISTED_TYPES.includes(productData.type?.toLowerCase())) {
      reasons.push(`blacklisted type: ${productData.type}`);
    }
    
    return reasons;
  }
  
  /**
   * Sleep for a specified duration
   * @param {number} ms - Milliseconds to sleep
   * @returns {Promise<void>}
   */
  export function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  export default {
    isBlacklisted,
    getBlacklistReasons,
    sleep
  };