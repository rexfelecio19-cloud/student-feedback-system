const Schedule = require('../models/Schedule');

// @desc  Get schedules
//        - Admin: all schedules (with createdBy populated)
//        - Staff: only their own schedules
exports.getSchedules = async (req, res) => {
  try {
    const query =
      req.user.role === 'admin' ? {} : { createdBy: req.user.id };

    const schedules = await Schedule.find(query)
      .populate('createdBy', 'name email role')
      .populate('feedbackId', 'subject status')
      .sort({ date: 1 });

    res.status(200).json({ success: true, schedules });
  } catch (error) {
    console.error('getSchedules error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching schedules',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// @desc  Create a schedule (staff & admin)
exports.createSchedule = async (req, res) => {
  try {
    const { feedbackId, studentName, subject, date, note } = req.body;

    if (!feedbackId || !studentName || !subject || !date) {
      return res.status(400).json({
        success: false,
        message: 'feedbackId, studentName, subject, and date are required',
      });
    }

    // One schedule per feedback per user (staff) — admin can create freely
    if (req.user.role !== 'admin') {
      const existing = await Schedule.findOne({
        feedbackId,
        createdBy: req.user.id,
      });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'A schedule for this feedback already exists',
        });
      }
    }

    const schedule = await Schedule.create({
      feedbackId,
      createdBy: req.user.id,
      studentName: studentName.trim(),
      subject: subject.trim(),
      date,
      note: note?.trim() || '',
    });

    await schedule.populate('createdBy', 'name email role');

    res.status(201).json({ success: true, schedule });
  } catch (error) {
    console.error('createSchedule error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating schedule',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// @desc  Update a schedule
//        - Staff: only their own
//        - Admin: any schedule
exports.updateSchedule = async (req, res) => {
  try {
    const schedule = await Schedule.findById(req.params.id);

    if (!schedule) {
      return res.status(404).json({ success: false, message: 'Schedule not found' });
    }

    const isOwner = schedule.createdBy.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this schedule',
      });
    }

    const { date, note } = req.body;

    if (!date) {
      return res.status(400).json({ success: false, message: 'date is required' });
    }

    schedule.date = date;
    schedule.note = note?.trim() ?? schedule.note;
    await schedule.save();

    await schedule.populate('createdBy', 'name email role');

    res.status(200).json({ success: true, schedule });
  } catch (error) {
    console.error('updateSchedule error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating schedule',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// @desc  Delete a schedule
//        - Staff: only their own
//        - Admin: any schedule
exports.deleteSchedule = async (req, res) => {
  try {
    const schedule = await Schedule.findById(req.params.id);

    if (!schedule) {
      return res.status(404).json({ success: false, message: 'Schedule not found' });
    }

    const isOwner = schedule.createdBy.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this schedule',
      });
    }

    await schedule.deleteOne();

    res.status(200).json({ success: true, message: 'Schedule deleted successfully' });
  } catch (error) {
    console.error('deleteSchedule error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting schedule',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = exports;