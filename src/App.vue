<template>
  <div class="min-h-screen bg-gray-50 text-gray-900">
    <!-- Header -->
    <header class="bg-violet-300 text-jesuspurple-500 shadow-md">
      <div class="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <a
          href="/"
          class="flex shrink-0 items-center gap-2 whitespace-nowrap text-xl font-bold hover:opacity-90"
          @click.prevent="navigateTo('home')"
        >
          <img
            src="../findjesus-favicon.svg"
            width="32"
            height="32"
            alt="FindJes.us logo"
          >
          <span class="hidden md:inline">FindJes.us</span>
        </a>
        <nav class="flex flex-nowrap items-center gap-2 sm:gap-4">
          <a
            href="/"
            class="text-sm hover:underline flex items-center gap-1 whitespace-nowrap"
            :class="currentPage === 'home' ? 'font-semibold underline' : ''"
            @click.prevent="navigateTo('home')"
          >
            <IconBook class="w-4 h-4" />
            <span class="hidden md:inline">Passages</span>
          </a>
          <a
            href="/themes"
            class="text-sm hover:underline flex items-center gap-1 whitespace-nowrap"
            :class="currentPage === 'themes' ? 'font-semibold underline' : ''"
            @click.prevent="navigateTo('themes')"
          >
            <IconStar class="w-4 h-4" />
            <span class="hidden md:inline">Top Themes</span>
          </a>
          <a
            href="/about"
            class="text-sm hover:underline flex items-center gap-1 whitespace-nowrap"
            :class="currentPage === 'about' ? 'font-semibold underline' : ''"
            @click.prevent="navigateTo('about')"
          >
            <IconInfoCircle class="w-4 h-4" />
            <span class="hidden md:inline">About</span>
          </a>
          <TranslateButton />
        </nav>
      </div>
    </header>

    <!-- Main content -->
    <main class="max-w-6xl mx-auto px-4 py-6">
      <!-- Pages that render without waiting for web.json -->
      <NotFound
        v-if="currentPage === 'notFound'"
        :path="notFoundPath"
        @go-home="navigateTo('home')"
      />
      <AboutPage v-else-if="currentPage === 'about'" />
      <ThemesPage
        v-else-if="currentPage === 'themes'"
        :topics="topicsData"
        :loading="loadingTopics"
        :error="topicsError"
        @select-topic="onSelectTopic"
      />

      <!-- Loading state: prerendered shell content (build-generated, escaped), else a spinner -->
      <template v-else-if="loading">
        <!-- eslint-disable vue/no-v-html -->
        <div
          v-if="shellHtml"
          v-html="shellHtml"
        />
        <!-- eslint-enable vue/no-v-html -->
        <div
          v-else
          class="flex items-center justify-center py-24 text-gray-500"
        >
          <IconLoader class="w-8 h-8 animate-spin mr-3" />
          Loading passages…
        </div>
      </template>

      <!-- Error state -->
      <div
        v-else-if="error"
        class="text-center py-24 text-red-600"
      >
        <IconAlertCircle class="w-8 h-8 mx-auto mb-2" />
        <p>{{ error }}</p>
      </div>

      <!-- Home page -->
      <template v-else>
        <div class="space-y-4">
          <div class="sticky top-0 z-10 bg-gray-50 space-y-4 py-2 -mx-4 px-4 shadow-sm">
            <h2 class="text-3xl font-bold text-jesuspurple-700 flex items-center gap-3">
              Biblical chapters of Jesus' words and works
            </h2>
            <SearchBar
              :model-value="searchQuery"
              @search="onSearch"
            />
            <FilterBar
              v-model:book="filterBook"
              v-model:chapter="filterChapter"
              v-model:verse="filterVerse"
              v-model:red-letter="redLetter"
              :books="books"
              :chapters="chapters"
              :verses="verses"
            />
            <p
              v-if="displayPassages.length > 0"
              class="text-xs text-gray-400"
            >
              {{ displayPassages.length }} passage{{ displayPassages.length !== 1 ? 's' : '' }} found
            </p>
          </div>
          <PassageList
            :passages="displayPassages"
            :red-letter="redLetter"
            @show-tips="showTips = true"
            @navigate-to-verse="onNavigateToVerse"
          />
          <BibleGatewayCard
            v-if="bibleGatewayRef"
            :passage-ref="bibleGatewayRef"
          />
        </div>
      </template>
    </main>

    <!-- Search Tips Modal -->
    <SearchTipsModal
      v-if="showTips"
      @close="showTips = false"
    />

    <!-- Footer -->
    <footer class="mt-12 border-t border-gray-200 py-6 text-center text-xs text-gray-400">
      Scripture from the
      <a
        href="https://worldenglish.bible"
        target="_blank"
        rel="noopener"
        class="underline hover:text-gray-600"
      >World English Bible</a>
      (Public Domain) ·
      <a
        href="https://github.com/findjes-us/findjes.us"
        target="_blank"
        rel="noopener"
        class="underline hover:text-gray-600"
      >Open Source on GitHub</a>
    </footer>
  </div>
