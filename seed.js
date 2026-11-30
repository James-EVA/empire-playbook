// first-run seed: session 1 (30 Nov), session 2 (Tue 8 Dec 12pm PHT), call-01 commitments (draft coaching sheet 01).
window.EPB_SEED = function (uuid) {
  const s1 = uuid(), s2 = uuid();
  const c = (sort, title, who, start, end, due, source, notes) => ({
    id: uuid(), session_id: s1, title, who, slot_start: start, slot_end: end, due_at: due,
    status: start ? 'scheduled' : 'todo', source, notes: notes || '', sort, done_at: null });
  const DUE8 = '2026-12-08T12:00:00+08:00';
  return {
    sessions: [
      { id: s1, number: 1, starts_at: '2026-11-30T11:00:00+08:00', minutes: 60, status: 'done', coach: 'MarieCris Beygel',
        notes: 'Onboarding call. Handbook walk-through, pillars homework, role sheets + GM numbers.',
        links: { granola: 'https://notes.granola.ai/d/168f37e5-98e0-40a0-9982-c56776343697', video: 'https://kommodo.ai/recordings/fpzUFvY9pwX6PESuqeGb?onlyRecording=1' } },
      { id: s2, number: 2, starts_at: '2026-12-08T12:00:00+08:00', minutes: 30, status: 'booked', coach: 'MarieCris Beygel',
        notes: 'Pillars exercise (p16-17) review. Invite from MarieCris pending.', links: {} }
    ],
    forms: [
      { id: uuid(), session_id: s1, kind: 'session_focus_plan', data: {}, status: 'draft', due_at: null },
      { id: uuid(), session_id: s1, kind: 'reflection', data: {}, status: 'draft', due_at: '2026-11-30T23:59:00+08:00' },
      { id: uuid(), session_id: s2, kind: 'return_to_coach', data: {}, status: 'draft', due_at: '2026-12-07T12:00:00+08:00' }
    ],
    commitments: [
      c(0, 'Post-session reflection for call 01 (p47 stop/start/continue)', 'James', '2026-11-30T16:00:00+08:00', '2026-11-30T16:20:00+08:00', '2026-11-30T23:59:00+08:00', 'p47 after each call', 'optional for the onboarding call'),
      c(1, 'Watch Life DNA + do the exercises (p11-15)', 'James', '2026-12-01T10:00:00+08:00', '2026-12-01T13:30:00+08:00', DUE8, '11:58:05 "I will commit to getting the those two watching"'),
      c(2, 'Watch 90-Day Rotation (6 min) + log both on p4', 'James', '2026-12-01T13:30:00+08:00', '2026-12-01T13:45:00+08:00', DUE8, '11:58:15'),
      c(3, 'Pillars p16-17 step 1+2: 10/10 sentence + rating on trajectory x8 (+ 12-month goals on p6)', 'James', '2026-12-02T13:30:00+08:00', '2026-12-02T15:00:00+08:00', DUE8, '11:58:21 "page 16 the three items"'),
      c(4, 'Pillars step 3: daily / weekly / monthly habit x8, then pick what to commit to', 'James', '2026-12-03T14:00:00+08:00', '2026-12-03T15:00:00+08:00', DUE8, '11:43:57 "I\'ll do them all, and then I\'ll decide"'),
      c(5, 'Role sheet template + existing JDs ready', 'Jayde', null, null, '2026-12-02T17:00:00+08:00', 'prep for role sheets'),
      c(6, 'Role sheets: critical factors, critical numbers, lag KPIs per team member', 'James', '2026-12-03T07:00:00+08:00', '2026-12-03T09:00:00+08:00', '2026-12-05T12:00:00+08:00', '12:11:20 "I\'ll have that ready"', 'finish Sat 5 Dec 7:30-9:30. James sends to MarieCris on WhatsApp.'),
      c(7, 'GM hire numbers model draft (185 vs 250 billable)', 'Virtual CFO', null, null, '2026-12-02T17:00:00+08:00', '12:06:55'),
      c(8, 'GM hire numbers: review + decide', 'James', '2026-12-03T09:30:00+08:00', '2026-12-03T10:00:00+08:00', DUE8, '12:06:55 "I\'ll do the number modeling on the GM hire"'),
      c(9, 'Booked-out dates for the year: compile list for Ethan', 'Jayde', null, null, '2026-12-02T17:00:00+08:00', '11:50:03'),
      c(10, 'Booked-out dates: check + send to Ethan (James sends)', 'James', '2026-12-03T15:00:00+08:00', '2026-12-03T15:20:00+08:00', '2026-12-03T18:00:00+08:00', '11:50:03 "To Ethan"'),
      c(12, 'Send role sheets to MarieCris on WhatsApp (James sends)', 'James', null, null, '2026-12-07T12:00:00+08:00', '12:08:29 "you\'re gonna send me the roles"', 'before session 2 so she can review'),
      c(11, 'RETURN TO COACH form (p48) + PDF, James sends 24h prior', 'James', '2026-12-06T09:00:00+08:00', '2026-12-06T09:45:00+08:00', '2026-12-07T12:00:00+08:00', '11:57:10 "Absolute compliance"')
    ],
    pages: [], entries: [], pillar_snapshots: [], role_sheets: []
  };
};
