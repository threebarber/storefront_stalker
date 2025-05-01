// In src/services/firestore.js
import { Firestore } from '@google-cloud/firestore';
import { BATCH_SIZE, THIRTY_DAYS_MS } from '../config/constants.js';
import path from 'path';
import { fileURLToPath } from 'url';

// Get the directory name for the current module (ES modules don't have __dirname)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firestore with the key file
const firestore = new Firestore({
  keyFilename: path.resolve(__dirname, '../../service-account.json'),
});
/**
 * Fetch storefronts to check, prioritizing those with no lastChecked or lowest lastChecked.
 * @param {number} maxStorefronts - Maximum number of storefronts to check.
 * @returns {Promise<Array>} - Storefronts to check.
 */
export async function getStorefrontsToCheck(maxStorefronts = 5) {
  console.log(`Starting storefront fetch. Max storefronts to check: ${maxStorefronts}`);
  const storefrontsRef = firestore.collection('storefronts');

  const querySnapshot = await storefrontsRef
    .orderBy('lastChecked', 'asc')
    .limit(maxStorefronts)
    .get();

  const storefronts = [];
  querySnapshot.forEach((doc) => {
    console.log(`Found storefront: ${doc.id} with lastChecked: ${doc.data().lastChecked}`);
    storefronts.push({ id: doc.id, ...doc.data() });
  });

  console.log(`Retrieved ${storefronts.length} storefronts to process`);
  return storefronts;
}

/**
 * Check Firestore for new ASINs and add them to the database.
 * @param {Array} asinList - List of ASINs retrieved from Keepa.
 * @param {string} storefrontId - The storefront ID.
 * @returns {Promise<Array>} - List of new ASINs not already in the database.
 */
export async function getNewAsinsAndUpdateLastSeen(asinList, storefrontId) {
  const asinsRef = firestore.collection('storefronts').doc(storefrontId).collection('asins');
  console.log(`Starting ASIN processing for storefront ${storefrontId}. Total ASINs to process: ${asinList.length}`);
  
  const newAsins = [];
  const staleAsins = [];
  const currentTime = Date.now();

  // Create chunks for batch processing
  const asinChunks = [];
  for (let i = 0; i < asinList.length; i += BATCH_SIZE) {
    asinChunks.push(asinList.slice(i, i + BATCH_SIZE));
  }
  console.log(`Split ASINs into ${asinChunks.length} chunks of max size ${BATCH_SIZE}`);

  let totalProcessed = 0;
  for (const chunk of asinChunks) {
    console.log(`Processing chunk of ${chunk.length} ASINs`);
    let batch = firestore.batch();
    let batchCount = 0;

    const existingDocs = await firestore.getAll(
      ...chunk.map(asin => asinsRef.doc(asin))
    );
    console.log(`Retrieved ${existingDocs.length} existing documents for comparison`);

    for (let i = 0; i < chunk.length; i++) {
      const asin = chunk[i];
      const doc = existingDocs[i];

      if (doc.exists) {
        batch.update(asinsRef.doc(asin), { lastSeen: currentTime });
      } else {
        newAsins.push(asin);
        batch.set(asinsRef.doc(asin), { added: currentTime, lastSeen: currentTime });
      }

      batchCount++;
      totalProcessed++;

      if (batchCount === BATCH_SIZE) {
        console.log(`Committing batch of ${BATCH_SIZE} operations`);
        await batch.commit();
        batch = firestore.batch();
        batchCount = 0;
      }
    }

    if (batchCount > 0) {
      console.log(`Committing final batch of ${batchCount} operations for current chunk`);
      await batch.commit();
    }
    console.log(`Progress: ${totalProcessed}/${asinList.length} ASINs processed`);
  }

  // Handle stale ASINs
  console.log('Checking for stale ASINs...');
  const thirtyDaysAgo = currentTime - THIRTY_DAYS_MS;
  console.log(`Searching for ASINs not seen since: ${new Date(thirtyDaysAgo).toISOString()}`);
  
  const staleSnapshot = await asinsRef
    .where('lastSeen', '<', thirtyDaysAgo)
    .get();

  staleSnapshot.forEach(doc => {
    console.log(`Found stale ASIN: ${doc.id}, last seen: ${new Date(doc.data().lastSeen).toISOString()}`);
    staleAsins.push(doc.id);
  });

  if (staleAsins.length > 0) {
    console.log(`Found ${staleAsins.length} stale ASINs to delete`);
    const staleChunks = [];
    for (let i = 0; i < staleAsins.length; i += BATCH_SIZE) {
      staleChunks.push(staleAsins.slice(i, i + BATCH_SIZE));
    }

    for (const chunk of staleChunks) {
      console.log(`Deleting batch of ${chunk.length} stale ASINs`);
      const batch = firestore.batch();
      chunk.forEach(asin => {
        batch.delete(asinsRef.doc(asin));
      });
      await batch.commit();
    }
  }

  console.log(`ASIN processing complete for storefront ${storefrontId}:
    - Total ASINs processed: ${asinList.length}
    - New ASINs found: ${newAsins.length}
    - Stale ASINs removed: ${staleAsins.length}`);
  
  return newAsins;
}

/**
 * Update the lastChecked timestamp for a storefront
 * @param {string} storefrontId - The ID of the storefront to update
 * @param {number} timestamp - The timestamp to set
 * @returns {Promise<void>}
 */
export async function updateStorefrontLastChecked(storefrontId, timestamp) {
  await firestore.collection('storefronts').doc(storefrontId).update({
    lastChecked: timestamp
  });
}

/**
 * Batch update multiple storefronts with provided timestamps
 * @param {Array<{id: string, timestamp: number}>} updates - Array of storefront updates
 * @returns {Promise<void>}
 */
export async function batchUpdateStorefronts(updates) {
  if (updates.length === 0) return;

  const chunks = [];
  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    chunks.push(updates.slice(i, i + BATCH_SIZE));
  }

  for (const chunk of chunks) {
    const batch = firestore.batch();
    chunk.forEach(({ id, timestamp }) => {
      batch.update(firestore.collection('storefronts').doc(id), {
        lastChecked: timestamp
      });
    });
    await batch.commit();
  }
}

export default {
  getStorefrontsToCheck,
  getNewAsinsAndUpdateLastSeen,
  updateStorefrontLastChecked,
  batchUpdateStorefronts
};