</template>

<script setup>
import { ref, computed, watch, inject, onMounted, onUnmounted, nextTick } from 'vue'
import { IconBook, IconInfoCircle, IconLoader, IconAlertCircle, IconStar } from '@tabler/icons-vue'
import { usePassages } from './composables/usePassages.js'
import { parsePassageRange } from './utils/parsePassageRange.js'
import { bookToSlug } from './utils/bookToSlug.js'
import { bookPath, chapterPath, versePath } from './utils/routePaths.js'
import { createRouteSync } from './composables/useRouteSync.js'
import SearchBar from './components/SearchBar.vue'
import FilterBar from './components/FilterBar.vue'
import PassageList from './components/PassageList.vue'
import AboutPage from './components/AboutPage.vue'
import ThemesPage from './components/ThemesPage.vue'
import NotFound from './components/NotFound.vue'
import SearchTipsModal from './components/SearchTipsModal.vue'
import TranslateButton from './components/TranslateButton.vue'
import BibleGatewayCard from './components/BibleGatewayCard.vue'

const currentPage = ref('home')
const notFoundPath = ref('')
const showTips = ref(false)
const error = ref(null)
const redLetter = ref(false)
const selectedTopic = ref('')

const rawData = ref({})
const topicsData = ref([])
const topicsError = ref(null)

// On the server (SSG build) and on the client after hydration, the scripture
// data is provided via vite-ssg's initialState mechanism so no extra fetch is
// needed.  Fall back to null when running outside of the ViteSSG context (e.g.
// plain `vite dev`).
const initialWebData = inject('initialWebData', null)
const initialTopicsData = inject('initialTopicsData', null)
// Prerendered content belongs to the URL it was served for; drop it once the
// user navigates elsewhere so it never shows under a different URL.
const shellHtml = ref(inject('shellHtml', ''))
const shellPath = typeof window !== 'undefined' ? window.location.pathname : ''
function dropShellIfMoved() {
  if (shellHtml.value && window.location.pathname !== shellPath) shellHtml.value = ''
}
const loading = ref(!initialWebData)
const loadingTopics = ref(!initialTopicsData)
if (initialWebData) {
  rawData.value = initialWebData
}
if (initialTopicsData) {
  topicsData.value = initialTopicsData
}

const {
  searchQuery,
  filterBook,
  filterChapter,
  filterVerse,
  books,
  chapters,
  verses,
  filteredPassages,
  passageRange,
} = usePassages(rawData)

const selectedTopicData = computed(() => {
  if (!selectedTopic.value) return null
  return topicsData.value.find((topic) => topic.topic === selectedTopic.value) ?? null
})

const selectedTopicRefs = computed(() => {
  if (!selectedTopicData.value) return null
  return new Set(selectedTopicData.value.verses)
})

const displayPassages = computed(() => {
  if (!selectedTopicRefs.value) return filteredPassages.value
  return filteredPassages.value.filter((p) => selectedTopicRefs.value.has(`${p.book} ${p.chapter}:${p.verse}`))
})

// ── URL sync ────────────────────────────────────────────────────────────────

function clearState() {
  searchQuery.value = ''
  selectedTopic.value = ''
  filterBook.value = ''
  filterChapter.value = ''
  filterVerse.value = ''
}

