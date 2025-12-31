const { sendEmail } = require('./emailService');
const { initFirebase } = require('./firebaseAdmin');

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class BookingService {
  constructor() {
    this.admin = initFirebase();
    this.db = this.admin.firestore();
    this.collectionName = 'bookings';
  }

/**
 * Get booking details by booking ID
 * @param {string} bookingId
 * @returns {Promise<Object>} Booking details or error
 */
async getBookingById(bookingId) {
    try {
        console.log('Fetching booking details for booking ID:', bookingId);
        const doc = await this.db.collection(this.collectionName).doc(bookingId).get();

        if (!doc.exists) {
            console.log('No booking found for booking ID:', bookingId);
            return { error: { status: 404, message: 'Booking not found' } };
        }

        const data = doc.data();
        console.log('Booking details retrieved for booking ID:', bookingId, data);
        return { ok: true, data };
    } catch (err) {
        console.error('getBookingById error', err);
        return { error: { status: 500, message: 'Internal server error' } };
    }
}

  /**
   * Update booking payment status by m_payment_id
   * @param {string} mPaymentId
   * @param {string} paymentStatus
   */
  async updateBookingPaymentStatus(mPaymentId, paymentStatus, extraData = null) {
    try {
      console.log('Updating booking payment status for m_payment_id:', mPaymentId, 'to', paymentStatus);
      const q = await this.db.collection(this.collectionName).doc(mPaymentId).get();

      if (!q.exists) {
        console.log('No booking found for payment id:', mPaymentId);
        return { error: { status: 404, message: 'Booking not found for payment id' } };
      }

      const doc = q;
      const data = doc.data() || {};

      console.log('Updating booking id:', doc.id, 'with payment status:', data);

      // Update payment subdocument and top-level status
      const payment = data;
      payment.status = paymentStatus;
      payment.paymentStatus = paymentStatus;
      payment.updatedAt = new Date().toISOString();

      let update = {
        ...payment,
        paymentStatus
      };

      if(update.extraData && typeof update.extraData === 'object' && extraData && typeof extraData === 'object') {
        update = { ...update, ...extraData };
      }

      await doc.ref.set(update, { merge: true });
          await sendEmail({
          to: [payment.guestEmail],
          subject: 'Booking confirmation',
          template: 'confirmation.html',
          templateData: { name: payment.guestName,
            listingTitle: 'Vilakazi Props',
            checkin: payment.checkIn,
            checkout: payment.checkOut,
            guests: payment.guests || 1,
            bookingId: doc.id,
            nightlyRate: payment.nightlyRate || 'R500',
            cleaningFee: payment.cleaningFee || 'R200',
            serviceFee: payment.serviceFee || 'R50',
            totalPrice: payment.totalPrice || 'R0',
            paymentStatus: payment.paymentStatus || 'Payment Pending',
            detailsUrl: payment.detailsUrl || `http://localhost:5173/reservations/${doc.id}`,
            guestEmail: payment.guestEmail,
            guestPhone: payment.guestPhone,
            specialRequests: payment.specialRequests || 'None'
           }
        });
      return { ok: true, id: doc.id };
    } catch (err) {
      console.error('updateBookingPaymentStatus error', err);
      return { error: { status: 500, message: 'Internal server error' } };
    }
  }


/**
 * Update the custom .ics file with the new booking
 * @param {string} bookingId
 * @param {Object} bookingDetails
 */
async updateICSFile(bookingId, bookingDetails) {

    try {
        console.log('Updating .ics file for booking id:', bookingId);
        const icsPath = path.join(__dirname, 'custom.ics');

        const pad = (n) => String(n).padStart(2, '0');

        const formatDateYYYYMMDD = (date) => {
            const y = date.getUTCFullYear();
            const m = pad(date.getUTCMonth() + 1);
            const d = pad(date.getUTCDate());
            return `${y}${m}${d}`;
        };

        const formatDTStamp = (date) => {
            const y = date.getUTCFullYear();
            const m = pad(date.getUTCMonth() + 1);
            const d = pad(date.getUTCDate());
            const hh = pad(date.getUTCHours());
            const mm = pad(date.getUTCMinutes());
            const ss = pad(date.getUTCSeconds());
            return `${y}${m}${d}T${hh}${mm}${ss}Z`;
        };

        // Normalize possible property names
    

        const checkInDate = new Date(bookingDetails.checkIn);
        let checkOutDate = new Date(bookingDetails.checkOut);

        // Build VEVENT
        const dtstamp = formatDTStamp(new Date());
        const dtstart = formatDateYYYYMMDD(checkInDate);
        const dtend = formatDateYYYYMMDD(checkOutDate);

        // Make a simple safe UID
        const uid = bookingId;

        // Summary from booking description (fallback to id)
        let summary = bookingDetails.description || bookingDetails.summary || `Booking ${bookingId}`;
        // Escape newlines and commas for ICS
        summary = 'Booking from ' + (bookingDetails.guestName || 'Guest')/ + ' (' + (bookingDetails.guestEmail || 'no-email') + ')';

        const vevent = [
            'BEGIN:VEVENT',
            `DTSTAMP:${dtstamp}`,
            `DTSTART;VALUE=DATE:${dtstart}`,
            `DTEND;VALUE=DATE:${dtend}`,
            `SUMMARY:${summary}`,
            `UID:${uid}`,
            'END:VEVENT'
        ].join('\r\n') + '\r\n';

        let fileContent = '';
        if (fs.existsSync(icsPath)) {
            fileContent = fs.readFileSync(icsPath, 'utf8');
            const endIndex = fileContent.lastIndexOf('END:VCALENDAR');
            if (endIndex !== -1) {
                // Insert before END:VCALENDAR
                const before = fileContent.slice(0, endIndex);
                const after = fileContent.slice(endIndex);
                fileContent = before + vevent + after;
            } else {
                // No VCALENDAR footer — append a proper calendar wrapper
                fileContent = [
                    'BEGIN:VCALENDAR',
                    'VERSION:2.0',
                    'PRODID:-//YourCompany//BookingCalendar//EN',
                    'CALSCALE:GREGORIAN',
                    'METHOD:PUBLISH',
                    vevent,
                    'END:VCALENDAR'
                ].join('\r\n') + '\r\n';
            }
        } else {
            // Create new calendar with this event
            fileContent = [
                'BEGIN:VCALENDAR',
                'VERSION:2.0',
                'PRODID:-//YourCompany//BookingCalendar//EN',
                'CALSCALE:GREGORIAN',
                'METHOD:PUBLISH',
                vevent,
                'END:VCALENDAR'
            ].join('\r\n') + '\r\n';
        }

        // Write file atomically
        const tmpPath = `${icsPath}.tmp`;
        fs.writeFileSync(tmpPath, fileContent, 'utf8');
        fs.renameSync(tmpPath, icsPath);
        console.log('ICS file updated at', icsPath, 'with event UID', uid);
        
    } catch (err) {
        console.error('updateICSFile error', err);
    }
}
}

module.exports = { BookingService };
