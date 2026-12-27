/* design_setup.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 */

let lastWindowWidth = 0;

/**
 * Schedule the tile width recalculation for the next animation frame.
 */
function scheduleResize() {
  window.requestAnimationFrame(resizeTiles);
}

/**
 * Resize tile width to consume the available screen width.
 */
function resizeTiles() {
  const page = document.querySelector('cv-page.active');
  if (page && lastWindowWidth !== page.offsetWidth) {
    const main = document.querySelector('main');
    const style = document.querySelector(':root').style;
    let spacing = parseInt(style.getPropertyValue('--spacing')) || 8;
    // only consider scrollbar width, when it is not already visible
    let scrollBarWidth = main.clientHeight < page.clientHeight ? 0 : spacing;
    const pageStyle = getComputedStyle(page);
    let pageXPadding = parseInt(pageStyle.paddingLeft) + parseInt(pageStyle.paddingRight);
    if (isNaN(pageXPadding)) {
      pageXPadding = 16;
    }
    let availableWidth = page.offsetWidth - pageXPadding * 2 - scrollBarWidth;
    const minWidth = availableWidth > 1000 ? 192 : 168;
    const columns = Math.max(1, Math.floor(availableWidth / minWidth));
    availableWidth -= (columns - 1) * spacing;
    let tileWidth = availableWidth / columns;
    const cellWidth = tileWidth / 3;
    style.setProperty('--tileCellWidth', cellWidth + 'px');
    qx.event.message.Bus.dispatchByName('cv.design.tile.cellWidthChanged', cellWidth);
    lastWindowWidth = page.offsetWidth;
    document.body.setAttribute('data-columns', columns.toString(10));
  }
}

cv.ui.DesignLifecycle.onDesignInit(() => {
  document.body.classList.add('design-alpine-tile');
  scheduleResize();
  setTimeout(resizeTiles, 100);
});
cv.ui.DesignLifecycle.onResize(scheduleResize);
cv.ui.DesignLifecycle.onPageChange(scheduleResize);
