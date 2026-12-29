import fs from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { parseBinaryStl } from '../src/geometry/stl';

async function cellCenter(page: Page, col: number, row: number): Promise<{ x: number; y: number }> {
  const grid = page.getByTestId('grid');
  const box = await grid.boundingBox();
  if (!box) throw new Error('Сетка не отрисована');
  const cols = Number(await grid.getAttribute('data-cols'));
  const rows = Number(await grid.getAttribute('data-rows'));
  return {
    x: box.x + ((col + 0.5) * box.width) / cols,
    y: box.y + ((row + 0.5) * box.height) / rows,
  };
}

async function dragCells(
  page: Page,
  from: [number, number],
  to: [number, number],
): Promise<void> {
  const a = await cellCenter(page, ...from);
  const b = await cellCenter(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}

async function readDownload(download: Download, path: string): Promise<Buffer> {
  await download.saveAs(path);
  return fs.readFile(path);
}

function expectValidStl(data: Uint8Array, minTriangles = 10): void {
  const parsed = parseBinaryStl(data);
  expect(parsed.triangleCount).toBeGreaterThan(minTriangles);
  expect(data.length).toBe(84 + parsed.triangleCount * 50);
}

test('пустой проект: сетка, основание одним STL и шаг «Основание»', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Gridfinity Planner/);
  await expect(page.getByText('Gridfinity Planner', { exact: true })).toBeVisible();
  await expect(page.getByTestId('place-width')).toHaveValue('440');
  await expect(page.getByTestId('place-depth')).toHaveValue('350');
  const summary = page.getByTestId('grid-summary');
  await expect(summary).toContainText('10 × 8');
  await expect(summary).toContainText('Сетка 420 × 336 мм');
  await expect(summary).toContainText('Остаток 20 × 14 мм');
  const grid = page.getByTestId('grid');
  await expect(grid).toHaveAttribute('data-cols', '10');
  await expect(grid).toHaveAttribute('data-rows', '8');
  await expect(page.getByTestId('statusbar')).toContainText('Боксов: 0');
  await expect(page.getByTestId('statusbar')).toContainText('Свободно клеток: 80');
  await expect(page.getByTestId('download-button')).toBeEnabled();
  await expect(page.getByTestId('no-selection')).toBeVisible();
  await expect(page.getByTestId('project-item')).toHaveCount(1);
  // The whole 10×8 baseplate (420×336 mm) does not fit the default 220×220 bed.
  await expect(page.getByTestId('baseplate-summary')).toHaveText(
    'Основание: 1 часть · 1 не влезает',
  );

  // No boxes and no cuts → the whole baseplate is still a single STL.
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-button').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('baseplate_10x8.stl');
  const bytes = await readDownload(download, test.info().outputPath('baseplate_10x8.stl'));
  expectValidStl(new Uint8Array(bytes), 100);
  expect(parseBinaryStl(new Uint8Array(bytes)).header).toContain('baseplate 10x8');

  // Step 2 «Основание»: default printer bed and one whole piece.
  await page.getByTestId('mode-baseplate').click();
  await expect(page.getByTestId('mode-baseplate')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('bed-width')).toHaveValue('220');
  await expect(page.getByTestId('bed-depth')).toHaveValue('220');
  await expect(page.getByTestId('connectable-checkbox')).toBeChecked();
  await expect(page.getByTestId('baseplate-stats')).toContainText('1 часть');
  await expect(page.getByTestId('baseplate-stats')).toContainText('Клипсов: 0');
  await expect(page.getByTestId('part-item')).toHaveCount(1);
  await expect(page.getByTestId('part-item')).toContainText('Целое · 10×8');
  await expect(page.getByTestId('part-item')).toHaveAttribute('data-fit', 'false');
  await expect(page.getByTestId('pieces-bed-warning')).toBeVisible();
  await expect(page.getByTestId('col-cut-1')).toBeVisible();
  await expect(page.getByTestId('row-cut-7')).toBeVisible();
  await page.getByTestId('mode-layout').click();
  await expect(page.getByTestId('no-selection')).toBeVisible();
});

