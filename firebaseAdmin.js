const admin = require('firebase-admin');
const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();
/**
 * Initializes Firebase Admin SDK. Expects either:
 * - environment variable `FIREBASE_SERVICE_ACCOUNT_PATH` pointing to a JSON file, OR
 * - environment variable `FIREBASE_SERVICE_ACCOUNT_JSON` containing the JSON content.
 * - optional: FIREBASE_PROJECT_ID to force the project id.
 */
function initFirebase() {
  if (admin.apps && admin.apps.length) return admin;

  const serviceAccountPath = './service-account.json';
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  let serviceAccount;
  console.log('FIREBASE_SERVICE_ACCOUNT_PATH:', serviceAccountPath);
  if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
    console.log('Using service account from path:', serviceAccountPath);
    serviceAccount = require(serviceAccountPath);
  } else if (serviceAccountJson) {
    try {
      serviceAccount = JSON.parse(serviceAccountJson);
    } catch (err) {
      throw new Error('Invalid JSON in FIREBASE_SERVICE_ACCOUNT_JSON');
    }
  } else {
    throw new Error('Provide FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON to authenticate with Firestore');
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id;

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId
  });

  return admin;
}

module.exports = { initFirebase };
