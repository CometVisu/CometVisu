/* Demo.js 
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
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Demo page object for Playwright
 *
 * @author Tobias Bräutigam
 * @since 2025
 */
const BasePage = require('./BasePage.js');

class CometVisuDemo extends BasePage {
  /**
   * @param {import('@playwright/test').Page} page - Playwright page object
   * @param {string} configName - Demo configuration name
   * @param {object} [options] - Demo page options
   * @param {string} [options.target='source'] - 'source' or 'build'
   * @param {string} [options.structure='pure'] - 'pure' or 'tile'
   * @param {string} [options.pageLoaded] - CSS selector for the ready page
   * @param {object} [options.extraParams] - additional URL query parameters
   */
  constructor(page, configName, { target = 'source', structure = 'pure', pageLoaded, extraParams } = {}) {
    super(page, structure, target);
    this.readySelector = pageLoaded ?? (structure === 'tile' ? 'cv-page.active' : '#id_');
    const query = new URLSearchParams({ config: configName, enableCache: 'false', ...extraParams });
    this.url = this.baseUrl + '/' + this.target + '/index.html?' + query;
  }

  async at() {
    await this.page.waitForSelector(this.readySelector, {
      state: 'visible',
      timeout: this.timeout.xl
    });
    return true;
  }
}

module.exports = CometVisuDemo;
