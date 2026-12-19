import { LIMITS, SYSTEM } from './config.js'
import { TEMPLATES } from './templates.js'

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)

// Check a workload and return { ok, errors, workload }.
// Accepts either `traffic` (24 numbers) or `template` ("erp" | "food").
// If both are sent, `traffic` wins. Booleans default to false when omitted.
export function validateWorkload(input) {
  const errors = []
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['Request body must be a JSON object.'] }
  }

  const { users, traffic, template, storageGb, dataOutGb, osControl = false, campusData = false } = input

  if (!Number.isInteger(users) || users < 1 || users > LIMITS.maxUsers) {
    errors.push(`users must be a whole number between 1 and ${LIMITS.maxUsers}.`)
  }

  let curve = traffic
  if (curve === undefined || curve === null) {
    if (template !== undefined && template !== null) {
      if (!Object.hasOwn(TEMPLATES, template)) {
        errors.push(`template must be one of: ${Object.keys(TEMPLATES).join(', ')}.`)
      } else {
        curve = TEMPLATES[template].traffic
      }
    } else {
      errors.push('Provide traffic (24 numbers) or a template.')
    }
  }
  if (curve !== undefined && curve !== null) {
    if (!Array.isArray(curve) || curve.length !== SYSTEM.hoursPerDay) {
      errors.push(`traffic must be an array of exactly ${SYSTEM.hoursPerDay} numbers (requests per second).`)
    } else if (!curve.every((v) => isNum(v) && v >= 0 && v <= LIMITS.maxRps)) {
      errors.push(`every traffic value must be a number between 0 and ${LIMITS.maxRps}.`)
    }
  }

  if (!isNum(storageGb) || storageGb < 0 || storageGb > LIMITS.maxStorageGb) {
    errors.push(`storageGb must be a number between 0 and ${LIMITS.maxStorageGb}.`)
  }
  if (!isNum(dataOutGb) || dataOutGb < 0 || dataOutGb > LIMITS.maxDataOutGb) {
    errors.push(`dataOutGb must be a number between 0 and ${LIMITS.maxDataOutGb}.`)
  }
  if (typeof osControl !== 'boolean') errors.push('osControl must be true or false.')
  if (typeof campusData !== 'boolean') errors.push('campusData must be true or false.')

  if (errors.length > 0) return { ok: false, errors }

  return {
    ok: true,
    errors: [],
    workload: { users, traffic: [...curve], storageGb, dataOutGb, osControl, campusData },
  }
}
