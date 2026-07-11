/**
 * Small validation helpers — every write endpoint sanitises its input here.
 */

function asString(value, { max = 500, required = false, name = 'field' } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  if (typeof value !== 'string') throw badRequest(`${name} must be a string`);
  const trimmed = value.trim();
  if (required && !trimmed) throw badRequest(`${name} is required`);
  if (trimmed.length > max) throw badRequest(`${name} must be at most ${max} characters`);
  return trimmed || null;
}

function asInt(value, { min = 0, max = 10000, required = false, name = 'field' } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  const n = Number(value);
  if (!Number.isInteger(n)) throw badRequest(`${name} must be an integer`);
  if (n < min || n > max) throw badRequest(`${name} must be between ${min} and ${max}`);
  return n;
}

function asChoice(value, choices, { required = false, name = 'field' } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  if (!choices.includes(value)) throw badRequest(`${name} must be one of: ${choices.join(', ')}`);
  return value;
}

function asDateTime(value, { required = false, name = 'date' } = {}) {
  const s = asString(value, { max: 40, required, name });
  if (s === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) || Number.isNaN(Date.parse(s))) {
    throw badRequest(`${name} must be an ISO date-time (e.g. 2024-01-25T21:00)`);
  }
  return s;
}

function asUrl(value, { required = false, name = 'url' } = {}) {
  const s = asString(value, { max: 500, required, name });
  if (s === null) return null;
  if (!/^(https:\/\/|\/)/.test(s)) throw badRequest(`${name} must be https:// or a site-relative /path`);
  return s;
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

module.exports = { asString, asInt, asChoice, asDateTime, asUrl, badRequest };
