---
title: Select in a dialog
description: Selects inside a dialog, the last one its last field, for the end-to-end keyboard test.
sidebar: false
---

<script setup>
import SelectDialog from '../components/select-dialog.vue';
</script>

# Select in a dialog

A dialog with a Close button in its title, a select, another field and a select as its last field, over a field
behind the dialog. The end-to-end test `e2e/select-dialog.spec.ts` works it with the keyboard; the page is not linked
from the navigation.

<SelectDialog />
