---
title: Autofocus
description: Autofocused fields shown on a click and in a dialog, for the end-to-end autofocus test.
sidebar: false
---

<script setup>
import AutofocusDemo from '../components/autofocus-demo.vue';
</script>

# Autofocus

A sign-in form shown on a click and a dialog, each with an autofocused field followed by another field. The end-to-end
test `e2e/autofocus.spec.ts` checks where the focus and typed text go; the page is not linked from the navigation.

<AutofocusDemo />
