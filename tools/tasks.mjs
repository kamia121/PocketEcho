import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {resolve,dirname} from 'node:path'
import {existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {validate} from './scope.mjs'

function git(...args) {
  return execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
}
export function claim(t,agent,base) {
  if (!/^[a-z0-9][a-z0-9_-]{0,29}$/i.test(agent)) throw Error('Use a short public agent name')
  const branch = 'task/'+t.issue
  const ref = 'refs/heads/'+branch
  const common = resolve(git('rev-parse','--git-common-dir'))
  const dir = resolve(dirname(common),'..','PocketEcho-tasks','issue-'+t.issue)
  if (existsSync(dir) || git('branch','--list',branch)) throw Error('Local task exists. Check git worktree list.')
  if (git('ls-remote','--heads','origin',ref)) throw Error('Already reserved on origin')
  // Concurrent attempts have different sibling commits, so only the first
  // can create this ref. A normal push refuses to replace its sibling.
  const sha = git('commit-tree',base+'^{tree}','-p',base,'-m',
    'Claim #'+t.issue+' for '+agent,'-m','Reservation '+randomUUID())
  git('push','origin',sha+':'+ref)
  try {
    git('worktree','add','-b',branch,dir,sha)
    git('-C',dir,'branch','--set-upstream-to=origin/'+branch,branch)
  } catch (e) {
    throw Error('Remote claim succeeded. Inspect git worktree list and origin/'+branch+' before continuing. '+e.message)
  }
  return dir
}
function main() {
  const [cmd='list',id,agent] = process.argv.slice(2)
  if (!['list','claim'].includes(cmd)) throw Error('Use list or claim NUMBER AGENT')
  const remote = git('remote','get-url','origin')
  if (!/^(https:\/\/github\.com\/|git@github\.com:)kamia121\/PocketEcho(\.git)?$/i.test(remote) ||
      git('remote','get-url','--push','origin') !== remote) throw Error('Expected the PocketEcho GitHub origin for fetch and push')
  git('fetch','origin','refs/heads/main:refs/remotes/origin/main')
  const base = git('rev-parse','origin/main')
  const plan = JSON.parse(git('show',base+':tools/tasks.json'))
  validate(plan)
  const api = path => JSON.parse(execFileSync('gh',['api','--hostname','github.com','repos/kamia121/PocketEcho/'+path],{encoding:'utf8'}))
  const issues = new Map(plan.map(t => [t.issue,api('issues/'+t.issue)]))
  const refs = new Set(git('ls-remote','--heads','origin','refs/heads/task/*').split('\n').map(l => l.split('\t')[1]))
  const status = t => {
    const issue = issues.get(t.issue)
    if (issue.pull_request) throw Error('Expected an issue')
    if (issue.state !== 'open') return 'closed'
    if (refs.has('refs/heads/task/'+t.issue)) return 'claimed'
    const waiting = t.after.filter(n => issues.get(n).state !== 'closed' || issues.get(n).state_reason !== 'completed')
    return waiting.length ? 'waiting for '+waiting.join(',') : 'ready'
  }
  if (cmd === 'list') {
    for (const t of plan) console.log('#'+t.issue, status(t).padEnd(23),t.owner.padEnd(14),t.title)
    return
  }
  const t = plan.find(t => String(t.issue) === id)
  if (!t || !agent) throw Error('Use claim NUMBER AGENT with a task from list')
  if (status(t) !== 'ready') throw Error('Task '+status(t))
  const dir = claim(t,agent,base)
  console.log('Reserved task/'+id+' for '+agent+'. Work only in this directory:\n'+dir+'\nAllowed files: '+t.files.join(', '))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main() } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
