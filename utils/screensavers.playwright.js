/**
 * Generate the screen saver figures in the English and German manuals.
 */
const { expect, test } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const manual = path.join('doc', 'manual');
const demo = fs.readFileSync('source/resource/demo/visu_config_demo-tile.xml', 'utf8');
const scenes = {
  clock: german => ({
    attributes: `values="${german ? 'Außen' : 'Outside'}: \${outside} °C&#10;${german ? 'Innen' : 'Inside'}: \${inside} °C"`,
    addresses: '<cv-address target="outside" transform="DPT:9.001" mode="read">1/2/3</cv-address>' +
      '<cv-address target="inside" transform="DPT:9.001" mode="read">1/2/4</cv-address>'
  }),
  black: () => ({}),
  slideshow: () => ({ attributes: 'options="images=/example-yosemite.jpg;shuffle=false"' }),
  snowfall: () => ({}),
  fireworks: german => ({ attributes: `message="${german ? 'Frohes neues Jahr!' : 'Happy New Year!'}"` }),
  scary: () => ({ attributes: 'options="jack-o-lantern=true;spider=true"' })
};

/**
 * Find an animated frame with a bright burst or lightning bolt.
 * @param {import('@playwright/test').Locator} canvas
 * @param {number} threshold
 */
async function waitForFlash(canvas, threshold) {
  await expect.poll(() => canvas.evaluate(element => {
    const { data } = element.getContext('2d').getImageData(0, 0, element.width, element.height);
    let bright = 0;
    for (let index = 0; index < data.length; index += 32) {
      if (data[index + 3] > 130 && Math.max(data[index], data[index + 1], data[index + 2]) > 200) {
        bright++;
      }
    }
    return bright;
  }), { intervals: [35], timeout: 15000 }).toBeGreaterThan(threshold);
}

/**
 * Register the manual screenshots alongside the other documentation captures.
 * @param {object} config
 */
function registerScreensaverScreenshots(config) {
  for (const language of ['en', 'de']) {
    if (config.language && config.language !== language) {
      continue;
    }
    const german = language === 'de';
    for (const [name, scene] of Object.entries(scenes)) {
      const file = path.join(manual, language, 'config', '_static', `screensaver-${name}.png`);
      if (config.forced || !fs.existsSync(file)) {
        test(`Screen saver ${name} (${language})`, async ({ browser, baseURL }) => {
          const context = await browser.newContext({
            locale: german ? 'de-DE' : 'en-US',
            timezoneId: 'Europe/Berlin',
            viewport: { width: 1100, height: 740 },
            reducedMotion: 'no-preference',
            serviceWorkers: 'block'
          });
          try {
            const page = await context.newPage();
            await page.addInitScript(() => localStorage.setItem('cv.custom_visu_config_xsd_missing', 'true'));
            const { attributes = '', addresses = '' } = scene(german);
            const entry = `<cv-screensaver name="${name}" delay="120" button="true" ${attributes}>${addresses}</cv-screensaver>`;
            const xml = demo.replace('</cv-meta>', entry + '</cv-meta>')
              .replace('<tr key="Light-Theme">Light Theme</tr>', '<tr key="Light-Theme">Helles Design</tr>');
            await page.route('**/resource/demo/visu_config_demo-tile.xml*', route =>
              route.fulfill({ contentType: 'application/xml', body: xml }));
            if (name === 'slideshow') {
              await page.route('**/example-yosemite.jpg', route => route.fulfill({
                path: path.join(manual, '_screenshots', 'fixtures', 'yosemite.jpg')
              }));
            }

            await page.goto(new URL(`${config.target}/index.html?config=demo-tile&burn_in=false`, baseURL).href);
            const button = page.locator('.cv-screensaver-start');
            await expect(button).toBeVisible({ timeout: 15000 });
            await expect(page.locator('cv-page.active')).toBeVisible();
            if (name === 'scary') {
              // Give the demo's ledges enough contrast for the pumpkins to sit on.
              await page.addStyleTag({ content: 'cv-page.active cv-tile, cv-page.active cv-energy { background: #39475c; border-radius: 12px; }' });
            }

            if (name === 'clock') {
              await page.clock.setFixedTime(new Date('2026-12-31T19:15:00Z'));
              await page.evaluate(() => {
                const model = cv.data.Model.getInstance();
                model.update({ '1/2/3': '0190', '1/2/4': '0c1a' });
              });
            }

            if (name === 'snowfall') {
              // Run the snowfall frames ahead so the shot shows snow on the tiles.
              await button.evaluate(element => {
                const requestFrame = window.requestAnimationFrame;
                let callbacks = [];
                window.requestAnimationFrame = callback => callbacks.push(callback);
                try {
                  element.click();
                  const start = performance.now();
                  for (let elapsed = 0; elapsed <= 50000; elapsed += 50) {
                    const frame = callbacks;
                    callbacks = [];
                    frame.forEach(callback => callback(start + elapsed));
                  }
                } finally {
                  window.requestAnimationFrame = requestFrame;
                  callbacks.forEach(callback => requestFrame.call(window, callback));
                }
              });
            } else {
              await button.evaluate(element => element.click());
            }

            const overlay = page.locator(`#cv-screensaver-overlay[data-screensaver="${name}"]`);
            await expect(overlay).toHaveCSS('opacity', '1');
            if (name === 'clock') {
              await expect(overlay.locator('.cv-screensaver-date')).toHaveText(german
                ? 'Donnerstag, 31. Dezember 2026' : 'Thursday, December 31, 2026');
              await expect(overlay.locator('.cv-screensaver-values-template'))
                .toHaveText(german ? 'Außen: 4 °C Innen: 21 °C' : 'Outside: 4 °C Inside: 21 °C');
            } else if (name === 'slideshow') {
              await expect.poll(() => overlay.locator('img').first().evaluate(img => img.naturalWidth))
                .toBeGreaterThan(0);
            } else if (name === 'fireworks') {
              await expect(overlay.locator('.cv-screensaver-fireworks-message'))
                .toHaveText(german ? 'Frohes neues Jahr!' : 'Happy New Year!');
              await waitForFlash(overlay.locator('canvas'), 55);
              // Capture after the sparks have spread out from the burst.
              await page.waitForTimeout(180);
            } else if (name === 'scary') {
              await expect(overlay.locator('.cv-screensaver-scary-lantern').first()).toBeVisible();
              // Leave time for the spider to start its web before catching a flash.
              await page.waitForTimeout(12000);
              await waitForFlash(overlay.locator('canvas').first(), 140);
            }
            await page.screenshot({ path: file });
          } finally {
            await context.close();
          }
        });
      }
    }
  }
}

module.exports = registerScreensaverScreenshots;
