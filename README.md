# bnb-ical-availability

Small Express server that fetches a Booking.com iCal URL, parses booked ranges and can export an `.ics` file you can import into your calendar to block those dates.

Quick start

1. Install

```bash
cd /Users/sibonelovilakazi/Desktop/apis/bnb-backend
npm install
```

2. Run

```bash
npm start
# server runs on http://localhost:3000
```

Endpoints

- `POST /check-availability` - JSON body `{ "icalUrl": "<your-booking-ical-url>" }` returns parsed `ranges` and `blockedDates`.
- `POST /export-ics` - JSON body `{ "icalUrl": "<your-booking-ical-url>" }` returns an `.ics` file (attachment) containing all blocked date ranges as all-day events.

Examples

Get blocked ranges as JSON:

```bash
curl -X POST http://localhost:3000/check-availability \
  -H "Content-Type: application/json" \
  -d '{"icalUrl":"https://www.booking.com/.../calendar.ics"}'
```

Download blocked days as an importable .ics:

```bash
curl -X POST http://localhost:3000/export-ics \
  -H "Content-Type: application/json" \
  -d '{"icalUrl":"https://www.booking.com/.../calendar.ics"}' \
  -o blocked.ics
```

Notes

- The server treats event `end` as exclusive (typical for bookings where `end` is checkout date). All-day blocked events are created for the [start, end) range.
- If you want direct Google Calendar integration (automatic blocking), I can add OAuth2 flow and an optional `/sync-google` endpoint — tell me if you want that.

Email Service

- Place HTML templates in the `email-templates` folder (e.g. `confirmation.html`). Use `{{key}}` placeholders in templates.
- Set environment variables before running the server:

```bash
export EMAIL_USER="your-smtp-user@example.com"
export EMAIL_PASS="your-smtp-password-or-app-password"
# optional: override from address
export EMAIL_FROM="no-reply@yourdomain.com"
# optional: set an SMTP url like: smtp://user:pass@smtp.host:587
export EMAIL_TRANSPORT_URL="smtp://..."
```

- Example usage from Node (in your app):

```js
const { sendEmail } = require('./emailService');

await sendEmail({
  to: ['guest1@example.com', 'guest2@example.com'],
  subject: 'Booking confirmation',
  template: 'confirmation.html',
  templateData: { name: 'Alice', checkin: '2026-01-01', checkout: '2026-01-06' }
});

Firebase & PayFast / Transaction service

Required env vars:

```bash
# Firebase service account (path or JSON content)
export FIREBASE_SERVICE_ACCOUNT_PATH="/path/to/serviceAccountKey.json"
# OR
export FIREBASE_SERVICE_ACCOUNT_JSON='{...}'
export FIREBASE_PROJECT_ID="vilakazi-props-booking"

# PayFast / payment provider settings (defaults provided for sandbox)
export PAYFAST_MERCHANT_ID="10028968"
export PAYFAST_MERCHANT_KEY="ch0g75sg2ex5s"
export PAYFAST_PASSPHRASE="ThisIsCodemicSandbox"
export PAYFAST_BASE_URL="https://sandbox.payfast.co.za/eng/process"
export NGROK_BASE_URL="https://us-central1-easy-wash-68220.cloudfunctions.net/api"
```

Example using the `transactionService`:

```js
const { initiatePayment } = require('./transactionService');

const pay = {
  serviceId: 'SERVICE_DOC_ID',
  bookingId: 'booking-123',
  userEmail: 'john.smith@email.com',
  itemName: 'Cozy cabin stay',
  username: 'johnsmith',
  bookingData: {
    id: '1', listingId: '1', guestId: 'guest1', guestName: 'John & Sarah Smith',
    guestEmail: 'john.smith@email.com', guestPhone: '+27 82 123 4567',
    checkIn: '2024-02-15', checkOut: '2024-02-18', guests: 2, totalPrice: 7500,
    status: 'confirmed', createdAt: '2024-02-01T10:30:00Z', specialRequests: 'Anniversary', paymentStatus: 'pending'
  }
};

(async () => {
  const result = await initiatePayment(pay);
  console.log('Payment initiation result:', result);
})();
```
```