test('создание бокса, 3D-превью, параметры и ZIP с основанием', async ({ page }) => {
  await page.goto('/');
  await dragCells(page, [1, 1], [2, 2]);

  const box = page.getByTestId('box');
  await expect(box).toHaveCount(1);
  await expect(box).toHaveAttribute('data-col', '1');
  await expect(box).toHaveAttribute('data-row', '1');
  await expect(box).toHaveAttribute('data-w', '2');
  await expect(box).toHaveAttribute('data-d', '2');
  await expect(box).toHaveAttribute('data-h', '3');
  await expect(box).toHaveAttribute('data-selected', 'true');
  await expect(box).toContainText('2×2');
  await expect(box).toContainText('3u');
  await expect(page.getByTestId('statusbar')).toContainText('Боксов: 1');
  await expect(page.getByTestId('download-button')).toBeEnabled();

  // 3D preview is rendered by the Web Worker.
  const preview = page.getByTestId('preview-3d');
  await expect(preview).toBeVisible();
  await expect
    .poll(async () => preview.getAttribute('data-preview-state'), { timeout: 20_000 })
    .toBe('ready');

  // Height stepper: type 6u.
  const height = page.getByTestId('box-height');
  await height.fill('6');
  await height.press('Enter');
  await expect(box).toHaveAttribute('data-h', '6');
  await expect(box).toContainText('6u');

  // Width stepper: increment to 3 cells.
  await page.getByRole('button', { name: 'Увеличить: Ширина' }).click();
  await expect(box).toHaveAttribute('data-w', '3');
  await expect(box).toContainText('3×2');

  // One box + one baseplate → ZIP with both STLs.
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-button').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('gridfinity.zip');
  const bytes = await readDownload(download, test.info().outputPath('gridfinity.zip'));
  const files = unzipSync(new Uint8Array(bytes));
  expect(Object.keys(files).sort()).toEqual(['baseplate_10x8.stl', 'box_3x2x6u.stl']);
  expectValidStl(files['baseplate_10x8.stl'], 100);
  expectValidStl(files['box_3x2x6u.stl'], 100);
  expect(parseBinaryStl(files['box_3x2x6u.stl']).header).toContain('3x2x6u');
});

test('раскладка, конфликты, перенос, ресайз и ZIP', async ({ page }) => {
  await page.goto('/');

  // Box A: 1×1 at (0, 0) — click without dragging.
  const a = await cellCenter(page, 0, 0);
  await page.mouse.click(a.x, a.y);
  await expect(page.getByTestId('box')).toHaveCount(1);

  // Box B: 2×1 at columns 2–3, row 0.
  await dragCells(page, [2, 0], [3, 0]);
  await expect(page.getByTestId('box')).toHaveCount(2);

  // Box C: 1×1 at (5, 1).
  const c = await cellCenter(page, 5, 1);
  await page.mouse.click(c.x, c.y);
  await expect(page.getByTestId('box')).toHaveCount(3);

  // Trying to create a box overlapping B leaves the layout unchanged.
  await dragCells(page, [4, 1], [3, 0]);
  await expect(page.getByTestId('box')).toHaveCount(3);

  // Move box A from (0, 0) to (0, 2) and verify it is not duplicated.
  await dragCells(page, [0, 0], [0, 2]);
  const moved = page.locator('[data-testid="box"][data-col="0"][data-row="2"][data-w="1"]');
  await expect(moved).toHaveCount(1);
  await expect(page.getByTestId('box')).toHaveCount(3);

  // Select box C at (5, 1) and resize it from 1×1 to 2×2 via the bottom-right handle.
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('[data-testid="box"][data-selected="true"]')).toHaveAttribute('data-col', '5');
  const handle = page.locator('[data-handle="br"]');
  const hb = await handle.boundingBox();
  if (!hb) throw new Error('Ручка ресайза не найдена');
  const target = await cellCenter(page, 6, 2);
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 6 });
  await page.mouse.up();
  const resized = page.locator('[data-testid="box"][data-col="5"][data-row="1"]');
  await expect(resized).toHaveAttribute('data-w', '2');
  await expect(resized).toHaveAttribute('data-d', '2');

  // 1 + 2 + 4 = 7 used cells.
  await expect(page.getByTestId('statusbar')).toContainText('Боксов: 3');
  await expect(page.getByTestId('statusbar')).toContainText('Свободно клеток: 73');

  // Export: baseplate + boxes in row-major order → B (row 0), C (row 1), A (row 2).
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-button').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('gridfinity.zip');
  const zipBytes = await readDownload(download, test.info().outputPath('gridfinity.zip'));
  const files = unzipSync(new Uint8Array(zipBytes));
  expect(Object.keys(files).sort()).toEqual([
    'baseplate_10x8.stl',
    'box_01_2x1x3u.stl',
    'box_02_2x2x3u.stl',
    'box_03_1x1x3u.stl',
  ]);
  for (const [name, data] of Object.entries(files)) {
    expectValidStl(data, 100);
    expect(parseBinaryStl(data).header, name).toBeTruthy();
  }
  expect(parseBinaryStl(files['box_02_2x2x3u.stl']).triangleCount).toBeGreaterThan(
    parseBinaryStl(files['box_03_1x1x3u.stl']).triangleCount,
  );
});

