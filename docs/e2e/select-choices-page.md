---
title: Select with a page of the matches
description: Selects whose fetchChoices answers a page of the matches and their total, for the end-to-end test.
sidebar: false
---

<script setup>
import SelectChoicesPage from '../components/select-choices-page.vue';
</script>

# Select with a page of the matches

A single select with `fetchDebounce`, a multiple select, a taggable select, a single select whose total is counted
up to 10 and a single select whose later calls are refused. Their `fetchChoices` answers the first 5 of 12 stops that
match every word of the search text in any order, with the number of matches, at once, on the next macrotask, after
1500 ms or with a rejection, as the `timing` query parameter (`immediate`, `macrotask`, `delayed`, `rejected`) names.
The end-to-end test `e2e/select-choices-page.spec.ts` works the selects with every timing; the page is not linked from
the navigation.

<SelectChoicesPage />
