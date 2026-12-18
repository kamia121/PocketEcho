import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, mkdtempSync, rmSync, existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync, execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {check,validate} from './scope.mjs'

const plan = JSON.parse(readFileSync(new URL('tasks.json',import.meta.url)))
test('independent tasks never share paths',()=>{
  validate(plan)
  const a = plan[0], b = {...a,issue:99999}
  assert.throws(()=>validate([a,b]),/Concurrent/)
  validate([a,{...b,after:[a.issue]}])
  assert.throws(()=>validate([a,{...b,after:[b.issue]}]))
})
test('PR scope and restricted extensions',()=>{
  const a = plan[0], branch = 'task/'+a.issue
  check(plan,branch,a.files)
  assert.throws(()=>check(plan,branch,[...a.files,'build.mjs']))
  assert.throws(()=>check(plan,'task/99999',a.files))
  assert.throws(()=>check(plan,'integration/test',['clip.DCM']))
  assert.throws(()=>check(plan,'integration/test',['public/weights.bin']))
})
test('two independent clones racing for one issue yield exactly one worktree',async()=>{
  const root = mkdtempSync(join(tmpdir(),'pocket-echo-'))
  const env = {...process.env,GIT_AUTHOR_NAME:'Test',GIT_COMMITTER_NAME:'Test',
    GIT_AUTHOR_EMAIL:'test@example.org',GIT_COMMITTER_EMAIL:'test@example.org'}
  const git = (cwd,...args) => execFileSync('git',args,{cwd,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  try {
    git(root,'init','--bare','-b','main','remote')
    git(root,'clone','remote','one')
    const one = join(root,'one'), two = join(root,'two')
    git(one,'commit','--allow-empty','-m','base')
    git(one,'push','origin','main')
    git(root,'clone','remote','two')
    const base = git(one,'rev-parse','main')
    const attempt = (cwd,issue) => promisify(execFile)(process.execPath,['--input-type=module','-e',
      'import {claim} from '+JSON.stringify(new URL('tasks.mjs',import.meta.url))+'; console.log(claim({issue:'+issue+'},"agent","'+base+'"))'],{cwd,env})
    const results = await Promise.allSettled([attempt(one,1),attempt(two,1)])
    assert.equal(results.filter(r => r.status === 'fulfilled').length,1)
    const dir = results.find(r=>r.status==='fulfilled').value.stdout.trim()
    assert.ok(existsSync(dir))
    assert.equal(git(dir,'rev-parse','HEAD'),git(root,'--git-dir=remote','rev-parse','task/1'))
    const other = (await attempt(one,2)).stdout.trim()
    assert.notEqual(dir,other)
    assert.equal(git(other,'branch','--show-current'),'task/2')
    for (const cwd of [one,two]) assert.equal(git(cwd,'branch','--show-current'),'main')
    assert.equal(git(root,'--git-dir=remote','rev-parse','main'),base)
  } finally { rmSync(root,{recursive:true,force:true}) }
})