test('уменьшение Места, отмена, привязка, проекты и сохранение', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByTestId('grid');

  // Create a 1×1 box in the far-right column (col 8) of the 10×8 grid.
  const far = await cellCenter(page, 8, 0);
  await page.mouse.click(far.x, far.y);
  await expect(page.getByTestId('box')).toHaveCount(1);

  // Shrink the place width to 350 mm → 8 columns, the box no longer fits.
  const widthInput = page.getByTestId('place-width');
  await widthInput.fill('350');
  await widthInput.blur();
  await expect(grid).toHaveAttribute('data-cols', '8');
  await expect(page.getByTestId('box')).toHaveCount(0);
  const toast = page.getByTestId('toast');
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('Удалён 1 бокс');
  await expect(page.getByTestId('download-button')).toBeEnabled();

  // Ctrl+Z restores both the place size and the removed box.
  await page.keyboard.press('Control+z');
  await expect(grid).toHaveAttribute('data-cols', '10');
  await expect(widthInput).toHaveValue('440');
  await expect(page.getByTestId('box')).toHaveCount(1);

  // Redo is available; redo removes the box again, undo brings it back.
  await expect(page.getByTestId('redo-button')).toBeEnabled();
  await page.getByTestId('redo-button').click();
  await expect(page.getByTestId('box')).toHaveCount(0);
  await page.getByTestId('undo-button').click();
  await expect(page.getByTestId('box')).toHaveCount(1);

  // Validation: 41 mm is out of range, the grid stays unchanged.
  await widthInput.fill('41');
  await widthInput.blur();
  await expect(page.getByRole('alert')).toContainText('От 42 до 1260 мм');
  await expect(grid).toHaveAttribute('data-cols', '10');
  await widthInput.fill('440');
  await widthInput.blur();
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Grid alignment moves the grid inside the place.
  const place = page.getByTestId('place');
  const placeBox = await place.boundingBox();
  const centerBox = await grid.boundingBox();
  if (!placeBox || !centerBox) throw new Error('Нет геометрии сетки');
  expect(centerBox.x - placeBox.x).toBeGreaterThan(5);

  await page.getByTestId('align-left-top').click();
  await expect(page.getByTestId('alignment-value')).toHaveText('слева сверху');
  const topLeftBox = await grid.boundingBox();
  expect(topLeftBox!.x - placeBox.x).toBeLessThan(2);
  expect(topLeftBox!.y - placeBox.y).toBeLessThan(2);

  await page.getByTestId('align-right-bottom').click();
  await expect(page.getByTestId('alignment-value')).toHaveText('справа снизу');
  const bottomRightBox = await grid.boundingBox();
  const rightGap = placeBox.x + placeBox.width - (bottomRightBox!.x + bottomRightBox!.width);
  const bottomGap = placeBox.y + placeBox.height - (bottomRightBox!.y + bottomRightBox!.height);
  expect(rightGap).toBeLessThan(2);
  expect(bottomGap).toBeLessThan(2);

  // New project, rename, switch back and reload persistence.
  await page.getByTestId('new-project').click();
  await expect(page.getByTestId('project-item')).toHaveCount(2);
  await expect(page.getByTestId('project-menu-trigger')).toContainText('Проект 2');
  await expect(page.getByTestId('box')).toHaveCount(0);

  await page.getByRole('button', { name: 'Переименовать проект Проект 2' }).click();
  const nameInput = page.getByTestId('project-name-input');
  await nameInput.fill('Кухня');
  await nameInput.press('Enter');
  await expect(page.getByTestId('project-menu-trigger')).toContainText('Кухня');
  await expect(page.getByTestId('project-item').filter({ hasText: 'Кухня' })).toBeVisible();

  // Create a box in "Кухня", then switch back to the first project.
  const kitchenCell = await cellCenter(page, 0, 0);
  await page.mouse.click(kitchenCell.x, kitchenCell.y);
  await expect(page.getByTestId('box')).toHaveCount(1);

  await page.getByTestId('project-item').filter({ hasText: 'Проект 1' }).click();
  await expect(page.getByTestId('project-menu-trigger')).toContainText('Проект 1');
  await expect(page.getByTestId('box')).toHaveCount(1);
  await expect(page.getByTestId('alignment-value')).toHaveText('справа снизу');

  await page.reload();
  await expect(page.getByTestId('project-item')).toHaveCount(2);
  await expect(page.getByTestId('project-menu-trigger')).toContainText('Проект 1');
  await expect(page.getByTestId('box')).toHaveCount(1);
  await expect(page.getByTestId('place-width')).toHaveValue('440');
  await expect(page.getByTestId('alignment-value')).toHaveText('справа снизу');

  // Delete the second project via the confirmation dialog.
  await page.getByRole('button', { name: 'Удалить проект Кухня' }).click();
  const dialog = page.getByTestId('delete-project-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Удалить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('project-item')).toHaveCount(1);
  await expect(page.getByTestId('project-item')).toContainText('Проект 1');
});

