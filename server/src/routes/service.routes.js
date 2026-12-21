const router = require('express').Router();
const { body } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const c = require('../controllers/service.controller');

const INTERVALS = [1, 5, 10, 15, 30, 60];

const rules = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }).withMessage('Name too long'),
  body('url')
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('A valid http or https URL is required'),
  body('intervalMinutes')
    .optional()
    .isIn(INTERVALS)
    .withMessage(`Interval must be one of: ${INTERVALS.join(', ')}`),
];

router.use(auth); // every service route needs a logged-in user

router.get('/', c.list);
router.post('/', rules, validate, c.create);
router.get('/:id', c.getOne);
router.put('/:id', rules, validate, c.update);
router.delete('/:id', c.remove);
router.patch('/:id/toggle', c.toggle);
router.post('/:id/check', c.checkNow);
router.get('/:id/checks', c.checks);
router.get('/:id/stats', c.stats);

module.exports = router;