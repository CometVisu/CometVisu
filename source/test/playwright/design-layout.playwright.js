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
const { getExpandedViewportHeight } = require('../../../utils/screenshotViewport');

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

  test(`RTC mode selector icon fits inside its box (${design})`, async ({ page }) => {
    await page.goto(`/?config=demo-tile&design=${design}&locale=de#widgets`, { waitUntil: 'load' });

    await page.waitForFunction(() => {
      const rtc = document.querySelector('cv-page.active cv-rtc');
      return !!(rtc && rtc.querySelector('cv-select[row="2"]'));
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
      const select = document.querySelector('cv-page.active cv-rtc cv-select[row="2"]');
      const icon = select && select.querySelector('.value cv-icon');
      return icon && icon.getBoundingClientRect().height > 0;
    });

    const selects = await page.evaluate(() =>
      Array.from(document.querySelectorAll('cv-page.active cv-rtc cv-select[row="2"]')).map(select => {
        const rect = element => element.getBoundingClientRect();
        const icon = select.querySelector('.value cv-icon');
        const dropdown = select.querySelector('cv-icon.dropdown');
        return {
          box: rect(select),
          icon: icon ? rect(icon) : null,
          dropdown: dropdown ? rect(dropdown) : null
        };
      })
    );

    expect(selects.length).toBeGreaterThanOrEqual(1);

    for (const { box, icon, dropdown } of selects) {
      // The selected mode icon must not overflow the selector pill: the base
      // tile design renders select icons at 32px, larger than the 30px RTC box.
      if (icon) {
        expect(icon.height).toBeLessThanOrEqual(box.height + 0.5);
        expect(icon.top).toBeGreaterThanOrEqual(box.top - 0.5);
        expect(icon.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
        expect(icon.left).toBeGreaterThanOrEqual(box.left - 0.5);
        expect(icon.right).toBeLessThanOrEqual(box.right + 0.5);
      }
      if (dropdown) {
        expect(dropdown.height).toBeLessThanOrEqual(box.height + 0.5);
        expect(dropdown.top).toBeGreaterThanOrEqual(box.top - 0.5);
        expect(dropdown.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
      }
    }
  });

  test(`RTC compass dial uses the published temperature hooks (${design})`, async ({ page }) => {
    await page.goto(`/?config=demo-tile&design=${design}&locale=de#widgets`, { waitUntil: 'load' });

    await page.waitForFunction(() => {
      const rtc = document.querySelector('cv-page.active cv-rtc');
      return !!(rtc && rtc.querySelector('cv-spinner .value'));
    });

    await page.evaluate(() => {
      document.querySelectorAll('cv-page.active cv-group').forEach(group => {
        if (group.querySelector('cv-rtc')) {
          group.setAttribute('open', '');
        }
      });
    });

    const data = await page.evaluate(() => {
      const rtcs = Array.from(document.querySelectorAll('cv-page.active cv-rtc'));
      const read = rtc => {
        if (!rtc) {
          return null;
        }
        const tile = rtc.querySelector('cv-tile');
        const spinner = rtc.querySelector('cv-spinner');
        const style = getComputedStyle(tile);
        // the neutral arc lives in ::before together with the ticks, the
        // glowing heating/cooling difference arc is drawn in ::after
        const neutral = getComputedStyle(spinner, '::before').backgroundImage;
        const accent = getComputedStyle(spinner, '::after').backgroundImage;
        // group the visible colour stops of a gradient by colour and return
        // how many degrees each colour spans
        const maxSpan = gradient => {
          const spans = {};
          for (const match of gradient.matchAll(/(rgba?\([^)]*\)|color\([^)]*\)|oklab\([^)]*\))\s+([\d.]+)deg/g)) {
            const color = match[1];
            if (color.startsWith('rgba(')) {
              continue;
            }
            const angle = parseFloat(match[2]);
            const entry = spans[color] || (spans[color] = { min: angle, max: angle });
            entry.min = Math.min(entry.min, angle);
            entry.max = Math.max(entry.max, angle);
          }
          const values = Object.values(spans).map(entry => entry.max - entry.min);
          return values.length ? Math.max(...values) : 0;
        };
        return {
          target: parseFloat(style.getPropertyValue('--cv-value-target')),
          measured: parseFloat(style.getPropertyValue('--cv-value-measured')),
          targetFraction: parseFloat(style.getPropertyValue('--cv-value-target-fraction')),
          neutral: maxSpan(neutral),
          accent: maxSpan(accent)
        };
      };
      return {
        measured: read(rtcs.find(element => element.querySelector('cv-tile > cv-value[row="2"]'))),
        single: read(rtcs.find(element => !element.querySelector('cv-tile > cv-value[row="2"]')))
      };
    });

    expect(data.measured.target).toBeGreaterThan(0);
    expect(data.measured.measured).toBeGreaterThan(0);
    expect(data.measured.targetFraction).toBeGreaterThan(0);
    // With both values the neutral arc and the heating/cooling difference arc are visible.
    expect(data.measured.neutral).toBeGreaterThan(0);
    expect(data.measured.accent).toBeGreaterThan(0);

    // Without a measured temperature only the neutral arc of the target is drawn.
    expect(data.single).not.toBeNull();
    expect(Number.isNaN(data.single.measured)).toBe(true);
    expect(data.single.neutral).toBeGreaterThan(0);
    expect(data.single.accent).toBe(0);
  });

  test(`bottom dock entries are vertically centered (${design})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/?config=demo-tile&design=${design}&locale=de#living-room`, { waitUntil: 'load' });

    await page.waitForFunction(() => {
      const dock = document.querySelector('footer > nav > cv-menu[appearance="dock"]');
      return !!(dock && dock.querySelector('.link i[title]'));
    });

    const data = await page.evaluate(() => {
      const dock = document.querySelector('footer > nav > cv-menu[appearance="dock"]');
      const entries = Array.from(dock.querySelectorAll(':scope > ul > li'))
        .map(li => {
          const rect = li.getBoundingClientRect();
          if (rect.width === 0) {
            return null;
          }
          const icon = li.querySelector('i[title]') || li.querySelector('.link i') || li.querySelector('i');
          const link = li.querySelector('.link, .summary');
          if (!icon || !link) {
            return null;
          }
          const iconRect = icon.getBoundingClientRect();
          const linkRect = link.getBoundingClientRect();
          return {
            iconCenter: (iconRect.top + iconRect.bottom) / 2,
            linkCenter: (linkRect.top + linkRect.bottom) / 2,
            entryCenter: (rect.top + rect.bottom) / 2,
            linkHeight: linkRect.height,
            entryHeight: rect.height
          };
        })
        .filter(Boolean);
      return { entries };
    });

    expect(data.entries.length).toBeGreaterThanOrEqual(5);
    const centers = data.entries.map(entry => entry.iconCenter);
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThanOrEqual(1);
    for (const entry of data.entries) {
      expect(Math.abs(entry.iconCenter - entry.entryCenter)).toBeLessThanOrEqual(1);
      expect(Math.abs(entry.linkCenter - entry.entryCenter)).toBeLessThanOrEqual(1);
      expect(entry.linkHeight).toBeGreaterThanOrEqual(entry.entryHeight * 0.7);
    }
  });

  test(`top status bar is a unified capsule (${design})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/?config=demo-tile&design=${design}&locale=de#living-room`, { waitUntil: 'load' });
    await page.waitForSelector('body > header cv-small-status', { state: 'attached' });
    await page.waitForTimeout(300);

    const data = await page.evaluate(() => {
      const header = document.querySelector('body > header');
      const group = header.querySelector(':scope > cv-group');
      const rect = el => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
      };
      const headerStyle = getComputedStyle(header);
      const groupStyle = getComputedStyle(group);
      const statuses = Array.from(group.querySelectorAll(':scope > cv-small-status')).map(status => {
        const statusStyle = getComputedStyle(status);
        const statusRect = rect(status);
        const content = Array.from(status.querySelectorAll('cv-icon, label.value, label.secondary'))
          .map(el => rect(el))
          .filter(el => el.width > 0 && el.height > 0);
        return {
          rect: statusRect,
          background: statusStyle.backgroundColor,
          borderTopWidth: parseFloat(statusStyle.borderTopWidth),
          radius: parseFloat(statusStyle.borderTopLeftRadius),
          contentTop: content.length ? Math.min(...content.map(el => el.y)) : null,
          contentBottom: content.length ? Math.max(...content.map(el => el.bottom)) : null
        };
      });
      return {
        headerBackground: headerStyle.backgroundColor,
        headerShadow: headerStyle.boxShadow,
        groupRect: rect(group),
        groupRadius: parseFloat(groupStyle.borderTopLeftRadius),
        statuses
      };
    });

    expect(data.statuses.length).toBe(4);
    expect(data.headerBackground).toBe('rgba(0, 0, 0, 0)');
    expect(data.headerShadow).toBe('none');
    expect(data.groupRadius).toBeGreaterThanOrEqual(18);

    const widths = data.statuses.map(status => status.rect.width);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    const totalWidth = widths.reduce((sum, width) => sum + width, 0);
    expect(totalWidth).toBeGreaterThanOrEqual(data.groupRect.width - 12);

    for (const status of data.statuses) {
      expect(status.background).toBe('rgba(0, 0, 0, 0)');
      expect(status.borderTopWidth).toBe(0);
      const topGap = status.contentTop - status.rect.y;
      const bottomGap = status.rect.bottom - status.contentBottom;
      expect(Math.abs(topGap - bottomGap)).toBeLessThanOrEqual(1.5);
    }
  });

  test(`pure mobile navigation is a compact bottom dock (${design})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/?config=demo_flat&design=${design}&testMode=true&locale=de`, { waitUntil: 'load' });

    await page.waitForFunction(() => {
      const nav = document.querySelector('#navbarTop');
      const main = document.querySelector('#main');
      if (!nav || !main) {
        return false;
      }
      const navRect = nav.getBoundingClientRect();
      const mainRect = main.getBoundingClientRect();
      return navRect.height > 0 && mainRect.height > 0 && mainRect.bottom <= navRect.top + 1;
    });
    await page.evaluate(() => document.fonts.ready);

    const data = await page.evaluate(() => {
      const nav = document.querySelector('#navbarTop');
      const rect = el => el.getBoundingClientRect();
      const navRect = rect(nav);
      const mainRect = rect(document.querySelector('#main'));
      const topRect = rect(document.querySelector('#top'));
      return {
        position: getComputedStyle(nav).position,
        navTop: navRect.top,
        navBottom: navRect.bottom,
        navHeight: navRect.height,
        mainBottom: mainRect.bottom,
        topHeight: topRect.height,
        viewportHeight: window.innerHeight,
        entries: Array.from(nav.querySelectorAll('.widget.pagejump')).map(el => {
          const label = el.querySelector(':scope > .label');
          const icon = label.querySelector('.icon');
          const badge = el.querySelector('.widgetinfo .widget.info');
          return {
            labelTruncated: label.scrollWidth > label.clientWidth + 1,
            iconVisible: !!icon && rect(icon).width > 0,
            iconTop: icon ? rect(icon).top : null,
            iconAboveText: !!icon && Math.abs(rect(icon).top - rect(label).top) <= 2,
            badgeDecoration: badge
              ? [getComputedStyle(badge, '::before').display, getComputedStyle(badge, '::after').display]
              : null
          };
        })
      };
    });

    // The navigation is pinned to the bottom edge and replaces the multi-row header.
    expect(data.position).toBe('fixed');
    expect(Math.abs(data.navBottom - data.viewportHeight)).toBeLessThanOrEqual(1);
    expect(data.navHeight).toBeLessThanOrEqual(72);
    expect(data.topHeight).toBeLessThanOrEqual(40);
    expect(data.mainBottom).toBeLessThanOrEqual(data.navTop + 1);
    expect(data.entries.length).toBeGreaterThanOrEqual(5);
    for (const entry of data.entries) {
      expect(entry.iconVisible).toBe(true);
      expect(entry.iconAboveText).toBe(true);
      expect(entry.labelTruncated).toBe(false);
      if (entry.badgeDecoration) {
        expect(entry.badgeDecoration).toEqual(['none', 'none']);
      }
    }
    // A temperature badge must not push its icon out of line with the others.
    const iconTops = data.entries.map(entry => entry.iconTop);
    expect(Math.max(...iconTops) - Math.min(...iconTops)).toBeLessThanOrEqual(1);
  });
}

