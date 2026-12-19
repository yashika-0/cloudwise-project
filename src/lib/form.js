import { TEMPLATES } from '../../shared/templates.js'

// Form state keeps every input as text so the user can type freely.
export const defaultForm = {
  users: '500',
  template: 'erp',
  traffic: TEMPLATES.erp.traffic.map(String),
  storageGb: '100',
  dataOutGb: '50',
  osControl: false,
  campusData: false,
}

// An empty box becomes NaN -> null in JSON -> the server answers with a clear error message.
const num = (text) => (String(text).trim() === '' ? NaN : Number(text))

// Convert the text inputs into the JSON the API expects.
export function formToWorkload(form) {
  return {
    users: num(form.users),
    traffic: form.traffic.map(num),
    storageGb: num(form.storageGb),
    dataOutGb: num(form.dataOutGb),
    osControl: form.osControl,
    campusData: form.campusData,
  }
}
