import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
const git = (...args) => execFileSync('git', args, {encoding:'utf8'})
export function validate(plan) {
  const ids = new Set()
  for (const t of plan) {
    if (!Number.isSafeInteger(t.issue) || t.issue < 1 || ids.has(t.issue) ||
        !t.owner || !t.title || !t.files.length || new Set(t.files).size !== t.files.length ||
        !t.after.every(n => ids.has(n))) throw Error('Invalid or unordered task '+t.issue)
    ids.add(t.issue)
  }
  const prior = new Map()
  const fileOwners = new Map()
  for (const t of plan) {
    const blockedBy = new Set(t.after.flatMap(id => [id, ...prior.get(id)]))
    prior.set(t.issue, blockedBy)
    for (const path of t.files) {
      if (!/^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/i.test(path) || path.split('/').some(p => ['.','..'].includes(p))) throw Error('Invalid path '+path)
      if (fileOwners.has(path) && !blockedBy.has(fileOwners.get(path))) throw Error('Concurrent ownership of '+path)
      fileOwners.set(path, t.issue)
    }
  }
}
export function check(plan, branch, paths) {
  validate(plan)
  if (paths.some(p => /\.(dcm|dicom|mov|mp4|avi|webm|raw|gray|pt|pth|onnx|np[yz]|safetensors|bin|zip)$|(^|\/)\.env|(^|\/)dist\//i.test(p)))
    throw Error('Remove private, generated or model files before review')
  // Maintainer PRs handle the task map, releases and build infrastructure.
  if (/^integration\/[a-z0-9-]+$/.test(branch)) return
  const task = plan.find(t => branch === 'task/'+t.issue)
  if (!task) throw Error('Use the task helper or a maintainer integration branch')
  const extra = paths.filter(p => !task.files.includes(p))
  if (extra.length) throw Error('Outside task scope: '+JSON.stringify(extra))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {BASE_SHA:base, HEAD_SHA:head, GITHUB_HEAD_REF:branch} = process.env
  if (![base,head].every(s => /^[0-9a-f]{40}$/.test(s))) throw Error('Missing PR commits')
  const plan = JSON.parse(git('show',base+':tools/tasks.json'))
  const paths = git('diff','--no-renames','--name-only','-z',base+'...'+head).split('\0').filter(Boolean)
  check(plan,branch,paths)
}
