// field definitions, labelled like the Empire Circle student handbook pages.
// labels follow raw/coaching/2026-11-30/workbook-and-notes-extract.md.
(function () {
  const A = (k, label, hint) => ({ k, label, type: 'area', hint });
  const X = (k, label, hint) => ({ k, label, type: 'text', hint });
  const D = (k, label) => ({ k, label, type: 'date' });
  const H = label => ({ type: 'head', label });
  const goal = n => ({ group: 'KEY GOAL ' + n, fields: [
    A('g' + n + '_goal', 'Key goal ' + n), A('g' + n + '_outcome', 'Outcome'),
    { k: 'g' + n + '_priority', label: 'Priority', type: 'select', options: ['', '1', '2', '3'] },
    { k: 'g' + n + '_actions', label: 'Actions', type: 'rows', min: 3, cols: [
      { k: 'action', label: 'Action', type: 'text' }, { k: 'fortnight', label: 'Fortnight date', type: 'date' },
      { k: 'result', label: 'Result/reward', type: 'text' }] }] });

  const FORMS = {
    return_to_coach: { title: 'RETURN TO COACH 24 HOURS PRIOR', page: 'p48', short: 'Return to coach', when: 'send to MarieCris 24h before the session',
      fields: [D('todays_date', "Today's date"),
        A('grateful', 'What I am most grateful for'), A('worked', 'What worked (since we last spoke)?'),
        A('didnt', "What didn't work?"), A('focus', 'Focus'),
        H('Personal wins + reward'),
        A('personal_wins', 'Personal wins'), X('personal_reward', 'Reward (personal)'),
        H('Empire wins + reward'),
        A('empire_wins', 'Empire wins'), X('empire_reward', 'Reward (empire)'),
        A('discuss', 'What else would you like to discuss?')] },
    session_focus_plan: { title: 'SESSION FOCUS PLAN', page: 'p46', short: 'Session focus plan', when: 'fill in during / right after the call',
      groups: [goal(1), goal(2), goal(3)] },
    reflection: { title: 'REFLECTION', page: 'p47', short: 'Reflection', when: 'after each call, PDF to MarieCris',
      fields: [A('stop', 'Stop'), A('start', 'Start'), A('continue', 'Continue'),
        A('learning', 'New experiences & learning'), A('connect', 'Connect & re-connect'),
        A('rewards', 'Rewards'), A('dates', 'Dates to remember')] }
  };

  const PILLARS = [['wealth', 'Wealth'], ['empire', 'Empire'], ['obligation', 'Obligation'], ['love', 'Love'],
    ['wellness', 'Wellness'], ['fun', 'Fun'], ['endeavour', 'Endeavour'], ['community', 'Community & Family']];

  // keys lib0-lib14 match rows already saved. lib15 is 90-Day Rotation (James's notes: log both on p4).
  const LIB_FIELDS = [
    ['lib0', 'Introduction videos'],
    ['lib15', '90-Day Rotation'],
    ['lib1', 'Day by Design'],
    ['lib2', 'Life DNA'],
    ['lib3', 'Life Pillars'],
    ['lib4', 'Deal Mastery'],
    ['lib5', 'Tribe Mastery'],
    ['lib6', 'Sales Mastery'],
    ['lib7', 'Leadership Mastery'],
    ['lib8', 'Empire Mastery'],
    ['lib9', 'Start'],
    ['lib10', 'Build'],
    ['lib11', 'Grow'],
    ['lib12', 'Scale'],
    ['lib13', 'Empire Mastery (live)', true],
    ['lib14', 'Deal Mastery (live)', true]
  ].map(([k, label, live]) => ({ k, label, type: 'date', check: true, live: !!live }));

  const DNA = {
    p11: [A('inst_is', 'Instability is…')],
    p12: [A('inst_not', 'Instability is not…')],
    p13: [A('st_only', 'Only when…'), A('st_every', 'Every time…'), A('st_any', 'Any time…')],
    p14: [A('in_only', 'Only when…'), A('in_every', 'Every time…'), A('in_any', 'Any time…')],
    p15: [
      A('w1a', '1. Every time I (instability behaviour)'), A('w1b', 'I will'),
      A('w2a', '2. Anytime I'), A('w2b', 'I will'),
      A('w3a', '3. If I feel'), A('w3b', 'I will'),
      A('notes', 'Notes')]
  };

  const PAGES = {
    library: { title: 'ON-DEMAND LIBRARY CHECKLIST', page: 'p4', sub: 'Inspect what you expect', fields: LIB_FIELDS },
    life_board: { title: 'LIFE BOARD', page: 'p6-7', sub: 'Goals / vision, then accomplishment / gratitude',
      fields: [{ k: 'goals', label: 'Goals / vision', type: 'rows', min: 3, cols: [
        { k: 'goal', label: 'Goal', type: 'text' }, { k: 'pillar', label: 'Pillar', type: 'select', options: [''].concat(PILLARS.map(p => p[1])) },
        { k: 'by', label: 'By when', type: 'date' }, { k: 'achieved', label: 'Achieved', type: 'date' },
        { k: 'gratitude', label: 'Gratitude', type: 'text' }] }] },
    life_dna: { title: 'LIFE DNA', page: 'p11-15', sub: 'Stability / instability',
      groups: [
        { group: 'p11 INSTABILITY IS…', fields: DNA.p11 },
        { group: 'p12 INSTABILITY IS NOT…', fields: DNA.p12 },
        { group: 'p13 RULES FOR STABILITY', fields: DNA.p13 },
        { group: 'p14 RULES FOR INSTABILITY', fields: DNA.p14 },
        { group: 'p15 WAYS TO GO FROM INSTABILITY TO STABILITY', fields: DNA.p15 }] },
    pillars: { title: 'LIFE PILLAR', page: 'p16-17', sub: 'One thing I can introduce to improve', special: 'pillars' },
    bank_zone: { title: 'BANK ZONE', page: 'p18', sub: 'Why customers buy from you',
      fields: [A('wants', 'What customer wants to buy'), A('rock', 'What we rock at'), A('comp', 'What competition rocks at'),
        A('death', 'Death zone'), A('war', 'War zone'), A('bank', 'Bank zone'),
        A('company', 'Company bank zone'), A('product', 'Product/service bank zone')] },
    branding: { title: 'BRANDING AND MESSAGING', page: 'p20', sub: 'Refer START',
      fields: [A('business', 'What business am I in? (refer START)'), A('notes', 'Notes')] }
  };

  const ENTRIES = {
    unpacking: { title: 'UNPACKING', page: 'p22-29', sub: 'What were some of your biggest takeaways?',
      fields: [X('event', 'Event'), D('date', 'Date'), A('takeaways', 'What were some of your biggest takeaways?'),
        { k: 'maia', label: 'M.A.I.A plan', type: 'rows', min: 3, cols: [{ k: 'what', label: 'What', type: 'text' },
          { k: 'by', label: 'By when', type: 'date' }, { k: 'done', label: 'Done', type: 'date' }] }] },
    mentoring: { title: 'MENTORING SESSIONS', page: 'p30-45', sub: 'Small group mentoring',
      fields: [D('date', 'Session date'), X('mentor', 'Mentor'), A('personal_wins', 'Personal wins'), A('empire_wins', 'Empire wins'),
        A('goals_set', 'Goals set'), A('focus', 'Focus'),
        { k: 'checklist', label: 'Goals checklist', type: 'rows', min: 3, cols: [{ k: 'goal', label: 'Goal', type: 'text' }, { k: 'done', label: 'Done', type: 'date' }] }] }
  };

  const ROLE = { title: 'ROLE SHEET', page: 'role definition standard',
    fields: [X('person', 'Team member'), X('role', 'Role'), X('reports_to', 'Reports to'), A('description', 'Role description'),
      { k: 'critical_factors', label: 'Critical factors (tasks they must do)', type: 'rows', min: 3, cols: [
        { k: 'factor', label: 'Factor', type: 'text' }, { k: 'cadence', label: 'Cadence', type: 'text' }] },
      { k: 'critical_numbers', label: 'Critical numbers (lead)', type: 'rows', min: 3, cols: [
        { k: 'number', label: 'Number', type: 'text' }, { k: 'target', label: 'Ideal', type: 'text' }, { k: 'actual', label: 'Last week', type: 'text' }] },
      { k: 'lag_kpis', label: 'Lag KPIs', type: 'rows', min: 2, cols: [
        { k: 'kpi', label: 'KPI', type: 'text' }, { k: 'target', label: 'Target', type: 'text' }, { k: 'actual', label: 'Actual', type: 'text' }] },
      D('week_of', 'Week of'), A('last_week', 'What have you achieved in the last week?')] };

  // handbook order. store/key is where the jsonb lives (existing tables, so saved answers stay put).
  const BOOK = [
    { id: 'p4', num: 'p4', title: 'ON-DEMAND LIBRARY CHECKLIST', sub: 'Inspect what you expect', store: 'page', key: 'library', special: 'library' },
    { id: 'p6', num: 'p6', title: 'LIFE BOARD', sub: 'Goals/vision', store: 'page', key: 'life_board', special: 'vision' },
    { id: 'p7', num: 'p7', title: 'LIFE BOARD', sub: 'Accomplishment/gratitude', store: 'page', key: 'life_board', special: 'gratitude' },
    { id: 'p11', num: 'p11', title: 'LIFE DNA', sub: 'Instability is…', store: 'page', key: 'life_dna', fields: DNA.p11 },
    { id: 'p12', num: 'p12', title: 'LIFE DNA', sub: 'Instability is not…', store: 'page', key: 'life_dna', fields: DNA.p12 },
    { id: 'p13', num: 'p13', title: 'RULES FOR STABILITY', sub: 'Only when / every time / any time', store: 'page', key: 'life_dna', fields: DNA.p13 },
    { id: 'p14', num: 'p14', title: 'RULES FOR INSTABILITY', sub: 'Only when / every time / any time', store: 'page', key: 'life_dna', fields: DNA.p14 },
    { id: 'p15', num: 'p15', title: 'WAYS TO GO FROM INSTABILITY TO STABILITY', store: 'page', key: 'life_dna', fields: DNA.p15 },
    { id: 'p16', num: 'p16', title: 'LIFE PILLAR', sub: 'One thing I can introduce to improve', store: 'page', key: 'pillars', special: 'pillars', half: 'first' },
    { id: 'p17', num: 'p17', title: 'LIFE PILLAR', sub: 'One thing I can introduce to improve', store: 'page', key: 'pillars', special: 'pillars', half: 'second' },
    { id: 'p18', num: 'p18', title: 'BANK ZONE', sub: 'Why customers buy from you', store: 'page', key: 'bank_zone', fields: PAGES.bank_zone.fields },
    { id: 'p20', num: 'p20', title: 'BRANDING AND MESSAGING', sub: 'What business am I in? (refer START)', store: 'page', key: 'branding', fields: PAGES.branding.fields },
    { id: 'p22', num: 'p22-29', title: 'UNPACKING', sub: 'What were some of your biggest takeaways?', store: 'entries', kind: 'unpacking' },
    { id: 'p30', num: 'p30-45', title: 'MENTORING SESSIONS', sub: 'Session date, personal wins, empire wins, goals set, focus', store: 'entries', kind: 'mentoring' },
    { id: 'p46', num: 'p46', title: 'SESSION FOCUS PLAN', sub: 'Per session · name, session date, 3 key goals', store: 'form', kind: 'session_focus_plan' },
    { id: 'p47', num: 'p47', title: 'REFLECTION', sub: 'Per session · stop, start, continue', store: 'form', kind: 'reflection' },
    { id: 'p48', num: 'p48', title: 'RETURN TO COACH 24 HOURS PRIOR', sub: 'Per session · 24 hours prior', store: 'form', kind: 'return_to_coach' }
  ];

  window.EPB_DEFS = { FORMS, PAGES, ENTRIES, ROLE, PILLARS, BOOK };
})();
