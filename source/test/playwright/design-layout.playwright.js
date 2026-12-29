/* design-layout.playwright.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

const { test, expect } = require('@playwright/test');

const DESIGNS = ['alpine', 'ocean'];

for (const design of DESIGNS) {
  test(`bottom dock is a refined capsule with readable labels (${design})`, async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 800 });
    await page.goto(`/?config=demo-tile&design=${design}&locale=de#start`, { waitUntil: 'load' });

    await page.waitForFunction(() => {
      const dock = document.querySelector('cv-menu[appearance="dock"]');
      return !!(dock && dock.querySelector('.link i[title]'));
    });

    const data = await page.evaluate(() => {
      const dock = document.querySelector('cv-menu[appearance="dock"]');
      const dockStyle = getComputedStyle(dock);
      const link = dock.querySelector('.link');
      const icon = link.querySelector('i[title]');
      const expander = dock.querySelector('.expander');
      const active = dock.querySelector('li.active > .link');
      const labelStyle = getComputedStyle(icon, '::after');
      return {
        radii: [
          dockStyle.borderTopLeftRadius,
          dockStyle.borderTopRightRadius,
          dockStyle.borderBottomRightRadius,
          dockStyle.borderBottomLeftRadius
        ],
        dockHeight: dock.getBoundingClientRect().height,
        iconFont: parseFloat(getComputedStyle(icon).fontSize),
        labelFont: parseFloat(labelStyle.fontSize),
        labelTransform: labelStyle.textTransform,
        expanderHeight: expander ? expander.getBoundingClientRect().height : 0,
        activeBg: active ? getComputedStyle(active).backgroundColor : null
      };
    });

    // All four corners are rounded the same way (no square bottom edge).
    expect(new Set(data.radii).size).toBe(1);
    expect(parseFloat(data.radii[0])).toBeGreaterThanOrEqual(20);
    expect(data.dockHeight).toBeLessThanOrEqual(72);
    expect(data.iconFont).toBeLessThanOrEqual(24);
    expect(data.labelFont).toBeLessThanOrEqual(12);
    expect(data.labelTransform).toBe('uppercase');
    expect(data.expanderHeight).toBeLessThanOrEqual(28);
    expect(data.activeBg).not.toBe('rgba(0, 0, 0, 0)');
  });

  test(`RTC temperature controls are symmetric and unclipped (${design})`, async ({ page }) => {
    await page.goto(`/?config=demo-tile&design=${design}&locale=de#widgets`, { waitUntil: 'load' });

    await page.waitForFunction(() => {
      const rtc = document.querySelector('cv-page.active cv-rtc');
      return !!(rtc && rtc.querySelector('cv-spinner .value'));
    });

    // The RTC group is collapsed by default; open it so the tiles are laid out.
    await page.evaluate(() => {
      document.querySelectorAll('cv-page.active cv-group').forEach(group => {
        if (group.querySelector('cv-rtc')) {
          group.setAttribute('open', '');
        }
      });
    });

    await page.waitForFunction(() => {
      const rtc = document.querySelector('cv-page.active cv-rtc');
      const value = rtc && rtc.querySelector('cv-spinner .value');
      return value && value.getBoundingClientRect().width > 0;
    });

    const cards = await page.evaluate(() =>
      Array.from(document.querySelectorAll('cv-page.active cv-rtc')).map(rtc => {
        const rect = element => element.getBoundingClientRect();
        const tile = rect(rtc.querySelector('cv-tile'));
        const spinner = rtc.querySelector('cv-spinner');
        const left = rect(spinner.querySelector('.left'));
        const value = rect(spinner.querySelector('.value'));
        const right = rect(spinner.querySelector('.right'));
        const measured = rtc.querySelector('cv-tile > cv-value[row="2"]');
        const caption = rtc.querySelector('cv-tile > cv-row[row="3"]');
        return {
          tileCenter: (tile.left + tile.right) / 2,
          valueCenter: (value.left + value.right) / 2,
          leftOuterGap: left.left - tile.left,
          rightOuterGap: tile.right - right.right,
          leftValueGap: value.left - left.right,
          rightValueGap: right.left - value.right,
          measuredBottom: measured ? rect(measured).bottom : null,
          captionTop: caption ? rect(caption).top : null
        };
      })
    );

    expect(cards.length).toBeGreaterThanOrEqual(2);

    for (const card of cards) {
      // Both chevrons must sit at the same distance from the value and from the card edges.
      expect(Math.abs(card.leftValueGap - card.rightValueGap)).toBeLessThan(1);
      expect(Math.abs(card.leftOuterGap - card.rightOuterGap)).toBeLessThan(1);
      expect(Math.abs(card.valueCenter - card.tileCenter)).toBeLessThan(1);

      // A measured-temperature row must not overlap the caption row.
      if (card.measuredBottom !== null && card.captionTop !== null) {
        expect(card.measuredBottom).toBeLessThanOrEqual(card.captionTop + 0.5);
      }
    }
  });
}
