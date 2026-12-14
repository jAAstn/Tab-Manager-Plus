// Keeps this fork on the newest Tab Manager Plus release, with its own changes.
//
//   npm run update            check, update when there is one, then build
//   npm run update:check      only say what is on offer, change nothing
//   node scripts/update.mjs --build   only build what is checked out
//   node scripts/update.mjs --abort   undo an update that stopped on a conflict
//   node scripts/update.mjs --force   update even from a branch this script would refuse
//   node scripts/update.mjs --remote <name>   the upstream remote (default: upstream, else origin)
//
// How the personal changes survive: they are ordinary commits of this branch,
// and the branch sits on a release tag. `git describe --tags --abbrev=0` names
// that tag (the base). An update fetches the tags of the upstream repository and
// runs
//
//   git rebase --onto <new tag> <base>
//
// so every personal commit is replayed on the new release; nothing is copied by
// hand and no patch file has to be kept up to date. A commit that no longer
// applies stops the rebase and is left for a person: the script names the files
// to fix, and `npm run update -- --build` builds once the rebase is finished.
// `--abort` puts everything back as it was before the update.
//
// Only a branch that carries commits of its own is updated (see branchProblem):
// checked out on master, or on a tag, the script stops and says why. The build at
// the end is `npm run build`: Chrome and Brave into build/chrome and build/brave,
// with the version question a terminal gets (Enter keeps the new release's
// version). After it, reload the extension in brave://extensions.

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

