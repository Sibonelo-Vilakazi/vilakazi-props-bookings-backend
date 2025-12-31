const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const axios = require('axios');
const ical = require('node-ical');
const { sendEmail } = require('./emailService');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.urlencoded({ extended: true }));


function formatDate(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function yyyymmdd(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

function datesBetweenInclusive(start, endExclusive) {
  const dates = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const end = new Date(endExclusive.getFullYear(), endExclusive.getMonth(), endExclusive.getDate());
  while (cur < end) {
    dates.push(formatDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

async function fetchIcal(icalUrl) {
  const resp = await axios.get(icalUrl, { responseType: 'text' });
  return resp.data;
}

function parseIcalData(icalData) {
  const parsed = ical.parseICS(icalData);
  const ranges = [];
  const blockedDatesSet = new Set();

  for (const k of Object.keys(parsed)) {
    const ev = parsed[k];
    if (ev && ev.type === 'VEVENT' && ev.start && ev.end) {
      // Booking iCal typically uses end as checkout day; we treat end as exclusive
      const start = new Date(ev.start);
      const end = new Date(ev.end);
      const dates = datesBetweenInclusive(start, end);
      dates.forEach(d => blockedDatesSet.add(d));
      ranges.push({ start: formatDate(start), end: formatDate(end), title: ev.summary || 'Booked', uid: ev.uid || k, dates });
    }
  }

  const blockedDates = Array.from(blockedDatesSet).sort();
  return { ranges, blockedDates };
}

app.get('/', (req, res) => {
  res.send({ ok: true, message: 'bnb-ical-availability server' });
});

// POST /check-availability  { icalUrl }
app.post('/check-availability', async (req, res) => {
  try {
    let {  icalUrls = [] } = req.body;
    icalUrls = ["https://086f4972a1f2.ngrok-free.app/custom.ics", "https://www.airbnb.co.za/calendar/ical/1511776359658637046.ics?t=e201cdc374f94946ac53b0ce56c02e55"]
    if(!icalUrls) {
      return res.status(400).json({ error: 'icalUrl is required in JSON body' });
    }
    let data;
    
  
    await Promise.all(icalUrls.map(async (url) => {
      const raw = await fetchIcal(url);
      const parsed = parseIcalData(raw);
      data = data || { ranges: [], blockedDates: [] };
      if (parsed && parsed.ranges && parsed.ranges.length) {
        data.ranges.push(...parsed.ranges);
      }
      if (parsed && parsed.blockedDates && parsed.blockedDates.length) {
        data.blockedDates = Array.from(new Set([...(data.blockedDates || []), ...parsed.blockedDates])).sort();
      }
      console.dir(data);
    }));
    return res.json(data);
  } catch (err) {
    console.log('Error in /check-availability:', err);
    console.error(err?.response?.status, err?.message);
    return res.status(500).json({ error: 'failed to fetch/parse ical', details: err.message });
  }
});

app.post('/booking-stay', async (req, res) => {
    

    // POST  

    const data = req.body;
    try{

    }catch (error){ 
        return res.status(500).json({ error: 'Invalid booking stay data' });
    }
    console.log('Received booking stay data:', data);

});

// POST /export-ics  { icalUrl }
// Returns a text/calendar .ics file containing all blocked ranges as all-day events
app.post('/export-ics', async (req, res) => {
  try {
    const { icalUrl } = req.body;
    if (!icalUrl) return res.status(400).json({ error: 'icalUrl is required in JSON body' });
    const raw = await fetchIcal(icalUrl);
    const { ranges } = parseIcalData(raw);

    const lines = [];
    lines.push('BEGIN:VCALENDAR');
    lines.push('VERSION:2.0');
    lines.push('PRODID:-//bnb-ical-availability//EN');

    for (const r of ranges) {
      // Use DTSTART/DTEND as DATE (DTEND is exclusive per RFC5545 for all-day events)
      const uid = r.uid || `${Math.random().toString(36).slice(2)}@bnb`;
      const dtStart = yyyymmdd(new Date(r.start));
      const dtEnd = yyyymmdd(new Date(r.end));
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${uid}`);
      lines.push(`SUMMARY:Blocked - ${r.title}`);
      lines.push(`DTSTAMP:${yyyymmdd(new Date())}T000000Z`);
      lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
      lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
      lines.push('TRANSP:OPAQUE');
      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    const ics = lines.join('\r\n');

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=blocked.ics');
    return res.send(ics);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'failed to export ics', details: err.message });
  }
});
// POST /create-ics
// Creates a custom .ics calendar with events provided in the request body
app.post('/create-ics', async (req, res) => {
  try {
    const { events } = req.body;
    console.log(events);
    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({ error: 'events array is required in JSON body' });
    }

    const lines = [];
    lines.push('BEGIN:VCALENDAR');
    lines.push('VERSION:2.0');
    lines.push('PRODID:-//custom-ical-generator//EN');

    for (const event of events) {
      const { start, end, title, uid } = event;
      if (!start || !end || !title) {
        return res.status(400).json({ error: 'Each event must have start, end, and title fields' });
      }

      const dtStart = yyyymmdd(new Date(start));
      const dtEnd = yyyymmdd(new Date(end));
      const eventUid = uid || `${Math.random().toString(36).slice(2)}@custom`;

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${eventUid}`);
      lines.push(`SUMMARY:${title}`);
      lines.push(`DTSTAMP:${yyyymmdd(new Date())}T000000Z`);
      lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
      lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
      lines.push('TRANSP:OPAQUE');
      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    const ics = lines.join('\r\n');
    const filePath = path.join(__dirname, 'custom.ics');
    fs.writeFileSync(filePath, ics, 'utf8');

    const fileUrl = `${req.protocol}://${req.get('host')}/custom.ics`;
    console.log(`ICS file saved at: ${filePath}`);
    console.log(`File URL: ${fileUrl}`);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=custom.ics');
    
    return res.send(ics);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'failed to create ics', details: err.message });
  }
});

// GET /custom.ics - serve previously created custom.ics file
app.get('/custom.ics', (req, res) => {
  try {
    const filePath = path.join(__dirname, 'custom.ics');
    if (!fs.existsSync(filePath)) {
      return res.status(404).send('custom.ics not found. Create it by POSTing to /create-ics');
    }

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=custom.ics');
    return res.sendFile(filePath);
  } catch (err) {
    console.error(err);
    return res.status(500).send('failed to serve custom.ics');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {

  console.log(`bnb-ical-availability listening on ${PORT}`);
});

// Transactions endpoints
const { TransactionsService } = require('./TransactionsService');
const { BookingService } = require('./bookingService');

// POST /transactions/initiate
app.post('/transactions/initiate', async (req, res) => {
  try {
    const data = req.body;
    const transactionService = new TransactionsService();
    const response = await transactionService.initiatePayment(data);
    console.log('Initiate payment response:', response);
    return res.json(response);
  } catch (err) {
    console.error('transactions/initiate error', err);
    console.log(err);
    //return res.status(500).json({ error: 'failed to initiate payment', details: err.message } );
  }
});

// GET or POST /transactions/redirector
app.all('/transactions/redirector/:bookingId', async (req, res) => {
  try {
    const { bookingId } = req.params;
    return res.redirect(`http://localhost:5173/payment/success/${bookingId}`); 
  } catch (err) {
    console.error('redirector error', err);
    return res.status(500).send('redirect failed');
  }
});

// POST /transactions/notify - payment provider callbacks
app.post('/transactions/notify', async (req, res) => {
  try {
    const data = req.body;
    const paymentStatus = data.payment_status;
    const paymentId = data.m_payment_id;
    console.log('Payment status:', paymentStatus, 'Payment ID:', paymentId);
    const bookingService = new BookingService();

    if (!paymentId) {
      return res.status(400).json({ error: 'm_payment_id is required' });
    }

    if (paymentStatus === 'CANCELLED') {
      const response = await bookingService.updateBookingPaymentStatus(paymentId, paymentStatus);
      if (response.error) {
        return res.status(response.error.status).json(response);
      }
      return res.status(400).json('Payment cancelled');
    }

    const response = await bookingService.updateBookingPaymentStatus(paymentId, paymentStatus);
    if(paymentStatus === 'COMPLETE'){
      console.log('Generating ICS file for booking id:', paymentId);
      const bookingService = new BookingService();
      const response = await bookingService.getBookingById(paymentId);
      console.log('Booking details for ICS generation:', response);
      await bookingService.updateICSFile(paymentId, response.data);
    }
    if (response.error) {
      return res.status(response.error.status).json(response);
    }

    return res.json(response);
  } catch (err) {
    console.error('transactions/notify error', err);
    return res.status(500).json({ error: 'internal server error' });
  }
});

// POST /reservations/cancel - remove event(s) from custom.ics by UID
app.post('/reservations/cancel', async (req, res) => {
  try {
    const { uid, bookingId, reason, cancelledAt, cancelledBy } = req.body || {};
    if (!uid) return res.status(400).json({ error: 'uid is required in body' });

    const filePath = path.join(__dirname, 'custom.ics');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'custom.ics not found' });
    }

    let ics = fs.readFileSync(filePath, 'utf8');
    const vevents = ics.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    let removed = 0;
    let newIcs = ics;

    for (const block of vevents) {
      const m = block.match(/UID:\s*(.+)/i);
      if (m && m[1]) {
        const eventUid = m[1].trim();
        if (eventUid === uid) {
          newIcs = newIcs.replace(block, '');
          removed++;
        }
      }
    }

    if (removed === 0) {
      //return res.status(404).json({ error: 'No event with the provided UID was found in custom.ics' });
    }

    // Clean up multiple blank lines
    newIcs = newIcs.replace(/\r?\n{3,}/g, '\r\n\r\n');

    fs.writeFileSync(filePath, newIcs, 'utf8');

    // Optionally update booking record if bookingId provided
    if (bookingId) {
      try {
        const { BookingService } = require('./bookingService');
        const bookingService = new BookingService();
        await bookingService.updateBookingPaymentStatus(bookingId, 'CANCELLED', { reason, cancelledAt, cancelledBy });

        // Fetch booking details and send cancellation email to the guest
        try {
          const bookingResp = await bookingService.getBookingById(bookingId);
          if (bookingResp && bookingResp.ok && bookingResp.data) {
            const b = bookingResp.data;
            const templateData = {
              name: b.guestName || b.username || 'Guest',
              bookingId: b.id || bookingId,
              listingTitle: b.listingTitle || b.listingId || 'Your listing',
              checkin: b.checkIn || b.checkin || '',
              checkout: b.checkOut || b.checkout || '',
              guests: b.guests || '',
              totalPrice: b.totalPrice ? `R${b.totalPrice}` : (b.totalPriceFormatted || 'R0'),
              cancelledAt: cancelledAt || new Date().toISOString(),
              reason: reason || 'No reason provided',
              detailsUrl: b.detailsUrl || `http://localhost:5173/reservations/${bookingId}`,
              supportEmail: process.env.SUPPORT_EMAIL || 'support@vilakazi-props.co.za',
              year: new Date().getFullYear()
            };

            if (b.guestEmail) {
              await sendEmail({
                to: [b.guestEmail],
                subject: `Your reservation ${templateData.bookingId} has been cancelled`,
                template: 'cancellation.html',
                templateData
              });
            } else {
              console.warn('No guestEmail found on booking', bookingId);
            }
          }
        } catch (err) {
          console.error('Failed to fetch booking details or send cancellation email', err);
        }
      } catch (err) {
        console.error('Failed to update booking status for bookingId', bookingId, err);
      }
    }

    return res.json({ ok: true, removed, file: '/custom.ics' });
  } catch (err) {
    console.error('reservations/cancel error', err);
    return res.status(500).json({ error: 'internal server error' });
  }
});