function applyRoute(result) {
  clearState()
  if (result.type === 'notFound') {
    notFoundPath.value = result.path
    currentPage.value = 'notFound'
    return
  }
  // 'pending': a real reference while web.json is loading. The loading (or
  // error) branch renders until onDataReady() re-resolves the URL.
  if (result.type === 'pending') {
    currentPage.value = 'home'
    return
  }
  if (result.page === 'about' || result.page === 'themes') {
    currentPage.value = result.page
    return
  }
  currentPage.value = 'home'
  if (result.page === 'search') {
    searchQuery.value = result.q
  } else if (result.page === 'passage') {
    filterBook.value = result.book
    filterChapter.value = result.chapter
    filterVerse.value = result.verse
  }
}

const routeSync = createRouteSync({
  getLocation: () => window.location,
  replaceState: (url) => window.history.replaceState({}, '', url),
  // null (not the initial {}) while loading or after a failed load, so real
  // references stay pending instead of being redirected to '/'.
  getData: () => (loading.value || error.value ? null : rawData.value),
  apply: applyRoute,
  nextTick,
  getPage: () => currentPage.value,
  onError: (msg) => console.warn(msg),
})

function updateURL() {
  if (!routeSync.canPushURL()) return

  if (currentPage.value === 'about' || currentPage.value === 'themes') {
    window.history.pushState({}, '', `/${currentPage.value}`)
    dropShellIfMoved()
    return
  }

  if (filterBook.value && !searchQuery.value && !selectedTopic.value) {
    const slug = bookToSlug(filterBook.value)
    let path = bookPath(slug)
    if (filterChapter.value) {
      path = filterVerse.value
        ? versePath(slug, filterChapter.value, filterVerse.value)
        : chapterPath(slug, filterChapter.value)
    }
    window.history.pushState({}, '', path)
    dropShellIfMoved()
    return
  }

  const params = new URLSearchParams()
  if (searchQuery.value) params.set('q', searchQuery.value)
  const qs = params.toString()
  window.history.pushState({}, '', qs ? `/?${qs}` : '/')
  dropShellIfMoved()
}

// Sync filter-bar changes to URL immediately (they are instant UI selections).
watch([filterBook, filterChapter, filterVerse, selectedTopic], () => {
  const hasStructuredFilter = Boolean(filterBook.value || filterChapter.value || filterVerse.value)
  if (hasStructuredFilter && selectedTopic.value) {
    selectedTopic.value = ''
    return
  }
  updateURL()
})

// ── Document title ──────────────────────────────────────────────────────────

const DEFAULT_TITLE = 'FindJes.us – Words and Works of Jesus'

const pageTitle = computed(() => {
  if (currentPage.value === 'notFound') return 'Page not found – FindJes.us'
  if (currentPage.value === 'about') return DEFAULT_TITLE
  if (currentPage.value === 'themes') return 'Top Themes on FindJes.us'

  // Passage-range search (e.g. "Mark 1:15-2:3 on FindJes.us")
  if (passageRange.value) {
    const r = passageRange.value
    let ref = `${r.book} ${r.startChapter}`
    if (r.startVerseExplicit) ref += `:${r.startVerse}`
    if (r.endChapter !== null) {
      ref += `-${r.endChapter}`
      if (r.startVerseExplicit) ref += `:${r.endVerse}`
    }
    return `${ref} on FindJes.us`
  }

  // Keyword / phrase search
  if (searchQuery.value) {
    return `Matches for '${searchQuery.value}' on FindJes.us`
  }

  if (selectedTopicData.value) {
    return `Top theme '${selectedTopicData.value.topic}' on FindJes.us`
  }

  // Book / chapter / verse filter
  if (filterBook.value) {
    let ref = filterBook.value
    if (filterChapter.value) {
      ref += ` ${filterChapter.value}`
      if (filterVerse.value) ref += `:${filterVerse.value}`
    }
    return `${ref} on FindJes.us`
  }

  return DEFAULT_TITLE
})

watch(pageTitle, (title) => {
  if (typeof document !== 'undefined') document.title = title
}, { immediate: true })

// ── BibleGateway link ────────────────────────────────────────────────────────

