import { test } from '@playwright/test';

// @flow F-TKT-001
test.describe.serial('F-TKT-001 Atender un caso a distancia con un ticket', () => {
  test('crear, tomar, comentar y derivar a orden', async () => {
    // @step S1
    // @rule R-TKT-001
    // @rule R-TKT-006
    await Promise.resolve('create the ticket');
    // @endrule R-TKT-006
    // @endrule R-TKT-001
    // @step S2
    // @rule R-TKT-002
    await Promise.resolve('take the ticket');
    // @endrule R-TKT-002
    // @step S3
    // @rule R-TKT-003
    await Promise.resolve('comment');
    // @endrule R-TKT-003
    // @step S4
    // @rule R-TKT-005
    await Promise.resolve('turn it into an order');
    // @endrule R-TKT-005
  });

  test('resolver a distancia', async () => {
    // @step S5
    await Promise.resolve('resolve with a note');
  });
});
// @endflow F-TKT-001
