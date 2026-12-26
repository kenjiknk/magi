import { test, expect, _electron } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('desktop console, controls and local persistence', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'magi-'))
  const app = await _electron.launch({ args: ['--user-data-dir=' + dir, '.'] })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('combobox', { name: 'Vote mode' })).toHaveCount(0)
    await expect(page.getByLabel('Dilemma', { exact: true })).toBeVisible()
    await page.keyboard.press('Control+,')
    await expect(page.getByText('SYSTEM CONFIGURATION')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+h')
    await expect(page.getByText('DECISION LOG')).toBeVisible()
    await page.keyboard.press('Escape')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(false))
    for (const [width, height] of [
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width, height })
      await page.screenshot({ path: 'release/console-' + width + '.png' })
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
      ).toBe(true)
    }
  } finally {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  }
})
