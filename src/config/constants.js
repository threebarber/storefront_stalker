/**
 * Configuration constants for the Storefront Stalker application
 */

// API Keys
export const KEEPA_API_KEY = 'YOUR_KEEPA_API_KEY';

// Discord Webhook
export const DISCORD_WEBHOOK_URL = 'YOUR_DISCORD_WEBHOOK_URL';

// Blacklist configurations
export const BLACKLISTED_BRANDS = [
  'example brand a',
  'example brand b',
  'example brand c'
].map(brand => brand.toLowerCase());

export const BLACKLISTED_GROUPS = [
  'example group'
].map(group => group.toLowerCase());

export const BLACKLISTED_TYPES = [
  'example_type_a',
  'example_type_b'
].map(type => type.toLowerCase());

// Processing configurations
export const CONCURRENT_REQUESTS = 4;
export const BATCH_SIZE = 500;

// Time constants (in milliseconds)
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export default {
  KEEPA_API_KEY,
  DISCORD_WEBHOOK_URL,
  BLACKLISTED_BRANDS,
  BLACKLISTED_GROUPS,
  BLACKLISTED_TYPES,
  CONCURRENT_REQUESTS,
  BATCH_SIZE,
  THIRTY_DAYS_MS
};