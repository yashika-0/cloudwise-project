// ---------------------------------------------------------------
// CloudWise - the ONE config file.
// Every system parameter and every price from the ABES Cloud rate
// card lives here. Change a value here and the whole app follows.
// ---------------------------------------------------------------

export const ROLL_NO = '2500321540226'
export const PROBLEM = 2

// System parameters (problem statement, page 1)
export const SYSTEM = {
  targetUtilisation: 0.7, // each instance is planned to run at 70% of its capacity
  minInstances: 1, // never fewer than this, at every hour
  scaleUpDelayHours: 1, // a new instance serves traffic only from the next hour
  hoursPerMonth: 720, // 30-day month
  daysPerMonth: 30,
  hoursPerDay: 24,
}

// ABES Cloud rate card (fictional provider)
export const RATES = {
  iaasSizes: [
    { key: 'small', name: 'Small (2 vCPU, 4 GB)', pricePerHour: 4, capacity: 100 },
    { key: 'medium', name: 'Medium (4 vCPU, 8 GB)', pricePerHour: 8, capacity: 200 },
    { key: 'large', name: 'Large (8 vCPU, 16 GB)', pricePerHour: 16, capacity: 400 },
  ],
  reservedDiscount: 0.4, // 40% off, billed for all 720 hours
  paas: { pricePerHour: 6, capacity: 150 },
  saasPerUserPerMonth: 150,
  onPrem: { upfront: 240000, months: 36, upkeepPerMonth: 3000, capacity: 400 },
  storagePerGbMonth: 2,
  transferPerGb: 5,
}

// Input limits used by validation (keeps the API safe from absurd values)
export const LIMITS = {
  maxUsers: 1_000_000,
  maxRps: 1_000_000,
  maxStorageGb: 1_000_000,
  maxDataOutGb: 1_000_000,
  maxNameLength: 80,
}
