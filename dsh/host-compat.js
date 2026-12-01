// Harness 0.2.2 changed two host APIs this workbench relies on. Each helper
// accepts both shapes so one package keeps working across Desktop releases.

// Harness 0.2.2-rc.5 removed AgentRegistry.roots(). A delegated child Agent
// carries a positive delegation depth in its Session header or runtime options.
export function isRootAgent(agents, agent) {
  if (typeof agents.roots === 'function') return agents.roots().includes(agent)
  if (!agent?.session || agents.get(agent.session.id) !== agent) return false
  return Math.max(agent.session.header?.delegationDepth ?? 0, agent.options?.subagentDepth ?? 0) === 0
}

export function rootAgents(agents) {
  if (typeof agents.roots === 'function') return agents.roots()
  return agents.list().filter((agent) => isRootAgent(agents, agent))
}

// Harness 0.2.2-rc.1 replaced per-Session reminders with Host-wide tasks that
// name their target Session, and deletes them through edit().
const hostWideTasks = (schedule) => typeof schedule.edit === 'function'

export const taskSessionId = (task) => task.target?.sessionId ?? task.sessionId

export function createDailyTask(schedule, sessionId, { title, prompt, daily }, signal) {
  if (hostWideTasks(schedule)) {
    return schedule.create({ title, prompt, timing: { kind: 'daily', daily }, target: { kind: 'session', sessionId } }, undefined, signal)
  }
  return schedule.create(sessionId, { title, prompt, daily }, signal)
}

export function deleteTask(schedule, task, signal) {
  if (hostWideTasks(schedule)) return schedule.edit({ id: task.id, action: 'delete' }, undefined, signal)
  return schedule.delete({ sessionId: task.sessionId, id: task.id }, signal)
}
