import { resolveRoute } from '../utils/resolveRoute.js'

const MAX_REDIRECTS = 2

/**
 * Framework-free controller that keeps app state in sync with the URL.
 * App.vue injects the browser, Vue and state dependencies; tests inject fakes.
 *
 * @param {object} deps
 * @param {Function} [deps.resolve] resolveRoute-compatible resolver
 * @param {() => {pathname: string, search: string, hash: string}} deps.getLocation
 * @param {(url: string) => void} deps.replaceState
 * @param {() => object|null} deps.getData parsed web.json, or null while loading or after a failed load
 * @param {(result: object) => void} deps.apply sets app state for ok / notFound / pending results
 * @param {(fn: Function) => void} deps.nextTick
 * @param {() => string} [deps.getPage] the app's current page
 * @param {(msg: string) => void} [deps.onError]
 */
export function createRouteSync({
  resolve = resolveRoute,
  getLocation,
  replaceState,
  getData,
  apply,
  nextTick,
  getPage = () => '',
  onError = () => {},
}) {
  let syncing = false
  let syncId = 0
  let pendingResync = false

  function finish(result) {
    pendingResync = result.type === 'pending'
    apply(result)
    const id = ++syncId
    // Let watchers triggered by apply() run before pushes are allowed again.
    nextTick(() => {
      if (id === syncId) syncing = false
    })
    return result
  }

  function sync(depth = 0) {
    syncing = true
    const { pathname, search, hash } = getLocation()
    const result = resolve(pathname, search, getData())
    if (result.type !== 'redirect') return finish(result)

    if (depth >= MAX_REDIRECTS) {
      onError(`Too many redirects resolving ${pathname}`)
      return finish({ type: 'notFound', path: pathname })
    }
    replaceState(result.to + (result.keepSearch ? search : '') + hash)
    return sync(depth + 1)
  }

  function onDataReady() {
    if (pendingResync) sync()
  }

  function canPushURL() {
    return !syncing && getPage() !== 'notFound'
  }

  return {
    sync,
    onDataReady,
    canPushURL,
    isSyncing: () => syncing,
  }
}