// `allowFailure` returns git's exit code instead of throwing, for the commands
// that ask a question ("is that tag there?").
function git(args, { allowFailure = false, quiet = false } = {}) {
	const result = spawnSync('git', args, { encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit' })
	if (result.error) throw result.error
	if (result.status !== 0 && !allowFailure) {
		const said = (result.stderr || result.stdout || '').trim()
		throw new Error(`git ${args.join(' ')} failed${said ? ':\n' + said : ''}`)
	}
	return result
}

/** What git printed, as one string without the trailing newlines. */
const said = (result) => String(result.stdout || '').trim()

function die(message) {
	console.error(message)
	process.exit(1)
}

const argv = process.argv.slice(2)
const flags = new Set(argv)
const checkOnly = flags.has('--check')
const buildOnly = flags.has('--build')
const abort = flags.has('--abort')
const force = flags.has('--force')

/** The value of `--remote <name>`, else the first of the two usual names that exists. */
function pickedRemote() {
	const at = argv.findIndex((arg) => arg === '--remote' || arg.startsWith('--remote='))
	if (at >= 0) {
		const arg = argv[at]
		const value = arg === '--remote' ? argv[at + 1] : arg.slice('--remote='.length)
		if (value) return value
		die('--remote needs a name, like --remote upstream')
	}
	const remotes = said(git(['remote'], { quiet: true })).split('\n')
	if (remotes.includes('upstream')) return 'upstream'
	if (remotes.includes('origin')) return 'origin'
	die('this repository has no remote called upstream or origin, so there is nothing to check')
}

/** True while a rebase stopped on a conflict. */
function rebaseInProgress() {
	for (const name of ['rebase-merge', 'rebase-apply']) {
		const path = said(git(['rev-parse', '--git-path', name], { quiet: true, allowFailure: true }))
		if (path && existsSync(path)) return true
	}
	return false
}

/** The release tag this branch sits on: the base its personal commits are replayed onto. */
function baseTag() {
	const tag = said(git(['describe', '--tags', '--abbrev=0', 'HEAD'], { quiet: true, allowFailure: true }))
	if (!/^v?\d+\.\d+\.\d+$/.test(tag)) die(`HEAD does not sit on a release tag (git describe says "${tag || 'nothing'}"), so an update cannot tell which commits are yours`)
	return tag
}

/** The three numbers of a version tag, for comparing. */
const numbers = (tag) => tag.replace(/^v/, '').split('.').map(Number)

/** -1, 0 or 1: whether `a` is older than, the same as or newer than `b`. */
function compare(a, b) {
	const [x, y] = [numbers(a), numbers(b)]
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
	return 0
}

/** Every release tag the remote has, newest last. */
function remoteTags(remote) {
	const result = spawnSync('git', ['ls-remote', '--tags', remote], { encoding: 'utf8' })
	if (result.status !== 0) die(`cannot reach ${remote}:\n${String(result.stderr || '').trim()}`)
	const tags = new Set()
	for (const line of String(result.stdout).split('\n')) {
		const ref = line.split('\t')[1] || ''
		const match = ref.match(/^refs\/tags\/(v?\d+\.\d+\.\d+)$/)
		if (match) tags.add(match[1])
	}
	return [...tags].sort(compare)
}

/** Runs a command a person can watch: npm, with its own output. */
function run(command, args) {
	// npm is npm.cmd on Windows, so the line goes through the shell; the words
	// are this file's own and hold no spaces or quotes that would need escaping
	const result = spawnSync([command, ...args].join(' '), { stdio: 'inherit', shell: true })
	if (result.error) throw result.error
	if (result.status !== 0) process.exit(result.status ?? 1)
}

function build() {
	console.log('\nBuilding Chrome and Brave…')
	run('npm', ['run', 'build'])
	console.log('\nDone. Reload Tab Manager Plus in brave://extensions (or chrome://extensions).')
}

/** What to do about a rebase that stopped, in both places that have to say it. */
function rebaseSteps() {
	return [
		'  1. Fix the files git lists with `git status` (run `git diff` to see the conflict).',
		'  2. git add <the fixed files> && git rebase --continue',
		'  3. npm run update -- --build',
		'',
		'To put everything back as it was: npm run update -- --abort',
	].join('\n')
}

/**
 * Why this branch is not the fork's own line of commits, or "" when it is.
 * Checked before the rebase: on master, or on a tag, `git describe` names the
 * same base and the replay would take the original project's commits for
 * personal ones.
 */
function branchProblem(remote, base) {
	const branch = said(git(['rev-parse', '--abbrev-ref', 'HEAD'], { quiet: true }))
	if (branch === 'HEAD') return 'HEAD is detached (a tag or a commit is checked out, not a branch). Switch to your branch first: git switch brave-7.1.0'
	if (branch === 'master' || branch === 'main') {
		return `"${branch}" is the original project's line, not this fork's branch. Its commits after ${base} are the upstream ones, and the rebase would replay them as if they were yours. Switch to your branch first, or add --force if you really mean it.`
	}
	// how many commits this branch has after the tag, and how many of them are
	// the original project's rather than personal work: a merge of the upstream
	// line brings those in, and a rebase would replay them as personal changes
	const mine = Number(said(git(['rev-list', '--count', `${base}..HEAD`], { quiet: true })))
	if (mine === 0) return `there is no commit of your own after ${base}, so an update would replace this branch with the plain release`
	for (const name of ['master', 'main']) {
		const ref = `${remote}/${name}`
		if (git(['rev-parse', '--verify', '--quiet', ref], { quiet: true, allowFailure: true }).status !== 0) continue
		const own = Number(said(git(['rev-list', '--count', `${base}..HEAD`, '--not', ref], { quiet: true })))
		if (own < mine) {
			return `"${branch}" holds ${mine - own} commit(s) of the original project after ${base} (they are in ${ref}), so it is not a line of personal changes. Rebase it onto ${base} without that merge first, or add --force if you really mean it.`
		}
	}
	return ''
}

if (abort) {
	if (!rebaseInProgress()) die('no update is in progress, so there is nothing to abort')
	git(['rebase', '--abort'])
	console.log('the update is undone; the branch is as it was before')
	process.exit(0)
}

if (!rebaseInProgress() && buildOnly) {
	build()
	process.exit(0)
}

if (rebaseInProgress()) {
	die(['An update stopped on a conflict and is still open.', '', rebaseSteps()].join('\n'))
}

const remote = pickedRemote()
const base = baseTag()

console.log(`Your version: ${base.replace(/^v/, '')}`)

// the tags the remote has now, and the ones that are new to this repository
const available = remoteTags(remote)
if (available.length === 0) die(`${remote} has no release tags`)
const newest = available[available.length - 1]
const relation = compare(base, newest)

if (relation >= 0) {
	console.log(`Newest release: ${newest.replace(/^v/, '')} — nothing newer is available.`)
	if (checkOnly) process.exit(0)
	console.log('\nTo rebuild your version anyway: npm run update -- --build')
	process.exit(0)
}

console.log(`Newest release: ${newest.replace(/^v/, '')} — newer than yours.`)
if (checkOnly) {
	console.log('\nRun `npm run update` to fetch it, put your changes on top of it and build.')
	process.exit(0)
}

console.log(`\nFetching ${remote}…`)
// tags, and the branches the check below needs; a tag that moved is no reason
// to leave the update half done, so the fetch may overwrite one
git(['fetch', '--tags', '--force', remote], { quiet: false })
if (git(['rev-parse', '--verify', '--quiet', `refs/tags/${newest}`], { quiet: true, allowFailure: true }).status !== 0) {
	die(`the tag ${newest} did not arrive with the fetch. Check the remote and try again.`)
}

if (!force) {
	const problem = branchProblem(remote, base)
	if (problem) die(`${problem}\n\nNothing was changed.`)
}

// A build writes into build/ only, but a rebase needs the tree as committed:
// an uncommitted change would be carried through it and could end up in a commit.
if (said(git(['status', '--porcelain'], { quiet: true }))) {
	die('There are uncommitted changes. Commit or stash them first (`git stash`), then run this again.')
}

// The packages can differ between two releases; when they do, the installed
// ones are the old release's and npm ci makes them the new release's.
const lockChanged = git(['diff', '--name-only', base, newest, '--', 'package-lock.json'], { quiet: true }).stdout.trim() !== ''

console.log(`\nPutting your changes on ${newest.replace(/^v/, '')}…`)
const rebase = spawnSync('git', ['rebase', '--onto', newest, base], { stdio: 'inherit' })
if (rebase.error) throw rebase.error
if (rebase.status !== 0) {
	die(`\nThe rebase stopped: one of your commits does not apply to ${newest.replace(/^v/, '')} as it is.\n\n${rebaseSteps()}`)
}

if (lockChanged) {
	console.log('\nThe packages changed in this release, installing them…')
	run('npm', ['ci'])
}

build()