test('шаг «Основание»: ручные разрезы, авто-разрез, клипсы, предупреждения и ZIP', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('mode-baseplate').click();

  await expect(page.getByTestId('baseplate-stats')).toContainText('1 часть');
  await expect(page.getByTestId('part-item')).toHaveCount(1);

  // Auto split for the default 220×220 bed: 5+5 columns and 4+4 rows.
  await page.getByTestId('auto-split').click();
  await expect(page.getByTestId('col-cut-5')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('row-cut-4')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-testid="cut-line-col-5"]')).toBeVisible();
  await expect(page.locator('[data-testid="cut-line-row-4"]')).toBeVisible();
  await expect(page.getByTestId('split-piece')).toHaveCount(4);
  await expect(page.getByTestId('part-item')).toHaveCount(4);
  await expect(page.getByTestId('baseplate-stats')).toContainText('4 части');
  await expect(page.getByTestId('baseplate-stats')).toContainText('Клипсов: 18');
  await expect(page.locator('[data-testid="part-item"][data-fit="true"]')).toHaveCount(4);
  await expect(page.getByTestId('split-piece').filter({ hasText: '5×4' })).toHaveCount(4);

  // Manual cut after column 3 → 3 column bands × 2 row bands = 6 pieces, 26 clips.
  await page.getByTestId('col-cut-3').click();
  await expect(page.getByTestId('col-cut-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('part-item')).toHaveCount(6);
  await expect(page.getByTestId('baseplate-stats')).toContainText('Клипсов: 26');

  // Remove the cut after column 5 → 3+7 columns; the 7×4 pieces (294×168 mm) do not fit 220×220.
  await page.getByTestId('col-cut-5').click();
  await expect(page.getByTestId('col-cut-5')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('part-item')).toHaveCount(4);
  await expect(page.getByTestId('pieces-bed-warning')).toBeVisible();
  await expect(page.locator('[data-testid="part-item"][data-fit="false"]')).toHaveCount(2);
  await expect(page.locator('[data-testid="split-piece"][data-fit="false"]')).toHaveCount(2);
  await expect(page.getByTestId('baseplate-summary')).toContainText('2 не влезают');

  // A 300×300 printer bed fits all pieces; the warning disappears.
  const bedWidth = page.getByTestId('bed-width');
  await bedWidth.fill('300');
  await bedWidth.blur();
  await expect(page.getByTestId('pieces-bed-warning')).toHaveCount(0);
  await expect(page.locator('[data-testid="part-item"][data-fit="false"]')).toHaveCount(0);

  // Layout step shows cut lines and the summary; add one box and export everything.
  await page.getByTestId('mode-layout').click();
  await expect(page.locator('[data-testid="cut-line-col-3"]')).toBeVisible();
  await expect(page.locator('[data-testid="cut-line-row-4"]')).toBeVisible();
  await expect(page.getByTestId('baseplate-summary')).toHaveText('Основание: 4 части');
  const cell = await cellCenter(page, 0, 0);
  await page.mouse.click(cell.x, cell.y);
  await expect(page.getByTestId('box')).toHaveCount(1);

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-button').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('gridfinity.zip');
  const zipBytes = await readDownload(download, test.info().outputPath('gridfinity.zip'));
  const files = unzipSync(new Uint8Array(zipBytes));
  expect(Object.keys(files).sort()).toEqual([
    'baseplate_r1c1_3x4.stl',
    'baseplate_r1c2_7x4.stl',
    'baseplate_r2c1_3x4.stl',
    'baseplate_r2c2_7x4.stl',
    'box_1x1x3u.stl',
    'clip_x18.stl',
  ]);
  for (const data of Object.values(files)) expectValidStl(data, 20);
  expectValidStl(files['clip_x18.stl'], 20);
  expect(parseBinaryStl(files['clip_x18.stl']).triangleCount).toBe(44);
  expect(parseBinaryStl(files['baseplate_r1c2_7x4.stl']).header).toContain('baseplate 7x4');
  expect(parseBinaryStl(files['baseplate_r1c2_7x4.stl']).triangleCount).toBeGreaterThan(
    parseBinaryStl(files['baseplate_r1c1_3x4.stl']).triangleCount,
  );

  // Reload: bed, cuts and connectable state persist; mode starts at layout.
  await page.reload();
  await expect(page.getByTestId('baseplate-summary')).toHaveText('Основание: 4 части');
  await expect(page.locator('[data-testid="cut-line-col-3"]')).toBeVisible();
  await page.getByTestId('mode-baseplate').click();
  await expect(page.getByTestId('bed-width')).toHaveValue('300');
  await expect(page.getByTestId('col-cut-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('row-cut-4')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('baseplate-stats')).toContainText('Клипсов: 18');

  // Turning connectable off removes clips and socket holes from the export.
  await page.getByTestId('connectable-checkbox').uncheck();
  await expect(page.getByTestId('baseplate-stats')).toContainText('Клипсы отключены');
  await page.getByTestId('mode-layout').click();
  const download2Promise = page.waitForEvent('download');
  await page.getByTestId('download-button').click();
  const download2 = await download2Promise;
  const files2 = unzipSync(
    new Uint8Array(await readDownload(download2, test.info().outputPath('gridfinity-plain.zip'))),
  );
  expect(Object.keys(files2).sort()).toEqual([
    'baseplate_r1c1_3x4.stl',
    'baseplate_r1c2_7x4.stl',
    'baseplate_r2c1_3x4.stl',
    'baseplate_r2c2_7x4.stl',
    'box_1x1x3u.stl',
  ]);
  // Without sockets the mesh has fewer triangles (socket walls are extra geometry).
  expect(parseBinaryStl(files2['baseplate_r1c1_3x4.stl']).triangleCount).toBeLessThan(
    parseBinaryStl(files['baseplate_r1c1_3x4.stl']).triangleCount,
  );
});

test('предупреждение, если бокс больше стола принтера', async ({ page }) => {
  await page.goto('/');
  // 6×1 box: 251.5 × 41.5 mm → does not fit 220×220 in either orientation.
  await dragCells(page, [0, 0], [5, 0]);
  await expect(page.getByTestId('box')).toHaveAttribute('data-w', '6');
  await expect(page.getByTestId('box-oversize-badge')).toBeVisible();
  await expect(page.getByTestId('box-bed-warning')).toBeVisible();
  await expect(page.getByTestId('box-bed-warning')).toContainText('220 × 220 мм');
  await expect(page.getByTestId('download-button')).toBeEnabled();

  await page.getByTestId('mode-baseplate').click();
  await expect(page.getByTestId('boxes-bed-warning')).toBeVisible();
  const bedWidth = page.getByTestId('bed-width');
  await bedWidth.fill('300');
  await bedWidth.blur();
  await expect(page.getByTestId('boxes-bed-warning')).toHaveCount(0);

  await page.getByTestId('mode-layout').click();
  await expect(page.getByTestId('box-oversize-badge')).toHaveCount(0);
  await expect(page.getByTestId('box-bed-warning')).toHaveCount(0);

  await page.getByTestId('mode-baseplate').click();
  await bedWidth.fill('200');
  await bedWidth.blur();
  await page.getByTestId('mode-layout').click();
  await expect(page.getByTestId('box-oversize-badge')).toBeVisible();
  await expect(page.getByTestId('box-bed-warning')).toBeVisible();
});