// Build the passage reference string for BibleGateway links.
// Returns null when there is no specific verse/chapter/range to look up.
const bibleGatewayRef = computed(() => {
  if (passageRange.value) {
    const r = passageRange.value
    let ref = `${r.book} ${r.startChapter}`
    if (r.startVerseExplicit) ref += `:${r.startVerse}`
    if (r.endChapter !== null) {
      ref += `-${r.endChapter}`
      if (r.endVerseExplicit) ref += `:${r.endVerse}`
    }
    return ref
  }
  if (filterBook.value && filterChapter.value) {
    let ref = `${filterBook.value} ${filterChapter.value}`
    if (filterVerse.value) ref += `:${filterVerse.value}`
    return ref
  }
  return null
})

// ── Handlers ────────────────────────────────────────────────────────────────

function onSearch(query) {
  currentPage.value = 'home'
  const trimmed = query.trim()

  // If the query is an exact book name, navigate to the book path.
  const exactBook = books.value.find((b) => b.toLowerCase() === trimmed.toLowerCase())
  if (exactBook) {
    searchQuery.value = ''
    selectedTopic.value = ''
    filterBook.value = exactBook
    filterChapter.value = ''
    filterVerse.value = ''
    updateURL()
    return
  }

  // If the query is a specific chapter or verse reference (no range), navigate
  // to the path URL instead of using ?q=.
  // endChapter === null means the reference targets a single chapter or verse
  // rather than a range (e.g. "Matthew 5:12" vs "Matthew 5:12-6:3").
  const range = parsePassageRange(trimmed, books.value)
  if (range && range.endChapter === null) {
    searchQuery.value = ''
    selectedTopic.value = ''
    filterBook.value = range.book
    filterChapter.value = String(range.startChapter)
    // startVerseExplicit is true when the user explicitly typed a verse number
    // (e.g. "Matthew 5:12"); false for chapter-only references (e.g. "Matthew 5")
    // where filterVerse is left empty to show all verses in that chapter.
    filterVerse.value = range.startVerseExplicit ? String(range.startVerse) : ''
    updateURL()
    return
  }

  searchQuery.value = query
  selectedTopic.value = ''
  filterBook.value = ''
  filterChapter.value = ''
  filterVerse.value = ''
  updateURL()
}

function onNavigateToVerse({ book, chapter, verse }) {
  currentPage.value = 'home'
  searchQuery.value = ''
  selectedTopic.value = ''
  filterBook.value = book
  filterChapter.value = String(chapter)
  filterVerse.value = String(verse)
  updateURL()
}

function onSelectTopic(topic) {
  currentPage.value = 'home'
  searchQuery.value = topic
  selectedTopic.value = ''
  filterBook.value = ''
  filterChapter.value = ''
  filterVerse.value = ''
  updateURL()
}

function navigateTo(page) {
  currentPage.value = page
  if (page === 'home') {
    filterBook.value = ''
    filterChapter.value = ''
    filterVerse.value = ''
    searchQuery.value = ''
    selectedTopic.value = ''
  }
  updateURL()
}

// ── Lifecycle ───────────────────────────────────────────────────────────────

function onPopState() {
  dropShellIfMoved()
  routeSync.sync()
}

// Re-resolve a URL that was pending on web.json, but only after a successful
// load: `error` is set before `loading` flips to false.
watch(loading, (isLoading) => {
  if (!isLoading && !error.value) routeSync.onDataReady()
})

onMounted(async () => {
  window.addEventListener('popstate', onPopState)
  routeSync.sync()

  // Skip fetch when both datasets were already provided via SSR initialState.
  if (!loading.value && !loadingTopics.value) return

  try {
    const [webRes, topicsRes] = await Promise.all([
      loading.value ? fetch('/web.json') : Promise.resolve(null),
      loadingTopics.value ? fetch('/topics.json') : Promise.resolve(null),
    ])
    if (webRes && !webRes.ok) throw new Error(`Failed to load data: ${webRes.statusText}`)
    if (webRes) {
      rawData.value = await webRes.json()
    }
    if (topicsRes) {
      if (topicsRes.ok) {
        topicsData.value = await topicsRes.json()
      } else {
        topicsError.value = `Failed to load topics: ${topicsRes.statusText}`
      }
    }
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
    loadingTopics.value = false
  }
})

onUnmounted(() => {
  window.removeEventListener('popstate', onPopState)
})
</script>
