import { schedulesAPI } from '../services/api';

// ── Per-user schedule helpers ──
// Key is scoped to the logged-in user's ID so staff1 and staff2 have separate schedules.

export const getSchedulesKey = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    return `feedbackSchedules_${user.id || 'unknown'}`;
  } catch {
    return 'feedbackSchedules_unknown';
  }
};

export const getSchedules = () => {
  try { return JSON.parse(localStorage.getItem(getSchedulesKey()) || '[]'); }
  catch { return []; }
};

export const saveSchedules = (schedules) => {
  localStorage.setItem(getSchedulesKey(), JSON.stringify(schedules));
  window.dispatchEvent(new Event('schedulesUpdated'));
};

// ── Backend API helpers (used by SchedulesPage) ───────────────────────────

export const refreshSchedulesCache = async () => {
  try {
    const res = await schedulesAPI.getAll();
    return res.data.schedules || [];
  } catch {
    return [];
  }
};

export const createSchedule = async ({ feedbackId, studentName, subject, date, note }) => {
  const res = await schedulesAPI.create({ feedbackId, studentName, subject, date, note });
  window.dispatchEvent(new Event('schedulesUpdated'));
  return res.data.schedule;
};

export const updateSchedule = async (id, { date, note }) => {
  const res = await schedulesAPI.update(id, { date, note });
  window.dispatchEvent(new Event('schedulesUpdated'));
  return res.data.schedule;
};

export const deleteScheduleById = async (id) => {
  await schedulesAPI.delete(id);
  window.dispatchEvent(new Event('schedulesUpdated'));
};