test('expanded screenshot viewport keeps fixed footers at the element bottom', async ({ page }) => {
  // The pure page element starts below the top bar, so its document bottom is
  // not just its height. The footer is fixed to the viewport bottom.
  expect(getExpandedViewportHeight({ y: 141, height: 1255 }, 1200)).toBe(1396);
  expect(getExpandedViewportHeight({ y: 141, height: 500 }, 1200)).toBe(1200);

  await page.setViewportSize({ width: 1000, height: 1200 });
  await page.goto('/?config=demo_flat&design=ocean&testMode=true&enableCache=false', { waitUntil: 'load' });
  await page.waitForSelector('.activePage .widget', { state: 'visible' });
  await page.evaluate(() => cv.Application.structureController.scrollToPage('Ambiente', 0));
  await page.waitForFunction(() => {
    const pageEl = document.querySelector('.activePage');
    return pageEl && pageEl.querySelectorAll('.group').length > 0;
  });

  // Expand the page the same way the screenshot pipeline does.
  const elementBox = await page.evaluate(() => {
    const pageEl = document.querySelector('.activePage');
    pageEl.style.height = 'auto';
    pageEl.style.maxHeight = 'none';
    pageEl.style.overflow = 'visible';
    pageEl.style.display = 'flow-root';
    const rect = pageEl.getBoundingClientRect();
    let bottom = rect.bottom;
    pageEl.querySelectorAll('.group').forEach(group => {
      bottom = Math.max(bottom, group.getBoundingClientRect().bottom);
    });
    pageEl.style.height = `${Math.ceil(bottom - rect.top + 64)}px`;
    const box = pageEl.getBoundingClientRect();
    return { y: box.top, height: box.height };
  });

  const viewportHeight = getExpandedViewportHeight(elementBox, 1200);
  await page.setViewportSize({ width: 1000, height: viewportHeight });
  await page.waitForTimeout(200);

  const geometry = await page.evaluate(() => {
    const pageBox = document.querySelector('.activePage').getBoundingClientRect();
    const footerBox = document.querySelector('#bottom').getBoundingClientRect();
    return {
      pageBottom: pageBox.bottom,
      footerBottom: footerBox.bottom,
      innerHeight: window.innerHeight
    };
  });

  // The expanded page fits inside the viewport, and the fixed footer reaches
  // the bottom of the captured element instead of floating above a blank gap.
  expect(geometry.pageBottom).toBeLessThanOrEqual(geometry.innerHeight + 1);
  expect(Math.abs(geometry.footerBottom - geometry.pageBottom)).toBeLessThanOrEqual(1.5);
});
