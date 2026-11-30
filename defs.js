// field definitions, labelled like the Empire Circle student handbook pages.
(function () {
  const A = (k, label, hint) => ({ k, label, type: 'area', hint });
  const X = (k, label, hint) => ({ k, label, type: 'text', hint });
  const D = (k, label) => ({ k, label, type: 'date' });
  const goal = n => ({ group: 'GOAL ' + n, fields: [
    X('g' + n + '_goal', 'Key goal ' + n), A('g' + n + '_outcome', 'Outcome'),
    { k: 'g' + n + '_priority', label: 'Priority', type: 'select', options: ['', '1', '2', '3'] },
    { k: 'g' + n + '_actions', label: 'Actions', type: 'rows', min: 3, cols: [
      { k: 'action', label: 'Action', type: 'text' }, { k: 'fortnight', label: 'Fortnight date', type: 'date' },
      { k: 'result', label: 'Result / reward', type: 'text' }] }] });

  const FORMS = {
    return_to_coach: { title: 'RETURN TO COACH 24 HOURS PRIOR', page: 'p48', short: 'Return to coach', when: 'send to MarieCris 24h before the session',
      fields: [D('todays_date', "Today's date"),
        A('grateful', 'What I am most grateful for'), A('worked', 'What worked (since we last spoke)?'),
        A('didnt', "What didn't work?"), A('focus', 'Focus'),
        A('personal_wins', 'Personal wins'), X('personal_reward', 'Reward (personal)'),
        A('empire_wins', 'Empire wins'), X('empire_reward', 'Reward (empire)'),
        A('discuss', 'What else would you like to discuss?')] },
    session_focus_plan: { title: 'SESSION FOCUS PLAN', page: 'p46', short: 'Session focus plan', when: 'fill in during / right after the call',
      groups: [goal(1), goal(2), goal(3)] },
    reflection: { title: 'STOP · START · CONTINUE', page: 'p47', short: 'Reflection', when: 'after each call, PDF to MarieCris',
      fields: [A('stop', 'Stop'), A('start', 'Start'), A('continue', 'Continue'), A('learning', 'New experiences & learning'),
        A('connect', 'Connect & re-connect'), A('rewards', 'Rewards'), A('dates', 'Dates to remember')] }
  };

  const PILLARS = [['wealth', 'Wealth'], ['empire', 'Empire'], ['obligation', 'Obligation'], ['love', 'Love'],
    ['wellness', 'Wellness'], ['fun', 'Fun'], ['endeavour', 'Endeavour'], ['community', 'Community & Family']];

  const LIB = ['Introduction videos (incl. 90-Day Rotation)', 'Day by Design', 'Life DNA', 'Life Pillars', 'Deal Mastery', 'Tribe Mastery',
    'Sales Mastery', 'Leadership Mastery', 'Empire Mastery', 'Start', 'Build', 'Grow', 'Scale'];
  const LIVE = ['Empire Mastery (live)', 'Deal Mastery (live)'];

  const PAGES = {
    library: { title: 'ON-DEMAND LIBRARY CHECKLIST', page: 'p4', sub: 'Inspect what you expect',
      fields: [...LIB, ...LIVE].map((t, i) => ({ k: 'lib' + i, label: t, type: 'date', check: true })) },
    life_board: { title: 'LIFE BOARD', page: 'p6-7', sub: 'Goals / vision, then accomplishment / gratitude',
      fields: [{ k: 'goals', label: 'Goals / vision (12 months)', type: 'rows', min: 3, cols: [
        { k: 'goal', label: 'Goal', type: 'text' }, { k: 'pillar', label: 'Pillar', type: 'select', options: [''].concat(PILLARS.map(p => p[1])) },
        { k: 'by', label: 'By when', type: 'date' }, { k: 'achieved', label: 'Achieved (moves to accomplishment)', type: 'date' },
        { k: 'gratitude', label: 'Gratitude', type: 'text' }] }] },
    life_dna: { title: 'LIFE DNA', page: 'p11-15', sub: 'Stability / instability',
      groups: [
        { group: 'p11-12', fields: [A('inst_is', 'Instability is…'), A('inst_not', 'Instability is not…')] },
        { group: 'p13 RULES FOR STABILITY', fields: [A('st_only', 'Only when…'), A('st_every', 'Every time…'), A('st_any', 'Any time…')] },
        { group: 'p14 RULES FOR INSTABILITY', fields: [A('in_only', 'Only when…'), A('in_every', 'Every time…'), A('in_any', 'Any time…')] },
        { group: 'p15 WAYS TO GO FROM INSTABILITY TO STABILITY', fields: [
          X('w1a', '1. Every time I (instability behaviour)…'), X('w1b', '…I will'),
          X('w2a', '2. Anytime I…'), X('w2b', '…I will'),
          X('w3a', '3. If I feel…'), X('w3b', '…I will'), A('notes', 'Notes')] }] },
    pillars: { title: 'LIFE PILLARS', page: 'p16-17', sub: 'One thing I can introduce to improve', special: 'pillars' },
    bank_zone: { title: 'BANK ZONE', page: 'p18', sub: 'Why customers buy from you',
      fields: [A('wants', 'What the customer wants to buy'), A('rock', 'What we rock at'), A('comp', 'What the competition rocks at'),
        A('death', 'Death zone'), A('war', 'War zone'), A('bank', 'Bank zone'),
        A('company', 'Company bank zone'), A('product', 'Product / service bank zone')] },
    branding: { title: 'BRANDING AND MESSAGING', page: 'p20', sub: 'Refer START',
      fields: [A('business', 'What business am I in?'), A('notes', 'Notes')] }
  };

  const ENTRIES = {
    unpacking: { title: 'UNPACKING', page: 'p22-29', sub: 'After each immersion / event',
      fields: [X('event', 'Event / immersion'), D('date', 'Date'), A('takeaways', 'What were some of your biggest takeaways?'),
        { k: 'maia', label: 'M.A.I.A plan', type: 'rows', min: 3, cols: [{ k: 'what', label: 'What', type: 'text' },
          { k: 'by', label: 'By when', type: 'date' }, { k: 'done', label: 'Done', type: 'date' }] }] },
    mentoring: { title: 'MENTORING SESSION', page: 'p30-45', sub: 'Small group mentoring (every 90 days)',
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

  window.EPB_DEFS = { FORMS, PAGES, ENTRIES, ROLE, PILLARS };
})();
