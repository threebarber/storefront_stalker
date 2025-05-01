/**
 * Deployment script for Storefront Stalker
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Utility to run shell commands
const runCommand = (command) => {
  try {
    console.log(`Running: ${command}`);
    execSync(command, { stdio: 'inherit' });
  } catch (error) {
    console.error(`Error running command: ${command}`);
    process.exit(1);
  }
};

// Script to deploy resources
(async () => {
  console.log("Starting deployment...");

  const projectId = process.env.GCP_PROJECT_ID || 'storefront-stalker';
  const region = 'us-central1'; // Change as needed
  const keepaApiKey = process.env.KEEPA_API_KEY || 'YOUR_KEEPA_API_KEY';

  // 1. Ensure the build directory exists
  if (!fs.existsSync('build')) {
    fs.mkdirSync('build');
  }

  // 2. Create bundle directory and copy needed files
  console.log("Building deployment package...");
  
  // Clear previous build
  if (fs.existsSync('build/bundle')) {
    fs.rmSync('build/bundle', { recursive: true, force: true });
  }
  fs.mkdirSync('build/bundle', { recursive: true });
  
  // Copy source files
  runCommand('cp -r src/* build/bundle/');
  
  // Copy package.json and package-lock.json
  runCommand('cp package.json package-lock.json build/bundle/');
  
  // Create zip file for deployment
  process.chdir('build/bundle');
  runCommand('npm install --production');
  process.chdir('../..');
  
  // 3. Deploy Cloud Function
  console.log("Deploying Cloud Function...");
  runCommand(`gcloud functions deploy checkStorefronts \\
    --project=${projectId} \\
    --region=${region} \\
    --runtime=nodejs18 \\
    --source=build/bundle \\
    --entry-point=checkStorefronts \\
    --trigger-topic=check-storefronts \\
    --set-env-vars=KEEPA_API_KEY=${keepaApiKey}`);

  // 4. Set up Cloud Scheduler for periodic execution
  console.log("Setting up Cloud Scheduler...");
  runCommand(`gcloud scheduler jobs create pubsub check-storefronts-job \\
    --project=${projectId} \\
    --schedule="every 3 hours" \\
    --topic=check-storefronts \\
    --location=${region} \\
    --message-body="Triggering storefront check"`);

  console.log("Deployment complete!");
})();