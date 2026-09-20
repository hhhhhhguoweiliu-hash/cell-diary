const { cli } = require('./deploy-community')
const namespace = 'cloud1-d7gshvnkrf026e713', name = 'reminder-every-5-min', cron = '0 */5 * * * * *'
function read() {
  const result = cli(['api', 'scf', 'ListTriggers', '--body', JSON.stringify({ FunctionName: 'reminderService', Namespace: namespace })])
  const triggers = (result.Response || result).Triggers
  if (!Array.isArray(triggers)) throw new Error('TRIGGER_READBACK_INVALID')
  return triggers
}
function triggerCron(value) {
  try { const parsed = JSON.parse(value); return parsed && parsed.cron || value } catch (_) { return value }
}
function main() {
  let triggers = read()
  if (!triggers.length && process.argv.includes('--enable')) {
    // Starts delivery of users' already-authorized due reminders. Never invoke sendDue as a test.
    cli(['fn', 'trigger', 'create', 'reminderService', '--trigger-name', name, '--cron', cron])
    triggers = read()
  }
  if (!triggers.length) { console.log('Reminder timer: MISSING (no messages sent)'); process.exitCode = 2; return }
  const timer = triggers.find(item => item.TriggerName === name)
  if (!timer || timer.Type !== 'timer' || triggerCron(timer.TriggerDesc) !== cron || timer.Enable !== 1) throw new Error('TRIGGER_REVIEW_REQUIRED')
  console.log('Reminder timer: PASS')
}
if (require.main === module) main()
module.exports = { triggerCron }
