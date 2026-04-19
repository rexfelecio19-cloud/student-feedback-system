const express = require('express');
const router = express.Router();
const { protect, requireAdminOrStaff } = require('../middleware/auth');
const scheduleController = require('../controllers/scheduleController');

// All routes require auth + admin or staff role
router.get('/',      protect, requireAdminOrStaff, scheduleController.getSchedules);
router.post('/',     protect, requireAdminOrStaff, scheduleController.createSchedule);
router.put('/:id',   protect, requireAdminOrStaff, scheduleController.updateSchedule);
router.delete('/:id',protect, requireAdminOrStaff, scheduleController.deleteSchedule);

module.exports = router;