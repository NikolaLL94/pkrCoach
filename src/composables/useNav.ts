import { ref } from 'vue'

/** Lets one screen ask another to open on a specific item (e.g. the plan opens a session topic). */
export const pendingTopic = ref<string | null>(null)
