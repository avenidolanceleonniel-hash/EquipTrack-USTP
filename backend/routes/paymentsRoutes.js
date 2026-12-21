const express = require('express');
const router = express.Router();

const {
    getPayments,
    getPaymentOptions,
    createPayment,
    updatePayment,
    deletePayment
} = require('../controllers/paymentsController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(authenticateToken, authorizeRoles('Admin', 'Staff'));

router.get('/', getPayments);
router.get('/options', getPaymentOptions);
router.post('/', createPayment);
router.put('/:id', updatePayment);
router.delete('/:id', deletePayment);

module.exports = router;
