import { test } from '@playwright/test';

// @flow F-AGE-001
test.describe.serial('F-AGE-001 Agendar una orden con el cliente antes de despacharla', () => {
  test('agendar después de un intento fallido', async () => {
    // @step S1
    await Promise.resolve('publish the order');
    // @step S2
    await Promise.resolve('no contact');
    // @step S3
    await Promise.resolve('schedule');
    // @step S4
    await Promise.resolve('dispatch board');
  });

  test('omitir el agendamiento con una nota', async () => {
    // @step S1
    await Promise.resolve('publish the order');
    // @step S4
    await Promise.resolve('dispatch board');
  });
});
// @endflow F-AGE-001
