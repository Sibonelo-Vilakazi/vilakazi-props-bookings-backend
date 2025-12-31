const crypto = require('crypto');
const axios = require('axios');
const { initFirebase } = require('./firebaseAdmin');

const merchantId = '10028968';
const merchantKey = 'ch0g75sg2ex5s';
const passphrase = 'thisiscodemicsandbox';
const baseUrl = process.env.PAYFAST_BASE_URL || 'https://sandbox.payfast.co.za/eng/process'
const ngrokBaseUrl = process.env.NGROK_BASE_URL || 'https://086f4972a1f2.ngrok-free.app';

/**
 * Build signature for PayFast-like requirements.
 * - Exclude 'signature' and 'merchant_key' and empty values
 * - Sort keys alphabetically
 * - Build param string param=value&...
 * - Return SHA256 hex of (paramString + passphrase)
 */
function generateSignature(data, pass) {
  const paramsToInclude = Object.keys(data).filter(key => key !== 'signature' && key !== 'merchant_key' && data[key] !== '');
  paramsToInclude.sort();

  let dataString = '';
  for (const param of paramsToInclude) {
    dataString += `${param}=${data[param]}&`;
  }
  if (dataString.endsWith('&')) dataString = dataString.slice(0, -1);
  
  const hash = crypto.createHash('md5').update(dataString + pass).digest('hex');
  return hash;
}


const generateSignature3 = (data, passPhrase = null) => {
  // Create parameter string
  let pfOutput = "";
  for (let key in data) {
    if(data.hasOwnProperty(key)){
      if (data[key] !== "") {
        pfOutput +=`${key}=${encodeURIComponent(data[key].trim()).replace(/%20/g, "+")}&`
      }
    }
  }

  // Remove last ampersand
  let getString = pfOutput.slice(0, -1);
  if (passPhrase !== null) {
    getString +=`&passphrase=${encodeURIComponent(passPhrase.trim()).replace(/%20/g, "+")}`;
  }

  return crypto.createHash("md5").update(getString).digest("hex");
}; 

async function verifyItnSignature2(data, passphrase) {
        // Exclude specific parameters
        const paramsToInclude = Object.keys(data).filter(key => key !== 'signature' && key !== 'merchant_key' && data[key] !== '');
      
        // Sort parameters alphabetically (required for hashing)
        paramsToInclude.sort();
      
        // Construct data string
        let dataString = '';
        for (const param of paramsToInclude) {
          dataString += `${param}=${data[param]}&`;
        }
        dataString = dataString.substring(0, dataString.length - 1); // Remove trailing '&'
      
        // Generate SHA-256 hash and append passphrase
        const hash = crypto.createHash('sha256').update(dataString).digest('hex');
        const hashedString = `${hash}${passphrase}`;
        console.log('Hashed string:', hashedString);
        console.log('Received signature:', hash);
        // Compare hashed string with received signature
        return hash;
      }

const verifyItnSignature = (data, passPhrase = null) => {
  // Create parameter string
  console.log('Data for signature verification:', data);
  let pfOutput = "";
  for (let key in data) {
    if(data.hasOwnProperty(key)){
        
      if (data[key] !== "") {
        pfOutput +=`${key}=${encodeURIComponent(data[key].trim()).replaceAll(/%20/g, "+")}&`
      }
    }
  }
  console.log('Parameter string for signature:', pfOutput);
  // Remove last ampersand
  let getString = pfOutput.slice(0, -1);
  if (passPhrase !== null) {
    getString +=`&passphrase=${encodeURIComponent(passPhrase.trim()).replaceAll(/%20/g, "+")}`;
  }
  console.log('Final string for hashing:', getString);
  return crypto.createHash("md5").update(getString).digest("hex");
}

async function saveBookingToFirestore(booking) {
  const admin = initFirebase();
  const db = admin.firestore();

  const collection = db.collection('bookings');
  
  // If booking.id provided, use it as document id, otherwise add and return generated id
  if (booking.id) {
    const docRef = collection.doc(String(booking.id));
    await docRef.set(booking, { merge: true });
    return { id: String(booking.id) };
  } else {
    // const docRef = await collection.add(booking);
    // // write back the generated id into the document for easier lookups later
    // await docRef.set({ id: docRef.id }, { merge: true });
    // return { id: docRef.id };
    throw new Error('Booking must have an id to be saved');
  }
}

/**
 * pay: { serviceId, bookingId, userEmail, itemName, username?, bookingData? }
 */
async function initiatePayment(pay) {
  try {
    // Initialize Firebase and attempt to read service package if serviceId provided
    const admin = initFirebase();
    const db = admin.firestore();

    // Try to resolve a service/package name and price from likely collection names
    let serviceData = { price: pay.amount || pay.totalPrice || '0', name: pay.itemName || 'Service' };
    if (!pay.id) {
        throw new Error('Payment object must include id field');
    }
    const doc = await db.collection('bookings').doc(pay.id).get();
    let dataD;
    if (doc.exists) {
        dataD = doc.data();
        console.log('Found booking data for id:', pay.id, dataD);
      // prefer fields price/priceInZar/amount and name/title
        serviceData = {...dataD};
    } else {
        console.warn('No booking found for id:', pay.id);
    }

    let data = {
        merchant_id: merchantId,
        merchant_key: merchantKey,
        cancel_url: 'http://www.yourdomain.co.za/cancel_url',
        return_url: `${ngrokBaseUrl}/transactions/redirector`,
        notify_url: `${ngrokBaseUrl}/transactions/notify`,
    
        name_first: pay.firstName || 'First',
        name_last: pay.lastName || 'Last',
        email_address: pay.guestEmail || '',

        m_payment_id: pay.id,
        amount: serviceData.totalPrice.toString()+'.00',
        item_name: 'Props',
        item_description: 'Booking from ' + (serviceData.guestEmail || ''),
  
        payment_method: 'cc',
        
    };
    data.signature = generateSignature3(data, passphrase);


    const myData = {};
    myData["merchant_id"] = merchantId;
    myData["merchant_key"] = merchantKey;
    myData["return_url"] = `${ngrokBaseUrl}/transactions/redirector/${pay.id}`;
    myData["cancel_url"] = `http://localhost:5173/payment/failed/${pay.id}`;
    myData["notify_url"] = `${ngrokBaseUrl}/transactions/notify`;
    // Buyer details
    // myData["name_first"] = "First Name";
    // myData["name_last"] = "Last Name";
    myData["email_address"] = pay.guestEmail;
    // Transaction details
    myData["m_payment_id"] = pay.id;
    myData["amount"] = serviceData.totalPrice.toString();
    myData["item_name"] = 'Booking for ' + pay.guestName;

    // Generate signature
    const myPassphrase = passphrase;
    myData["signature"] = generateSignature3(myData, myPassphrase);

    // Build complete URL for redirect
    const queryString = new URLSearchParams(myData);
    const completeUrl = `${baseUrl}?${queryString.toString()}`;

    dataD.id = pay.id;
    dataD.paymentStatus = 'pending';
    await saveBookingToFirestore(dataD);

    return { completeUrl };
  } catch (err) {

    console.error('initiatePayment error', err);
    throw err;
  }
}

module.exports = { initiatePayment, generateSignature, saveBookingToFirestore };
