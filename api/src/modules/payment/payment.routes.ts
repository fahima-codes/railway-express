import { Router } from 'express';
import { ObjectId } from 'mongodb';
import paymentController from './payment.controller.ts';
import bookingRepository from '../booking/booking.repository.ts';
import trainService from '../train/train.service.ts';
import SSLCommerzPayment from 'sslcommerz-lts';
import dotenv from 'dotenv';
dotenv.config({ override: true });

export const paymentRouter = Router();

paymentRouter.get('/', paymentController.getAllPayments);

const getSSLCz = () => {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASS;
  if (!storeId || !storePassword) {
    throw new Error('SSLCommerz credentials are not configured');
  }

  const sslcz = new SSLCommerzPayment(
    storeId,
    storePassword,
    process.env.SSLCOMMERZ_STORE_IS_LIVE === 'true',
  );

  return sslcz;
};

paymentRouter.post('/init', async (req, res) => {
  console.log('Payment init request body:', req.body);

  const bookingId = req.body?.bookingId;
  if (typeof bookingId !== 'string' || !ObjectId.isValid(bookingId)) {
    res
      .status(400)
      .send({ success: false, message: 'A valid bookingId is required.' });
    return;
  }

  const booking = await bookingRepository.findById(new ObjectId(bookingId));
  if (!booking) {
    res.status(404).send({ success: false, message: 'Booking not found.' });
    return;
  }

  const train = await trainService.loadTrainById(booking.trainId.toHexString());
  if (!train) {
    res.status(404).send({ success: false, message: 'Train not found.' });
    return;
  }

  const totalAmount = (train.fare.amountMinor * booking.quantity) / 100;

  const data = {
    total_amount: totalAmount,
    currency: 'BDT',
    tran_id: booking.providerTransactionId, // correlates the callback to this booking
    success_url: `http://localhost:5000/api/v1/payments/success`,
    fail_url: `http://localhost:5000/api/v1/payments/failure`,
    cancel_url: `http://localhost:5000/api/v1/payments/failure`,
    ipn_url: `http://localhost:5000/api/v1/payments/ipn`,

    shipping_method: 'Courier',
    product_name: 'Computer.',
    product_category: 'Electronic',
    product_profile: 'general',
    cus_name: 'Customer Name',
    cus_email: 'customer@example.com',
    cus_add1: 'Dhaka',
    cus_add2: 'Dhaka',
    cus_city: 'Dhaka',
    cus_state: 'Dhaka',
    cus_postcode: '1000',
    cus_country: 'Bangladesh',
    cus_phone: '01711111111',
    cus_fax: '01711111111',
    ship_name: 'Customer Name',
    ship_add1: 'Dhaka',
    ship_add2: 'Dhaka',
    ship_city: 'Dhaka',
    ship_state: 'Dhaka',
    ship_postcode: 1000,
    ship_country: 'Bangladesh',
  };

  getSSLCz()
    .init(data)
    .then(apiResponse => {
      // Redirect the user to payment gateway
      let GatewayPageURL = apiResponse.GatewayPageURL;
      res.send({
        success: true,
        url: GatewayPageURL,
      });
      console.log('Redirecting to: ', GatewayPageURL);
    });
});

// Provider notifications. The success handler verifies the payment and runs
// the approved payment-success transaction before redirecting to the client.
paymentRouter.post('/success', paymentController.completePayment);
paymentRouter.post('/failure', paymentController.failPayment);

paymentRouter.post('/ipn', paymentController.completePayment);
