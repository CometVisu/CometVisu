/* screenshotViewport.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
 * FOR A PARTICULAR PURPOSE. See the GNU General Public License for more
 * details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Calculate the viewport height needed to fully paint an element screenshot.
 *
 * `page.setViewportSize()` resizes the whole viewport, not the element, so the
 * element's offset from the document top has to be included. This also keeps
 * `position: fixed` elements (e.g. the pure structure footer) anchored to the
 * bottom of the captured element instead of floating above a blank gap.
 *
 * @param {{y: number, height: number}|null} elementBox element bounding box
 * @param {number} currentViewportHeight current viewport height in pixels
 * @returns {number} viewport height that contains the whole element
 */
function getExpandedViewportHeight(elementBox, currentViewportHeight) {
  if (!elementBox) {
    return currentViewportHeight;
  }
  const elementBottom = elementBox.y + elementBox.height;
  return elementBottom > currentViewportHeight ? Math.ceil(elementBottom) : currentViewportHeight;
}

module.exports = { getExpandedViewportHeight };
