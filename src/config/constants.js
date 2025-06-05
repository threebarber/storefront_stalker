/**
 * Configuration constants for the Storefront Stalker application
 */

// API Keys
export const KEEPA_API_KEY = 'YOUR_KEEPA_API_KEY';

// Discord Webhooks
export const DISCORD_WEBHOOK_URL = 'YOUR_DISCORD_WEBHOOK_URL';
export const A2A_DISCORD_WEBHOOK_URL = 'YOUR_DISCORD_WEBHOOK_URL'; // TODO: Replace with actual A2A webhook URL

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
export const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

export default {
  KEEPA_API_KEY,
  DISCORD_WEBHOOK_URL,
  A2A_DISCORD_WEBHOOK_URL,
  BLACKLISTED_BRANDS,
  BLACKLISTED_GROUPS,
  BLACKLISTED_TYPES,
  CONCURRENT_REQUESTS,
  BATCH_SIZE,
  SIXTY_DAYS_MS
};