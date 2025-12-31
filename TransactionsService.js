const transactionService = require('./transactionService');

class TransactionsService {
  constructor() {}

  async initiatePayment(pay) {
    return transactionService.initiatePayment(pay);
  }
}

module.exports = { TransactionsService };
