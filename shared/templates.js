// 24 hourly traffic values (requests per second), hour 0 = midnight.

export const TEMPLATES = {
  erp: {
    label: 'College ERP',
    description: 'Quiet nights, busy working hours (9 AM to 5 PM) with a lunch dip.',
    traffic: [5, 3, 2, 2, 2, 5, 20, 60, 140, 210, 240, 230, 170, 200, 230, 220, 150, 80, 40, 25, 15, 10, 8, 6],
  },
  food: {
    label: 'Food delivery',
    description: 'Two sharp peaks: lunch (about 12 to 1 PM) and dinner (about 7 to 9 PM).',
    traffic: [10, 5, 3, 2, 2, 3, 8, 20, 40, 70, 120, 260, 310, 180, 90, 80, 110, 200, 330, 380, 300, 160, 70, 30],
  },
}
