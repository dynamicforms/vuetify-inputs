---
title: Backend response timing
description: File, image and action fields over a backend that answers with the timing the URL names.
sidebar: false
---

<script setup>
import ResponseTiming from '../components/response-timing.vue';
</script>

# Backend response timing

A file field, an image field and an action whose backend answers at once, on the next macrotask, after 1500 ms or
with a rejection, as the `timing` query parameter (`immediate`, `macrotask`, `delayed`, `rejected`, `rejected later`)
names. The end-to-end test `e2e/response-timing.spec.ts` works the fields with every timing; the page is not linked
from the navigation.

<ResponseTiming />
