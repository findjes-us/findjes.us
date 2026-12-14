<template>
  <section class="max-w-2xl mx-auto py-16 px-4 text-center space-y-6 text-gray-800">
    <IconError404
      class="w-16 h-16 mx-auto text-jesuspurple-500"
      aria-hidden="true"
    />
    <h2 class="text-3xl font-bold text-jesuspurple-700">
      We couldn't find that page
    </h2>
    <p class="text-base leading-relaxed">
      There's nothing at <code class="break-all bg-gray-100 px-1 rounded">{{ path }}</code> — it may have been mistyped or moved.
    </p>
    <a
      href="/"
      class="inline-flex items-center gap-2 bg-jesuspurple-500 text-white px-5 py-2 rounded-lg hover:opacity-90 transition-opacity text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-jesuspurple-500"
      @click.prevent="$emit('go-home')"
    >
      <IconHome
        class="w-5 h-5"
        aria-hidden="true"
      />
      Go to homepage
    </a>
  </section>
</template>

<script setup>
import { IconError404, IconHome } from '@tabler/icons-vue'

defineProps({
  path: {
    type: String,
    required: true,
  },
})

defineEmits(['go-home'])
</script>
