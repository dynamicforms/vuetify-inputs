---
title: Select with a short-query fetch
description: Selects whose fetchChoices answers a short query at once with no choices, for the end-to-end test.
sidebar: false
---

<script setup>
import SelectShortQuery from '../components/select-short-query.vue';
</script>

# Select with a short-query fetch

A single and a multiple select whose `fetchChoices` answers an empty or short query at once with no choices and a
query of three or more characters after 500 ms, or at once with "Server answers at once". The end-to-end test
`e2e/select-short-query.spec.ts` picks options with the mouse and the keyboard; the page is not linked from the
navigation.

<SelectShortQuery />
